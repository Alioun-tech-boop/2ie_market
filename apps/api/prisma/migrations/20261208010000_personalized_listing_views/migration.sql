CREATE TABLE "listing_views" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "listing_id" UUID NOT NULL,
    "day_key" VARCHAR(10) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "listing_views_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "listing_views_user_id_listing_id_day_key_key"
ON "listing_views"("user_id", "listing_id", "day_key");

CREATE INDEX "listing_views_user_id_created_at_idx"
ON "listing_views"("user_id", "created_at");

CREATE INDEX "listing_views_listing_id_created_at_idx"
ON "listing_views"("listing_id", "created_at");

ALTER TABLE "listing_views"
ADD CONSTRAINT "listing_views_user_id_fkey"
FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "listing_views"
ADD CONSTRAINT "listing_views_listing_id_fkey"
FOREIGN KEY ("listing_id") REFERENCES "listings"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "users" ALTER COLUMN "policy_version" SET DEFAULT '2026-12-08';
