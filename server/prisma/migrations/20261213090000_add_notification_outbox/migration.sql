CREATE TYPE "NotificationApplicationType" AS ENUM ('ACADEMY', 'COACH');

CREATE TYPE "NotificationChannel" AS ENUM ('EMAIL', 'SMS', 'WHATSAPP');

CREATE TYPE "NotificationStatus" AS ENUM (
    'PENDING',
    'PROCESSING',
    'SENT',
    'FAILED',
    'SKIPPED'
);

CREATE TABLE "notification_outbox" (
    "id" UUID NOT NULL,
    "application_type" "NotificationApplicationType" NOT NULL,
    "application_id" UUID NOT NULL,
    "registration_number" VARCHAR(32) NOT NULL,
    "channel" "NotificationChannel" NOT NULL,
    "recipient_encrypted" TEXT,
    "status" "NotificationStatus" NOT NULL DEFAULT 'PENDING',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "next_attempt_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "locked_until" TIMESTAMP(3),
    "last_error" VARCHAR(1000),
    "sent_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "notification_outbox_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "notification_outbox_application_type_application_id_channel_key"
ON "notification_outbox"("application_type", "application_id", "channel");

CREATE INDEX "notification_outbox_status_next_attempt_at_idx"
ON "notification_outbox"("status", "next_attempt_at");
