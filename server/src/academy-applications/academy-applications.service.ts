import { Inject, Injectable, NotFoundException } from "@nestjs/common";
import { AcademyApplicationStatus } from "@prisma/client";
import { randomBytes } from "node:crypto";
import { PrismaService } from "../prisma.service.js";
import { ApplicationDataCipher } from "./application-data-cipher.service.js";
import type { AcademyApplicationData, AcademyApplicationUpdate } from "./academy-applications.schema.js";
import type { ApplicationDocumentUpload } from "./application-documents.js";

const documentMetadataSelect = {
  id: true,
  documentType: true,
  fileName: true,
  contentType: true,
  fileSize: true
};

@Injectable()
export class AcademyApplicationsService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(ApplicationDataCipher) private readonly cipher: ApplicationDataCipher
  ) {}

  async submit(data: AcademyApplicationData, documents: ApplicationDocumentUpload[]) {
    const registrationNumber = `FCK-A-${new Date().getFullYear()}-${randomBytes(4).toString("hex").toUpperCase()}`;
    return this.prisma.$transaction(async (transaction) => {
      const application = await transaction.academyApplication.create({
        data: {
          registrationNumber,
          encryptedData: this.cipher.encrypt(data)
        },
        select: { id: true, registrationNumber: true, status: true }
      });
      if (documents.length > 0) {
        await transaction.academyApplicationDocument.createMany({
          data: documents.map((document) => ({
            applicationId: application.id,
            documentType: document.documentType,
            fileName: document.fileName,
            contentType: document.contentType,
            fileSize: document.content.length,
            encryptedContent: this.cipher.encryptBuffer(document.content)
          }))
        });
      }
      return { registrationNumber: application.registrationNumber, status: application.status };
    });
  }

  async list() {
    const applications = await this.prisma.academyApplication.findMany({
      orderBy: { createdAt: "desc" },
      include: { documents: { select: documentMetadataSelect } }
    });
    return applications.map((application) => this.deserialize(application));
  }

  async update(id: string, updates: AcademyApplicationUpdate, verifiedBy: string) {
    const existing = await this.prisma.academyApplication.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException("Academy application not found.");

    const updated = await this.prisma.academyApplication.update({
      where: { id },
      data: {
        ...updates,
        ...(updates.status ? { verifiedBy } : {})
      },
      include: { documents: { select: documentMetadataSelect } }
    });
    return this.deserialize(updated);
  }

  async getDocument(applicationId: string, documentId: string) {
    const document = await this.prisma.academyApplicationDocument.findFirst({
      where: { id: documentId, applicationId },
      select: {
        fileName: true,
        contentType: true,
        encryptedContent: true
      }
    });
    if (!document) throw new NotFoundException("Academy application document not found.");
    return {
      fileName: document.fileName,
      contentType: document.contentType,
      content: this.cipher.decryptBuffer(document.encryptedContent)
    };
  }

  private deserialize(application: {
    id: string;
    registrationNumber: string;
    status: AcademyApplicationStatus;
    encryptedData: string;
    playerId: string | null;
    coachAssigned: string | null;
    batch: string | null;
    verifiedBy: string | null;
    remarks: string | null;
    createdAt: Date;
    updatedAt: Date;
    documents?: Array<{
      id: string;
      documentType: string;
      fileName: string;
      contentType: string;
      fileSize: number;
    }>;
  }) {
    const { encryptedData, documents = [], ...metadata } = application;
    return { ...metadata, ...this.cipher.decrypt<AcademyApplicationData>(encryptedData), documents };
  }
}
