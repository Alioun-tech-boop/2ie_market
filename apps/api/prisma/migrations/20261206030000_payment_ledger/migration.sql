CREATE TABLE "payment_ledger_entries" (
  "id" UUID NOT NULL,
  "provider_transaction_id" VARCHAR(120) NOT NULL,
  "purpose" VARCHAR(80) NOT NULL,
  "record_id" VARCHAR(120) NOT NULL,
  "event_id" UUID,
  "destination_key" VARCHAR(160) NOT NULL,
  "amount" INTEGER NOT NULL,
  "charged_amount" INTEGER,
  "net_amount" INTEGER,
  "currency" CHAR(3) NOT NULL DEFAULT 'XOF',
  "status" VARCHAR(20) NOT NULL,
  "payload" JSONB NOT NULL,
  "received_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "payment_ledger_entries_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "payment_ledger_entries_provider_transaction_id_key"
  ON "payment_ledger_entries"("provider_transaction_id");
CREATE INDEX "payment_ledger_entries_event_id_status_received_at_idx"
  ON "payment_ledger_entries"("event_id", "status", "received_at");
CREATE INDEX "payment_ledger_entries_destination_key_status_received_at_idx"
  ON "payment_ledger_entries"("destination_key", "status", "received_at");
CREATE INDEX "payment_ledger_entries_purpose_record_id_idx"
  ON "payment_ledger_entries"("purpose", "record_id");
