CREATE TABLE "listing_reviews" (
  "id" UUID NOT NULL,
  "listing_id" UUID NOT NULL,
  "author_id" UUID NOT NULL,
  "rating" SMALLINT NOT NULL,
  "comment" VARCHAR(1000),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "listing_reviews_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "listing_reviews_rating_check" CHECK ("rating" BETWEEN 1 AND 5),
  CONSTRAINT "listing_reviews_listing_id_fkey" FOREIGN KEY ("listing_id") REFERENCES "listings"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "listing_reviews_author_id_fkey" FOREIGN KEY ("author_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "listing_reviews_listing_id_author_id_key"
  ON "listing_reviews"("listing_id", "author_id");
CREATE INDEX "listing_reviews_listing_id_created_at_idx"
  ON "listing_reviews"("listing_id", "created_at");

ALTER TABLE "listing_reviews" ENABLE ROW LEVEL SECURITY;
