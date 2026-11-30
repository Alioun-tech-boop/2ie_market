CREATE INDEX IF NOT EXISTS "users_establishment_id_idx" ON "users"("establishment_id");
CREATE INDEX IF NOT EXISTS "stores_establishment_id_is_active_idx" ON "stores"("establishment_id", "is_active");
CREATE INDEX IF NOT EXISTS "listings_visibility_status_published_at_idx" ON "listings"("visibility", "status", "published_at");
