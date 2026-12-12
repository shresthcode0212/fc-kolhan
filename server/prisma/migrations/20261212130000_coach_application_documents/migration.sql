CREATE TABLE "coach_application_documents" (
    "id" UUID NOT NULL,
    "application_id" UUID NOT NULL,
    "document_type" VARCHAR(80) NOT NULL,
    "file_name" VARCHAR(160) NOT NULL,
    "content_type" VARCHAR(80) NOT NULL,
    "file_size" INTEGER NOT NULL,
    "encrypted_content" BYTEA NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "coach_application_documents_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "coach_application_documents_application_id_document_type_key"
ON "coach_application_documents"("application_id", "document_type");
CREATE INDEX "coach_application_documents_application_id_idx"
ON "coach_application_documents"("application_id");

ALTER TABLE "coach_application_documents"
ADD CONSTRAINT "coach_application_documents_application_id_fkey"
FOREIGN KEY ("application_id") REFERENCES "coach_applications"("id")
ON DELETE CASCADE ON UPDATE CASCADE;
