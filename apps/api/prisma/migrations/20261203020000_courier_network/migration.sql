CREATE TABLE "couriers" (
  "id" UUID NOT NULL,
  "full_name" VARCHAR(160) NOT NULL,
  "phone_e164" VARCHAR(16) NOT NULL,
  "coverage_cities" TEXT[] NOT NULL,
  "service_days" TEXT[] NOT NULL,
  "start_time" VARCHAR(5) NOT NULL,
  "end_time" VARCHAR(5) NOT NULL,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "notes" VARCHAR(500),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "couriers_pkey" PRIMARY KEY ("id")
);
ALTER TABLE "orders" ADD COLUMN "courier_id" UUID, ADD COLUMN "courier_assigned_at" TIMESTAMP(3);
ALTER TABLE "orders" ADD CONSTRAINT "orders_courier_id_fkey" FOREIGN KEY ("courier_id") REFERENCES "couriers"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX "couriers_is_active_idx" ON "couriers"("is_active");
CREATE INDEX "orders_courier_id_idx" ON "orders"("courier_id");
