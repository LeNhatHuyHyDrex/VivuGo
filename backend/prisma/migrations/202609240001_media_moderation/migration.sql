-- Media moderation and gallery management metadata.
ALTER TABLE "media_assets"
  ADD COLUMN "rejection_reason" TEXT,
  ADD COLUMN "is_cover" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "moderated_by" UUID,
  ADD COLUMN "moderated_at" TIMESTAMPTZ(6);

ALTER TABLE "media_assets"
  ADD CONSTRAINT "media_assets_moderated_by_fkey"
  FOREIGN KEY ("moderated_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE INDEX "media_assets_moderation_state_created_at_idx"
  ON "media_assets" ("moderation_state", "created_at");

CREATE UNIQUE INDEX "media_assets_single_cover_idx"
  ON "media_assets" ("owner_type", "owner_id")
  WHERE "is_cover" = true AND "deleted_at" IS NULL;
