-- VivuGo — Accommodation rating aggregates derived from reviews.
-- ERD §13 (ACCEPTED) rule 5: `accommodations.rating_avg` / `review_count` are computed from
-- `reviews` via trigger; the application must never write them by hand.
-- Only PUBLISHED, non-deleted reviews count towards the VivuGo rating.

-- Recompute the aggregate for a single accommodation.
CREATE OR REPLACE FUNCTION "recalc_accommodation_rating"("target_accommodation_id" UUID)
RETURNS void AS $$
BEGIN
  IF "target_accommodation_id" IS NULL THEN
    RETURN;
  END IF;

  UPDATE "accommodations" AS a
  SET "rating_avg" = stats."avg_rating",
      "review_count" = stats."review_count"
  FROM (
    SELECT ROUND(AVG(r."rating")::numeric, 1) AS "avg_rating",
           COUNT(*)::int AS "review_count"
    FROM "reviews" AS r
    WHERE r."accommodation_id" = "target_accommodation_id"
      AND r."status" = 'PUBLISHED'
      AND r."deleted_at" IS NULL
  ) AS stats
  WHERE a."id" = "target_accommodation_id";
END;
$$ LANGUAGE plpgsql;

-- Fan the recompute out to the affected accommodation(s) on any review change.
-- OLD is only touched on DELETE/UPDATE and NEW only on INSERT/UPDATE, because the other record is
-- unassigned in those events and must not be referenced.
CREATE OR REPLACE FUNCTION "reviews_sync_accommodation_rating"()
RETURNS trigger AS $$
BEGIN
  IF (TG_OP = 'DELETE') THEN
    PERFORM "recalc_accommodation_rating"(OLD."accommodation_id");
    RETURN OLD;
  END IF;

  PERFORM "recalc_accommodation_rating"(NEW."accommodation_id");

  IF (TG_OP = 'UPDATE') THEN
    -- A review moving between accommodations must refresh the previous one too.
    IF (OLD."accommodation_id" IS DISTINCT FROM NEW."accommodation_id") THEN
      PERFORM "recalc_accommodation_rating"(OLD."accommodation_id");
    END IF;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS "reviews_sync_accommodation_rating" ON "reviews";

CREATE TRIGGER "reviews_sync_accommodation_rating"
AFTER INSERT OR DELETE OR UPDATE OF "rating", "status", "deleted_at", "accommodation_id"
ON "reviews"
FOR EACH ROW
EXECUTE FUNCTION "reviews_sync_accommodation_rating"();

-- Backfill existing rows so the denormalized columns match the trigger's rule.
UPDATE "accommodations" AS a
SET "rating_avg" = stats."avg_rating",
    "review_count" = stats."review_count"
FROM (
  SELECT acc."id" AS "accommodation_id",
         ROUND(AVG(r."rating")::numeric, 1) AS "avg_rating",
         COUNT(r."id")::int AS "review_count"
  FROM "accommodations" AS acc
  LEFT JOIN "reviews" AS r
    ON r."accommodation_id" = acc."id"
   AND r."status" = 'PUBLISHED'
   AND r."deleted_at" IS NULL
  GROUP BY acc."id"
) AS stats
WHERE a."id" = stats."accommodation_id";
