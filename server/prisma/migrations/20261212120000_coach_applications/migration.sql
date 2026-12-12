CREATE TABLE "coach_applications" (
    "id" UUID NOT NULL,
    "registration_number" VARCHAR(32) NOT NULL,
    "status" "AcademyApplicationStatus" NOT NULL DEFAULT 'PENDING',
    "encrypted_data" TEXT NOT NULL,
    "verified_by" VARCHAR(254),
    "remarks" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "coach_applications_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "coach_applications_registration_number_key" ON "coach_applications"("registration_number");
CREATE INDEX "coach_applications_status_created_at_idx" ON "coach_applications"("status", "created_at");
