CREATE TYPE "EventVisibility" AS ENUM ('PUBLIC', 'ESTABLISHMENT');
CREATE TYPE "EventStatus" AS ENUM ('DRAFT', 'PUBLISHED', 'CANCELLED');
CREATE TYPE "EventBookingPaymentStatus" AS ENUM ('FREE_CONFIRMED', 'PENDING', 'PAID', 'CANCELLED', 'REFUNDED');
CREATE TYPE "EventTicketStatus" AS ENUM ('VALID', 'CANCELLED', 'REFUNDED');
CREATE TYPE "EventTicketScanResult" AS ENUM ('VALID', 'REPEATED', 'INVALID', 'REVOKED');

ALTER TABLE "establishments" ADD COLUMN "representative_user_id" UUID;
CREATE UNIQUE INDEX "establishments_representative_user_id_key" ON "establishments"("representative_user_id");
ALTER TABLE "establishments" ADD CONSTRAINT "establishments_representative_user_id_fkey"
  FOREIGN KEY ("representative_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "events" (
  "id" UUID NOT NULL,
  "establishment_id" UUID NOT NULL,
  "created_by_id" UUID NOT NULL,
  "title" VARCHAR(180) NOT NULL,
  "slug" VARCHAR(200) NOT NULL,
  "description" TEXT NOT NULL,
  "location" VARCHAR(240) NOT NULL,
  "cover_url" VARCHAR(500),
  "starts_at" TIMESTAMP(3) NOT NULL,
  "ends_at" TIMESTAMP(3),
  "visibility" "EventVisibility" NOT NULL DEFAULT 'ESTABLISHMENT',
  "status" "EventStatus" NOT NULL DEFAULT 'DRAFT',
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "events_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "events_establishment_id_fkey" FOREIGN KEY ("establishment_id") REFERENCES "establishments"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "events_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "events_establishment_id_slug_key" ON "events"("establishment_id","slug");
CREATE INDEX "events_visibility_status_starts_at_idx" ON "events"("visibility","status","starts_at");
CREATE INDEX "events_establishment_id_status_starts_at_idx" ON "events"("establishment_id","status","starts_at");

CREATE TABLE "event_ticket_types" (
  "id" UUID NOT NULL,
  "event_id" UUID NOT NULL,
  "name" VARCHAR(100) NOT NULL,
  "description" VARCHAR(500),
  "price_cents" INTEGER NOT NULL DEFAULT 0,
  "quota" INTEGER NOT NULL,
  "sold_count" INTEGER NOT NULL DEFAULT 0,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "event_ticket_types_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "event_ticket_types_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "events"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "event_ticket_types_event_id_is_active_idx" ON "event_ticket_types"("event_id","is_active");

CREATE TABLE "event_bookings" (
  "id" UUID NOT NULL,
  "reference" VARCHAR(32) NOT NULL,
  "event_id" UUID NOT NULL,
  "ticket_type_id" UUID NOT NULL,
  "user_id" UUID NOT NULL,
  "quantity" INTEGER NOT NULL,
  "unit_price_cents" INTEGER NOT NULL,
  "total_cents" INTEGER NOT NULL,
  "payment_status" "EventBookingPaymentStatus" NOT NULL DEFAULT 'PENDING',
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "event_bookings_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "event_bookings_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "events"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "event_bookings_ticket_type_id_fkey" FOREIGN KEY ("ticket_type_id") REFERENCES "event_ticket_types"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "event_bookings_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "event_bookings_reference_key" ON "event_bookings"("reference");
CREATE INDEX "event_bookings_user_id_created_at_idx" ON "event_bookings"("user_id","created_at");
CREATE INDEX "event_bookings_event_id_payment_status_idx" ON "event_bookings"("event_id","payment_status");

CREATE TABLE "event_tickets" (
  "id" UUID NOT NULL,
  "booking_id" UUID NOT NULL,
  "reference" VARCHAR(32) NOT NULL,
  "qr_token_hash" VARCHAR(64) NOT NULL,
  "status" "EventTicketStatus" NOT NULL DEFAULT 'VALID',
  "issued_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "event_tickets_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "event_tickets_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "event_bookings"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "event_tickets_reference_key" ON "event_tickets"("reference");
CREATE UNIQUE INDEX "event_tickets_qr_token_hash_key" ON "event_tickets"("qr_token_hash");
CREATE INDEX "event_tickets_booking_id_idx" ON "event_tickets"("booking_id");

CREATE TABLE "event_ticket_scan_logs" (
  "id" UUID NOT NULL,
  "ticket_id" UUID,
  "scanner_id" UUID,
  "result" "EventTicketScanResult" NOT NULL,
  "scanned_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "event_id" UUID,
  "token_hash" VARCHAR(64),
  CONSTRAINT "event_ticket_scan_logs_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "event_ticket_scan_logs_ticket_id_fkey" FOREIGN KEY ("ticket_id") REFERENCES "event_tickets"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "event_ticket_scan_logs_scanner_id_fkey" FOREIGN KEY ("scanner_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE INDEX "event_ticket_scan_logs_ticket_id_scanned_at_idx" ON "event_ticket_scan_logs"("ticket_id","scanned_at");
CREATE INDEX "event_ticket_scan_logs_event_id_scanned_at_idx" ON "event_ticket_scan_logs"("event_id","scanned_at");
