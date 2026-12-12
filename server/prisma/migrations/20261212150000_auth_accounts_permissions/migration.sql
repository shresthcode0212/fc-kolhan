ALTER TYPE "UserRole" ADD VALUE 'PUBLIC';

ALTER TABLE "users"
ADD COLUMN "display_name" VARCHAR(120),
ADD COLUMN "designation" VARCHAR(80),
ADD COLUMN "permissions" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
ADD COLUMN "must_change_password" BOOLEAN NOT NULL DEFAULT false;

UPDATE "users"
SET "permissions" = ARRAY[
  'dashboard:read',
  'players:read',
  'players:write',
  'teams:read',
  'academy-applications:read',
  'academy-applications:review',
  'academy-applications:documents:download',
  'coach-applications:read',
  'coach-applications:review',
  'coach-applications:documents:download',
  'reports:read'
]
WHERE "role" = 'MANAGER';

UPDATE "users"
SET "permissions" = ARRAY['dashboard:read', 'players:read', 'teams:read']
WHERE "role" = 'VIEWER';

CREATE TABLE "audit_logs" (
  "id" UUID NOT NULL,
  "actor_user_id" UUID,
  "action" VARCHAR(80) NOT NULL,
  "entity" VARCHAR(80) NOT NULL,
  "entity_id" VARCHAR(120),
  "details" JSONB,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "audit_logs_actor_user_id_fkey"
    FOREIGN KEY ("actor_user_id") REFERENCES "users"("id")
    ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE INDEX "audit_logs_actor_user_id_created_at_idx"
ON "audit_logs"("actor_user_id", "created_at");

CREATE INDEX "audit_logs_entity_entity_id_created_at_idx"
ON "audit_logs"("entity", "entity_id", "created_at");
