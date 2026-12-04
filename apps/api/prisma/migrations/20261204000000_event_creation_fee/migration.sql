ALTER TABLE "events"
  ADD COLUMN "creation_fee_status" VARCHAR(20) NOT NULL DEFAULT 'UNPAID',
  ADD COLUMN "creation_fee_saspay_session_id" VARCHAR(120),
  ADD COLUMN "creation_fee_provider_transaction_id" VARCHAR(120);

-- Existing events were already published under the previous rules.
UPDATE "events" SET "creation_fee_status" = 'PAID' WHERE "status" = 'PUBLISHED';

CREATE UNIQUE INDEX "events_creation_fee_saspay_session_id_key"
  ON "events"("creation_fee_saspay_session_id");
CREATE UNIQUE INDEX "events_creation_fee_provider_transaction_id_key"
  ON "events"("creation_fee_provider_transaction_id");
