-- Reviews for places and restaurants without a booking (additive, idempotent).
ALTER TABLE "reviews" ADD COLUMN IF NOT EXISTS "place_id" UUID;
ALTER TABLE "reviews" ADD COLUMN IF NOT EXISTS "restaurant_id" UUID;

DO $$ BEGIN
  ALTER TABLE "reviews" ADD CONSTRAINT "reviews_place_id_fkey"
    FOREIGN KEY ("place_id") REFERENCES "places"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "reviews" ADD CONSTRAINT "reviews_restaurant_id_fkey"
    FOREIGN KEY ("restaurant_id") REFERENCES "restaurants"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE INDEX IF NOT EXISTS "reviews_place_id_status_idx" ON "reviews"("place_id", "status");
CREATE INDEX IF NOT EXISTS "reviews_restaurant_id_status_idx" ON "reviews"("restaurant_id", "status");

-- One live review per user per place/restaurant (accommodation duplicates are checked in the service,
-- because booking-linked stay reviews legitimately coexist per booking).
CREATE UNIQUE INDEX IF NOT EXISTS "reviews_user_place_uniq"
  ON "reviews"("user_id", "place_id") WHERE "place_id" IS NOT NULL AND "deleted_at" IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS "reviews_user_restaurant_uniq"
  ON "reviews"("user_id", "restaurant_id") WHERE "restaurant_id" IS NOT NULL AND "deleted_at" IS NULL;
