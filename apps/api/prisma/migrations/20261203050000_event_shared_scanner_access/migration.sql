CREATE TABLE "event_scanner_accesses" (
  "id" UUID NOT NULL,
  "event_id" UUID NOT NULL,
  "representative_user_id" UUID NOT NULL,
  "token_hash" VARCHAR(64) NOT NULL,
  "password_hash" TEXT NOT NULL,
  "expires_at" TIMESTAMP(3) NOT NULL,
  "revoked_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "event_scanner_accesses_pkey" PRIMARY KEY ("id")
);
ALTER TABLE "event_ticket_scan_logs" ADD COLUMN "scanner_access_id" UUID;
ALTER TABLE "event_ticket_scan_logs" ADD COLUMN "scanner_label" VARCHAR(80);
CREATE UNIQUE INDEX "event_scanner_accesses_token_hash_key" ON "event_scanner_accesses"("token_hash");
CREATE UNIQUE INDEX "event_scanner_accesses_event_id_representative_user_id_key" ON "event_scanner_accesses"("event_id","representative_user_id");
CREATE INDEX "event_scanner_accesses_event_id_expires_at_revoked_at_idx" ON "event_scanner_accesses"("event_id","expires_at","revoked_at");
CREATE INDEX "event_ticket_scan_logs_scanner_access_id_idx" ON "event_ticket_scan_logs"("scanner_access_id");
ALTER TABLE "event_scanner_accesses" ADD CONSTRAINT "event_scanner_accesses_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "events"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "event_ticket_scan_logs" ADD CONSTRAINT "event_ticket_scan_logs_scanner_access_id_fkey" FOREIGN KEY ("scanner_access_id") REFERENCES "event_scanner_accesses"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "event_scanner_accesses" ADD CONSTRAINT "event_scanner_accesses_representative_user_id_fkey" FOREIGN KEY ("representative_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
