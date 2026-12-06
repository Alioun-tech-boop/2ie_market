CREATE TABLE "event_payout_accounts" (
  "id" UUID NOT NULL,
  "event_id" UUID NOT NULL,
  "provider" VARCHAR(20) NOT NULL,
  "phone" VARCHAR(20) NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "event_payout_accounts_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "event_payout_accounts_event_id_key"
ON "event_payout_accounts"("event_id");

ALTER TABLE "event_payout_accounts"
ADD CONSTRAINT "event_payout_accounts_event_id_fkey"
FOREIGN KEY ("event_id") REFERENCES "events"("id")
ON DELETE CASCADE ON UPDATE CASCADE;
