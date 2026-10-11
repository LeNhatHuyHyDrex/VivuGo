-- Trip item display snapshot: image, coordinates, address, cost source and lodging stay data.
ALTER TABLE "trip_items" ADD COLUMN IF NOT EXISTS "snapshot" JSONB;
