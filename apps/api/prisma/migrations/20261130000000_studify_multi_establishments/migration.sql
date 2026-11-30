CREATE TYPE "EstablishmentType" AS ENUM ('UNIVERSITY', 'UNIVERSITY_CENTER', 'GRANDE_ECOLE', 'INSTITUTE', 'OTHER');
CREATE TYPE "EstablishmentSector" AS ENUM ('PUBLIC', 'PRIVATE');
CREATE TYPE "ListingVisibility" AS ENUM ('ESTABLISHMENT', 'ALL');

CREATE TABLE "establishments" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "name" VARCHAR(180) NOT NULL,
  "acronym" VARCHAR(40),
  "type" "EstablishmentType" NOT NULL,
  "sector" "EstablishmentSector" NOT NULL,
  "city" VARCHAR(100),
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "establishments_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "establishments_name_city_key" ON "establishments"("name", "city");
CREATE INDEX "establishments_sector_type_is_active_idx" ON "establishments"("sector", "type", "is_active");

INSERT INTO "establishments" ("id", "name", "acronym", "type", "sector", "city", "updated_at")
VALUES ('2e1e0000-0000-4000-8000-000000000001', 'Institut International d’Ingénierie de l’Eau et de l’Environnement', '2iE', 'INSTITUTE', 'PRIVATE', 'Ouagadougou', CURRENT_TIMESTAMP);

ALTER TABLE "users"
  ADD COLUMN "is_student" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN "establishment_id" UUID;
ALTER TABLE "stores"
  ADD COLUMN "establishment_id" UUID;
ALTER TABLE "listings"
  ADD COLUMN "visibility" "ListingVisibility" NOT NULL DEFAULT 'ALL',
  ADD COLUMN "delivery_enabled" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "delivery_fee_cents" INTEGER;
ALTER TABLE "orders"
  ADD COLUMN "delivery_fee_cents" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "order_groups"
  ADD COLUMN "delivery_fee_cents" INTEGER NOT NULL DEFAULT 0;

-- Les comptes existants sont conservés et rattachés à 2iE, leur établissement historique.
UPDATE "users" SET "establishment_id" = '2e1e0000-0000-4000-8000-000000000001';
UPDATE "stores" s SET "establishment_id" = u."establishment_id"
FROM "users" u WHERE s."owner_id" = u."id";

ALTER TABLE "users"
  ADD CONSTRAINT "users_establishment_id_fkey"
  FOREIGN KEY ("establishment_id") REFERENCES "establishments"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "stores"
  ADD CONSTRAINT "stores_establishment_id_fkey"
  FOREIGN KEY ("establishment_id") REFERENCES "establishments"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "users" ALTER COLUMN "location_id" DROP NOT NULL;
ALTER TABLE "stores" ALTER COLUMN "location_id" DROP NOT NULL;

CREATE INDEX "users_establishment_id_idx" ON "users"("establishment_id");
CREATE INDEX "stores_establishment_id_is_active_idx" ON "stores"("establishment_id", "is_active");
CREATE INDEX "listings_visibility_status_idx" ON "listings"("visibility", "status");
