-- Admin content curation (additive, idempotent): featured items, sample itineraries, permission.
CREATE TABLE IF NOT EXISTS "featured_sections" (
  "key" TEXT NOT NULL,
  "max_items" INTEGER NOT NULL DEFAULT 8,
  "updated_by" UUID,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "featured_sections_pkey" PRIMARY KEY ("key")
);

CREATE TABLE IF NOT EXISTS "featured_items" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "section_key" TEXT NOT NULL,
  "entity_type" TEXT NOT NULL,
  "entity_id" UUID NOT NULL,
  "sort_order" INTEGER NOT NULL DEFAULT 0,
  "active" BOOLEAN NOT NULL DEFAULT true,
  "created_by" UUID,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "featured_items_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "featured_items_section_key_entity_type_entity_id_key" ON "featured_items"("section_key", "entity_type", "entity_id");
CREATE INDEX IF NOT EXISTS "featured_items_section_key_sort_order_idx" ON "featured_items"("section_key", "sort_order");

ALTER TABLE "trips" ADD COLUMN IF NOT EXISTS "is_sample" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "trips" ADD COLUMN IF NOT EXISTS "sample_order" INTEGER;
ALTER TABLE "trips" ADD COLUMN IF NOT EXISTS "sample_hidden" BOOLEAN NOT NULL DEFAULT false;

INSERT INTO "permissions" ("id", "key", "scope") VALUES
  (gen_random_uuid(), 'content.curate.global', 'GLOBAL')
ON CONFLICT ("key") DO NOTHING;

INSERT INTO "role_permissions" ("id", "role", "permission_id")
SELECT gen_random_uuid(), r.role::"UserRoleEnum", p.id
FROM "permissions" p
JOIN (VALUES ('ADMIN', 'content.curate.global'), ('OWNER', 'content.curate.global')) AS r(role, key) ON r.key = p.key
ON CONFLICT ("role", "permission_id") DO NOTHING;
