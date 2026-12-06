ALTER TABLE "listings"
  ADD COLUMN "original_price_cents" INTEGER;

ALTER TABLE "listings"
  ADD CONSTRAINT "listings_original_price_cents_check"
  CHECK ("original_price_cents" IS NULL OR "original_price_cents" > "price_cents");

CREATE INDEX "listings_status_original_price_cents_idx"
  ON "listings"("status", "original_price_cents");
