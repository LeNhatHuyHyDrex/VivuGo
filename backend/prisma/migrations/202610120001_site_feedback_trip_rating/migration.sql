-- Website-wide feedback (one per user) and persisted per-user trip ratings.
CREATE TABLE IF NOT EXISTS "site_feedback" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "user_id" UUID NOT NULL,
  "rating" SMALLINT NOT NULL,
  "body" TEXT NOT NULL,
  "status" "ReviewStatus" NOT NULL DEFAULT 'PUBLISHED',
  "moderated_by" UUID,
  "moderated_at" TIMESTAMPTZ(6),
  "moderation_note" TEXT,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "site_feedback_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "site_feedback_rating_check" CHECK ("rating" BETWEEN 1 AND 5)
);
CREATE UNIQUE INDEX IF NOT EXISTS "site_feedback_user_id_key" ON "site_feedback"("user_id");
CREATE INDEX IF NOT EXISTS "site_feedback_status_created_at_idx" ON "site_feedback"("status", "created_at");
ALTER TABLE "site_feedback" DROP CONSTRAINT IF EXISTS "site_feedback_user_id_fkey";
ALTER TABLE "site_feedback" ADD CONSTRAINT "site_feedback_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE IF NOT EXISTS "trip_ratings" (
  "trip_id" UUID NOT NULL,
  "user_id" UUID NOT NULL,
  "score" SMALLINT NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "trip_ratings_pkey" PRIMARY KEY ("trip_id", "user_id"),
  CONSTRAINT "trip_ratings_score_check" CHECK ("score" BETWEEN 1 AND 5)
);
ALTER TABLE "trip_ratings" DROP CONSTRAINT IF EXISTS "trip_ratings_trip_id_fkey";
ALTER TABLE "trip_ratings" ADD CONSTRAINT "trip_ratings_trip_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "trips"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "trip_ratings" DROP CONSTRAINT IF EXISTS "trip_ratings_user_id_fkey";
ALTER TABLE "trip_ratings" ADD CONSTRAINT "trip_ratings_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
