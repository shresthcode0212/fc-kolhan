CREATE TYPE "AcademyApplicationStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

CREATE TABLE "academy_applications" (
    "id" UUID NOT NULL,
    "registration_number" VARCHAR(32) NOT NULL,
    "status" "AcademyApplicationStatus" NOT NULL DEFAULT 'PENDING',
    "encrypted_data" TEXT NOT NULL,
    "player_id" VARCHAR(120),
    "coach_assigned" VARCHAR(120),
    "batch" VARCHAR(80),
    "verified_by" VARCHAR(254),
    "remarks" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "academy_applications_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "academy_applications_registration_number_key" ON "academy_applications"("registration_number");
CREATE INDEX "academy_applications_status_created_at_idx" ON "academy_applications"("status", "created_at");
