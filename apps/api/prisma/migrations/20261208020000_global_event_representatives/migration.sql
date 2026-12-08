ALTER TABLE "users"
ADD COLUMN IF NOT EXISTS "is_global_event_representative" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "events"
ALTER COLUMN "establishment_id" DROP NOT NULL;

ALTER TABLE "events"
DROP CONSTRAINT IF EXISTS "events_establishment_id_fkey";

ALTER TABLE "events"
ADD CONSTRAINT "events_establishment_id_fkey"
FOREIGN KEY ("establishment_id") REFERENCES "establishments"("id")
ON DELETE SET NULL ON UPDATE CASCADE;
