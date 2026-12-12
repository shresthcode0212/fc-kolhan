import { Inject, Injectable, NotFoundException } from "@nestjs/common";
import { AcademyApplicationStatus } from "@prisma/client";
import { randomBytes } from "node:crypto";
import { PrismaService } from "../prisma.service.js";
import { ApplicationDataCipher } from "../academy-applications/application-data-cipher.service.js";
import type { CoachApplicationData, CoachApplicationUpdate } from "./coach-applications.schema.js";

interface CoachApplicationDocumentUpload {
  documentType: string;
  fileName: string;
  contentType: string;
  content: Buffer;
}

const documentMetadataSelect = {
  id: true,
  documentType: true,
  fileName: true,
  contentType: true,
  fileSize: true
};

@Injectable()
export class CoachApplicationsService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(ApplicationDataCipher) private readonly cipher: ApplicationDataCipher
  ) {}

  async submit(data: CoachApplicationData, documents: CoachApplicationDocumentUpload[]) {
    const registrationNumber = `FCK-C-${new Date().getFullYear()}-${randomBytes(4).toString("hex").toUpperCase()}`;
    return this.prisma.$transaction(async (transaction) => {
      const application = await transaction.coachApplication.create({
        data: {
          registrationNumber,
          encryptedData: this.cipher.encrypt(data)
        },
        select: { id: true, registrationNumber: true, status: true }
      });
      if (documents.length > 0) {
        await transaction.coachApplicationDocument.createMany({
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
    const applications = await this.prisma.coachApplication.findMany({
      orderBy: { createdAt: "desc" },
      include: { documents: { select: documentMetadataSelect } }
    });
    return applications.map((application) => this.deserialize(application));
  }

  async update(id: string, updates: CoachApplicationUpdate, verifiedBy: string) {
    const existing = await this.prisma.coachApplication.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException("Coach application not found.");

    const updated = await this.prisma.coachApplication.update({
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
    const document = await this.prisma.coachApplicationDocument.findFirst({
      where: { id: documentId, applicationId },
      select: {
        fileName: true,
        contentType: true,
        encryptedContent: true
      }
    });
    if (!document) throw new NotFoundException("Coach application document not found.");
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
    return {
      ...metadata,
      ...this.cipher.decrypt<CoachApplicationData>(encryptedData),
      documents
    };
  }
}
