CREATE TYPE "SecurityEventStatus" AS ENUM ('OPEN', 'REVIEWED', 'FALSE_POSITIVE', 'BLOCKED');

CREATE TABLE "security_events" (
  "id" UUID NOT NULL,
  "actor_id" UUID,
  "event_type" VARCHAR(80) NOT NULL,
  "severity" VARCHAR(16) NOT NULL,
  "risk_score" INTEGER NOT NULL,
  "status" "SecurityEventStatus" NOT NULL DEFAULT 'OPEN',
  "ip_hash" VARCHAR(64),
  "email_hash" VARCHAR(64),
  "user_agent" VARCHAR(300),
  "details" JSONB,
  "reviewed_by_id" UUID,
  "reviewed_at" TIMESTAMP(3),
  "resolution_note" VARCHAR(500),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "security_events_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "security_events_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE INDEX "security_events_status_created_at_idx" ON "security_events"("status", "created_at");
CREATE INDEX "security_events_event_type_created_at_idx" ON "security_events"("event_type", "created_at");
CREATE INDEX "security_events_actor_id_created_at_idx" ON "security_events"("actor_id", "created_at");
CREATE INDEX "security_events_ip_hash_created_at_idx" ON "security_events"("ip_hash", "created_at");
