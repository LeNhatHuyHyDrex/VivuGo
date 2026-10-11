-- Partner onboarding: application details on partner_profiles, admin decisions, listing review trail,
-- and the RBAC keys for applying / approving partners and approving listings.
ALTER TABLE "partner_profiles" ADD COLUMN IF NOT EXISTS "business_type" TEXT;
ALTER TABLE "partner_profiles" ADD COLUMN IF NOT EXISTS "city" TEXT;
ALTER TABLE "partner_profiles" ADD COLUMN IF NOT EXISTS "address" TEXT;
ALTER TABLE "partner_profiles" ADD COLUMN IF NOT EXISTS "website" TEXT;
ALTER TABLE "partner_profiles" ADD COLUMN IF NOT EXISTS "application_note" TEXT;
ALTER TABLE "partner_profiles" ADD COLUMN IF NOT EXISTS "decision_reason" TEXT;
ALTER TABLE "partner_profiles" ADD COLUMN IF NOT EXISTS "decided_at" TIMESTAMPTZ(6);
ALTER TABLE "partner_profiles" ADD COLUMN IF NOT EXISTS "decided_by" UUID;
ALTER TABLE "partner_profiles" ADD COLUMN IF NOT EXISTS "submitted_at" TIMESTAMPTZ(6);

CREATE TABLE IF NOT EXISTS "listing_review_events" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "accommodation_id" UUID NOT NULL,
  "action" TEXT NOT NULL,
  "reason" TEXT,
  "actor_id" UUID,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "listing_review_events_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "listing_review_events_accommodation_idx" ON "listing_review_events"("accommodation_id", "created_at" DESC);
ALTER TABLE "listing_review_events" DROP CONSTRAINT IF EXISTS "listing_review_events_accommodation_fkey";
ALTER TABLE "listing_review_events" ADD CONSTRAINT "listing_review_events_accommodation_fkey" FOREIGN KEY ("accommodation_id") REFERENCES "accommodations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

INSERT INTO "permissions" ("id", "key", "scope") VALUES
  (gen_random_uuid(), 'partner.apply.own', 'OWN'),
  (gen_random_uuid(), 'partner.approve.global', 'GLOBAL'),
  (gen_random_uuid(), 'accommodation.approve.global', 'GLOBAL')
ON CONFLICT ("key") DO NOTHING;

INSERT INTO "role_permissions" ("id", "role", "permission_id")
SELECT gen_random_uuid(), r.role::"UserRoleEnum", p.id
FROM "permissions" p
JOIN (VALUES
  ('USER', 'partner.apply.own'), ('PARTNER', 'partner.apply.own'), ('ADMIN', 'partner.apply.own'), ('OWNER', 'partner.apply.own'),
  ('ADMIN', 'partner.approve.global'), ('OWNER', 'partner.approve.global'),
  ('ADMIN', 'accommodation.approve.global'), ('OWNER', 'accommodation.approve.global')
) AS r(role, key) ON r.key = p.key
ON CONFLICT ("role", "permission_id") DO NOTHING;
