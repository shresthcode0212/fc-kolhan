import {
  BadRequestException,
  Body,
  Controller,
  Header,
  Get,
  Inject,
  Param,
  Patch,
  Post,
  Req,
  StreamableFile,
  UnauthorizedException,
  UploadedFiles,
  UseGuards,
  UseInterceptors
} from "@nestjs/common";
import { ApiConsumes, ApiOperation, ApiResponse, ApiTags } from "@nestjs/swagger";
import type { Request } from "express";
import { z } from "zod";
import { AuthGuard } from "../auth/auth.guard.js";
import { AuthService } from "../auth/auth.service.js";
import { PasswordChangeGuard } from "../auth/password-change.guard.js";
import { Permissions } from "../auth/permissions.decorator.js";
import { PermissionsGuard } from "../auth/permissions.guard.js";
import {
  createApplicationDocumentsInterceptor,
  parseMultipartApplicationBody,
  prepareApplicationDocuments
} from "./application-documents.js";
import type { UploadedApplicationFiles } from "./application-documents.js";
import {
  academyApplicationSchema,
  academyApplicationUpdateSchema
} from "./academy-applications.schema.js";
import { AcademyApplicationsService } from "./academy-applications.service.js";

const documentFields = {
  birthCertificate: "Birth Certificate",
  aadhaarCard: "Aadhaar Card",
  schoolId: "School ID",
  passportPhotos: "Passport Size Photos (2)",
  parentIdProof: "Parent ID Proof",
  addressProof: "Address Proof",
  previousClubNoc: "Previous Club NOC",
  medicalCertificate: "Medical Certificate",
  otherDocument: "Other"
} as const;
type AcademyDocumentField = keyof typeof documentFields;
const AcademyDocumentsInterceptor = createApplicationDocumentsInterceptor(documentFields);

@ApiTags("Academy applications")
@Controller("academy-applications")
export class AcademyApplicationsController {
  constructor(
    @Inject(AcademyApplicationsService) private readonly applications: AcademyApplicationsService,
    @Inject(AuthService) private readonly auth: AuthService
  ) {}

  @Post()
  @ApiOperation({ summary: "Submit an academy admission application" })
  @ApiResponse({ status: 201, description: "Application received" })
  @ApiConsumes("application/json", "multipart/form-data")
  @UseInterceptors(AcademyDocumentsInterceptor)
  async submit(@Body() body: unknown, @UploadedFiles() files: UploadedApplicationFiles<AcademyDocumentField> = {}) {
    const parsed = academyApplicationSchema.safeParse(parseMultipartApplicationBody(body));
    if (!parsed.success) {
      throw new BadRequestException(parsed.error.issues.map((issue) => ({
        path: issue.path.join("."),
        message: issue.message
      })));
    }
    const documents = prepareApplicationDocuments(documentFields, files, parsed.data.documentsSubmitted);
    return this.applications.submit(parsed.data, documents);
  }

  @Get()
  @UseGuards(AuthGuard, PasswordChangeGuard, PermissionsGuard)
  @Permissions("academy-applications:read")
  @ApiOperation({ summary: "List academy applications for authorized staff" })
  list() {
    return this.applications.list();
  }

  @Get(":id/documents/:documentId")
  @UseGuards(AuthGuard, PasswordChangeGuard, PermissionsGuard)
  @Permissions("academy-applications:documents:download")
  @Header("X-Content-Type-Options", "nosniff")
  @Header("Cache-Control", "private, no-store")
  @ApiOperation({ summary: "Download an uploaded player application document for authorized staff" })
  async download(
    @Param("id") id: string,
    @Param("documentId") documentId: string,
    @Req() request: Request
  ): Promise<StreamableFile> {
    if (!z.string().uuid().safeParse(id).success || !z.string().uuid().safeParse(documentId).success) {
      throw new BadRequestException("Valid application and document IDs are required.");
    }
    const document = await this.applications.getDocument(id, documentId);
    await this.auth.recordActivity(request.user!.id, "academy_application.document.downloaded", "academy_application", id, {
      documentId
    });
    return new StreamableFile(document.content, {
      type: document.contentType,
      disposition: `attachment; filename="${document.fileName}"`,
      length: document.content.length
    });
  }

  @Patch(":id")
  @UseGuards(AuthGuard, PasswordChangeGuard, PermissionsGuard)
  @Permissions("academy-applications:review")
  @ApiOperation({ summary: "Update academy application review details" })
  async update(@Param("id") id: string, @Body() body: unknown, @Req() request: Request) {
    if (!z.string().uuid().safeParse(id).success) {
      throw new BadRequestException("A valid application ID is required.");
    }
    const parsed = academyApplicationUpdateSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException(parsed.error.issues.map((issue) => ({
        path: issue.path.join("."),
        message: issue.message
      })));
    }
    const verifiedBy = request.user?.email;
    if (!verifiedBy) throw new UnauthorizedException("Sign in to review academy applications.");
    const application = await this.applications.update(id, parsed.data, verifiedBy);
    await this.auth.recordActivity(request.user!.id, "academy_application.reviewed", "academy_application", id, {
      status: parsed.data.status
    });
    return application;
  }
}
