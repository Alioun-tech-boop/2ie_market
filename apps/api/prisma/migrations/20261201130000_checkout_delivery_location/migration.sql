ALTER TABLE "order_groups"
  ADD COLUMN "snapshot_delivery_location_type" VARCHAR(20),
  ADD COLUMN "snapshot_delivery_location_detail" VARCHAR(500);
