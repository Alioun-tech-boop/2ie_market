CREATE TABLE "event_stand_offers" (
  "id" UUID NOT NULL,
  "event_id" UUID NOT NULL,
  "name" VARCHAR(100) NOT NULL,
  "description" VARCHAR(500),
  "price_cents" INTEGER NOT NULL,
  "quota" INTEGER NOT NULL,
  "sold_count" INTEGER NOT NULL DEFAULT 0,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "event_stand_offers_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "event_stand_bookings" (
  "id" UUID NOT NULL,
  "reference" VARCHAR(32) NOT NULL,
  "event_id" UUID NOT NULL,
  "stand_offer_id" UUID NOT NULL,
  "user_id" UUID NOT NULL,
  "quantity" INTEGER NOT NULL,
  "total_cents" INTEGER NOT NULL,
  "payment_status" VARCHAR(20) NOT NULL DEFAULT 'PENDING',
  "saspay_session_id" VARCHAR(120),
  "provider_transaction_id" VARCHAR(120),
  "checkout_url" VARCHAR(1000),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "event_stand_bookings_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "event_stand_bookings_reference_key" ON "event_stand_bookings"("reference");
CREATE UNIQUE INDEX "event_stand_bookings_saspay_session_id_key" ON "event_stand_bookings"("saspay_session_id");
CREATE UNIQUE INDEX "event_stand_bookings_provider_transaction_id_key" ON "event_stand_bookings"("provider_transaction_id");
CREATE INDEX "event_stand_offers_event_id_is_active_idx" ON "event_stand_offers"("event_id", "is_active");
CREATE INDEX "event_stand_bookings_user_id_created_at_idx" ON "event_stand_bookings"("user_id", "created_at");
CREATE INDEX "event_stand_bookings_event_id_payment_status_idx" ON "event_stand_bookings"("event_id", "payment_status");
ALTER TABLE "event_stand_offers" ADD CONSTRAINT "event_stand_offers_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "events"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "event_stand_bookings" ADD CONSTRAINT "event_stand_bookings_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "events"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "event_stand_bookings" ADD CONSTRAINT "event_stand_bookings_stand_offer_id_fkey" FOREIGN KEY ("stand_offer_id") REFERENCES "event_stand_offers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "event_stand_bookings" ADD CONSTRAINT "event_stand_bookings_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
