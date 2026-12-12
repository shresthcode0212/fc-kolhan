import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Header,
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
} from "../academy-applications/application-documents.js";
import type { UploadedApplicationFiles } from "../academy-applications/application-documents.js";
import {
  coachApplicationSchema,
  coachApplicationUpdateSchema
} from "./coach-applications.schema.js";
import { CoachApplicationsService } from "./coach-applications.service.js";

const documentFields = {
  passportPhoto: "Passport-size photograph",
  educationCertificate: "Educational qualification certificate",
  playingCertificate: "Football playing certificate",
  coachingCertificate: "Previous coaching certificate",
  identityProof: "Identity proof"
} as const;
type CoachDocumentField = keyof typeof documentFields;
const CoachDocumentsInterceptor = createApplicationDocumentsInterceptor(documentFields);

@ApiTags("Coach applications")
@Controller("coach-applications")
export class CoachApplicationsController {
  constructor(
    @Inject(CoachApplicationsService) private readonly applications: CoachApplicationsService,
    @Inject(AuthService) private readonly auth: AuthService
  ) {}

  @Post()
  @ApiOperation({ summary: "Submit a coach application" })
  @ApiResponse({ status: 201, description: "Application received" })
  @ApiConsumes("application/json", "multipart/form-data")
  @UseInterceptors(CoachDocumentsInterceptor)
  async submit(@Body() body: unknown, @UploadedFiles() files: UploadedApplicationFiles<CoachDocumentField> = {}) {
    const parsed = coachApplicationSchema.safeParse(parseMultipartApplicationBody(body));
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
  @Permissions("coach-applications:read")
  @ApiOperation({ summary: "List coach applications for authorized staff" })
  list() {
    return this.applications.list();
  }

  @Get(":id/documents/:documentId")
  @UseGuards(AuthGuard, PasswordChangeGuard, PermissionsGuard)
  @Permissions("coach-applications:documents:download")
  @Header("X-Content-Type-Options", "nosniff")
  @Header("Cache-Control", "private, no-store")
  @ApiOperation({ summary: "Download an uploaded coach application document for authorized staff" })
  async download(
    @Param("id") id: string,
    @Param("documentId") documentId: string,
    @Req() request: Request
  ): Promise<StreamableFile> {
    if (!z.string().uuid().safeParse(id).success || !z.string().uuid().safeParse(documentId).success) {
      throw new BadRequestException("Valid application and document IDs are required.");
    }
    const document = await this.applications.getDocument(id, documentId);
    await this.auth.recordActivity(request.user!.id, "coach_application.document.downloaded", "coach_application", id, {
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
  @Permissions("coach-applications:review")
  @ApiOperation({ summary: "Update coach application review details" })
  async update(@Param("id") id: string, @Body() body: unknown, @Req() request: Request) {
    if (!z.string().uuid().safeParse(id).success) {
      throw new BadRequestException("A valid application ID is required.");
    }
    const parsed = coachApplicationUpdateSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException(parsed.error.issues.map((issue) => ({
        path: issue.path.join("."),
        message: issue.message
      })));
    }
    const verifiedBy = request.user?.email;
    if (!verifiedBy) throw new UnauthorizedException("Sign in to review coach applications.");
    const application = await this.applications.update(id, parsed.data, verifiedBy);
    await this.auth.recordActivity(request.user!.id, "coach_application.reviewed", "coach_application", id, {
      status: parsed.data.status
    });
    return application;
  }
}
