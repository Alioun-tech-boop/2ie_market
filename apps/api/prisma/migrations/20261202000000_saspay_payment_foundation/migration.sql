CREATE TYPE "EventTicketLotStatus" AS ENUM ('INITIATING', 'PENDING', 'PAID', 'FAILED', 'CANCELLED');

ALTER TABLE "merchant_subscription_payments"
  ALTER COLUMN "proof_path" DROP NOT NULL,
  ADD COLUMN "saspay_session_id" VARCHAR(120),
  ADD COLUMN "provider_transaction_id" VARCHAR(120),
  ADD COLUMN "checkout_url" VARCHAR(1000);

CREATE UNIQUE INDEX "merchant_subscription_payments_saspay_session_id_key"
  ON "merchant_subscription_payments"("saspay_session_id");
CREATE UNIQUE INDEX "merchant_subscription_payments_provider_transaction_id_key"
  ON "merchant_subscription_payments"("provider_transaction_id");

ALTER TABLE "event_bookings"
  ADD COLUMN "saspay_session_id" VARCHAR(120),
  ADD COLUMN "provider_transaction_id" VARCHAR(120),
  ADD COLUMN "checkout_url" VARCHAR(1000);
CREATE UNIQUE INDEX "event_bookings_saspay_session_id_key" ON "event_bookings"("saspay_session_id");
CREATE UNIQUE INDEX "event_bookings_provider_transaction_id_key" ON "event_bookings"("provider_transaction_id");

CREATE TABLE "event_ticket_lots" (
  "id" UUID NOT NULL,
  "event_id" UUID NOT NULL,
  "representative_user_id" UUID NOT NULL,
  "lot_count" INTEGER NOT NULL,
  "total_tickets" INTEGER NOT NULL,
  "remaining_tickets" INTEGER NOT NULL DEFAULT 0,
  "sold_tickets" INTEGER NOT NULL DEFAULT 0,
  "purchase_amount" INTEGER NOT NULL,
  "status" "EventTicketLotStatus" NOT NULL DEFAULT 'INITIATING',
  "saspay_session_id" VARCHAR(120),
  "provider_transaction_id" VARCHAR(120),
  "checkout_url" VARCHAR(1000),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "paid_at" TIMESTAMP(3),
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "event_ticket_lots_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "event_ticket_lots_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "events"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "event_ticket_lots_representative_user_id_fkey" FOREIGN KEY ("representative_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "event_ticket_lots_saspay_session_id_key" ON "event_ticket_lots"("saspay_session_id");
CREATE UNIQUE INDEX "event_ticket_lots_provider_transaction_id_key" ON "event_ticket_lots"("provider_transaction_id");
CREATE INDEX "event_ticket_lots_event_id_status_created_at_idx" ON "event_ticket_lots"("event_id","status","created_at");
CREATE INDEX "event_ticket_lots_representative_user_id_status_idx" ON "event_ticket_lots"("representative_user_id","status");

CREATE TABLE "event_ticket_lot_allocations" (
  "id" UUID NOT NULL,
  "lot_id" UUID NOT NULL,
  "booking_id" UUID NOT NULL,
  "quantity" INTEGER NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "event_ticket_lot_allocations_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "event_ticket_lot_allocations_lot_id_fkey" FOREIGN KEY ("lot_id") REFERENCES "event_ticket_lots"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "event_ticket_lot_allocations_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "event_bookings"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "event_ticket_lot_allocations_lot_id_idx" ON "event_ticket_lot_allocations"("lot_id");
CREATE INDEX "event_ticket_lot_allocations_booking_id_idx" ON "event_ticket_lot_allocations"("booking_id");

CREATE TABLE "saspay_webhook_events" (
  "id" UUID NOT NULL,
  "provider_transaction_id" VARCHAR(120) NOT NULL,
  "event_type" VARCHAR(80) NOT NULL,
  "payload" JSONB NOT NULL,
  "processed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "saspay_webhook_events_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "saspay_webhook_events_provider_transaction_id_event_type_key"
  ON "saspay_webhook_events"("provider_transaction_id","event_type");
