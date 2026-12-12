import { BadRequestException } from "@nestjs/common";
import { FileFieldsInterceptor } from "@nestjs/platform-express";
import { basename } from "node:path";

export interface UploadedApplicationDocument {
  buffer: Buffer;
  mimetype: string;
  originalname: string;
  size: number;
}

export type UploadedApplicationFiles<T extends string> = Partial<Record<T, UploadedApplicationDocument[]>>;

export interface ApplicationDocumentUpload {
  documentType: string;
  fileName: string;
  contentType: string;
  content: Buffer;
}

const maxDocumentSize = 2 * 1024 * 1024;
const allowedMimeTypes = new Set(["application/pdf", "image/jpeg", "image/png", "application/octet-stream"]);

export function createApplicationDocumentsInterceptor(fields: Readonly<Record<string, string>>) {
  const fileCount = Object.keys(fields).length;
  return FileFieldsInterceptor(
    Object.keys(fields).map((name) => ({ name, maxCount: 1 })),
    {
      limits: { fileSize: maxDocumentSize, files: fileCount, fields: 1, parts: fileCount + 1, fieldSize: 64 * 1024 },
      fileFilter: (_request, file, callback) => {
        if (!allowedMimeTypes.has(file.mimetype)) {
          callback(new BadRequestException("Upload PDF, JPG, JPEG, or PNG files only."), false);
          return;
        }
        callback(null, true);
      }
    }
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function parseMultipartApplicationBody(body: unknown): unknown {
  if (!isRecord(body) || !("application" in body)) return body;
  if (typeof body.application !== "string") {
    throw new BadRequestException("The application form data is invalid.");
  }
  try {
    return JSON.parse(body.application) as unknown;
  } catch {
    throw new BadRequestException("The application form data is invalid.");
  }
}

function detectDocumentType(file: UploadedApplicationDocument): string {
  const extension = basename(file.originalname).split(".").at(-1)?.toLowerCase() ?? "";
  const isPdf = file.buffer.subarray(0, 5).toString("ascii") === "%PDF-";
  const isPng = file.buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  const isJpeg = file.buffer.length >= 3 && file.buffer[0] === 255 && file.buffer[1] === 216 && file.buffer[2] === 255;
  const detectedContentType = (
    isPdf && extension === "pdf" ? "application/pdf" :
      isPng && extension === "png" ? "image/png" :
        isJpeg && ["jpg", "jpeg"].includes(extension) ? "image/jpeg" :
          undefined
  );
  if (
    !detectedContentType ||
    (file.mimetype !== detectedContentType && file.mimetype !== "application/octet-stream")
  ) {
    throw new BadRequestException("The uploaded file type does not match its contents.");
  }
  return detectedContentType;
}

function safeFileName(fileName: string): string {
  const sanitized = basename(fileName)
    .replace(/[\u0000-\u001f\u007f"\\/]/g, "_")
    .replace(/[^A-Za-z0-9._ -]/g, "_")
    .slice(0, 120);
  return sanitized || "document";
}

export function prepareApplicationDocuments<T extends string>(
  fields: Readonly<Record<T, string>>,
  files: UploadedApplicationFiles<T>,
  selectedDocuments: string[]
): ApplicationDocumentUpload[] {
  return (Object.keys(fields) as T[]).flatMap((field) => {
    const file = files[field]?.[0];
    if (!file) return [];
    const documentType = fields[field];
    if (!selectedDocuments.includes(documentType)) {
      throw new BadRequestException(`Select ${documentType} in the documents checklist before uploading it.`);
    }
    if (file.buffer.length !== file.size || file.size > maxDocumentSize || file.size === 0) {
      throw new BadRequestException("Each uploaded document must be between 1 byte and 2 MB.");
    }
    return [{
      documentType,
      fileName: safeFileName(file.originalname),
      contentType: detectDocumentType(file),
      content: file.buffer
    }];
  });
}
