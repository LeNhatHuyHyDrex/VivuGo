-- Partner restaurants and table reservations (D-2026-10-12-RESTAURANT).
-- Catalog-imported restaurants keep partner_id/partner_status NULL and stay discovery-only.
ALTER TABLE "restaurants" ADD COLUMN IF NOT EXISTS "partner_id" UUID;
ALTER TABLE "restaurants" ADD COLUMN IF NOT EXISTS "partner_status" TEXT;
ALTER TABLE "restaurants" ADD COLUMN IF NOT EXISTS "review_reason" TEXT;
ALTER TABLE "restaurants" ADD COLUMN IF NOT EXISTS "phone" TEXT;
ALTER TABLE "restaurants" ADD COLUMN IF NOT EXISTS "reservation_settings" JSONB;
CREATE INDEX IF NOT EXISTS "restaurants_partner_id_idx" ON "restaurants"("partner_id");
ALTER TABLE "restaurants" DROP CONSTRAINT IF EXISTS "restaurants_partner_id_fkey";
ALTER TABLE "restaurants" ADD CONSTRAINT "restaurants_partner_id_fkey" FOREIGN KEY ("partner_id") REFERENCES "partner_profiles"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE IF NOT EXISTS "table_reservations" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "code" TEXT NOT NULL,
  "restaurant_id" UUID NOT NULL,
  "user_id" UUID NOT NULL,
  "reserve_date" DATE NOT NULL,
  "slot_time" TEXT NOT NULL,
  "party_size" INTEGER NOT NULL,
  "guest_name" TEXT NOT NULL,
  "guest_phone" TEXT NOT NULL,
  "note" TEXT,
  "status" TEXT NOT NULL DEFAULT 'PENDING',
  "partner_note" TEXT,
  "decided_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "table_reservations_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "table_reservations_party_size_check" CHECK ("party_size" BETWEEN 1 AND 100)
);
CREATE UNIQUE INDEX IF NOT EXISTS "table_reservations_code_key" ON "table_reservations"("code");
CREATE INDEX IF NOT EXISTS "table_reservations_restaurant_id_reserve_date_slot_time_idx" ON "table_reservations"("restaurant_id", "reserve_date", "slot_time");
CREATE INDEX IF NOT EXISTS "table_reservations_user_id_created_at_idx" ON "table_reservations"("user_id", "created_at");
ALTER TABLE "table_reservations" DROP CONSTRAINT IF EXISTS "table_reservations_restaurant_id_fkey";
ALTER TABLE "table_reservations" ADD CONSTRAINT "table_reservations_restaurant_id_fkey" FOREIGN KEY ("restaurant_id") REFERENCES "restaurants"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "table_reservations" DROP CONSTRAINT IF EXISTS "table_reservations_user_id_fkey";
ALTER TABLE "table_reservations" ADD CONSTRAINT "table_reservations_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

INSERT INTO "permissions" ("id", "key", "scope") VALUES
  (gen_random_uuid(), 'restaurant.manage.own_property', 'PROPERTY'),
  (gen_random_uuid(), 'reservation.manage.own_property', 'PROPERTY'),
  (gen_random_uuid(), 'reservation.create.own', 'OWN'),
  (gen_random_uuid(), 'restaurant.approve.global', 'GLOBAL'),
  (gen_random_uuid(), 'reservation.read.global', 'GLOBAL')
ON CONFLICT ("key") DO NOTHING;

INSERT INTO "role_permissions" ("id", "role", "permission_id")
SELECT gen_random_uuid(), r.role::"UserRoleEnum", p.id
FROM "permissions" p
JOIN (VALUES
  ('USER', 'reservation.create.own'), ('PARTNER', 'reservation.create.own'), ('ADMIN', 'reservation.create.own'), ('OWNER', 'reservation.create.own'),
  ('PARTNER', 'restaurant.manage.own_property'), ('OWNER', 'restaurant.manage.own_property'),
  ('PARTNER', 'reservation.manage.own_property'), ('OWNER', 'reservation.manage.own_property'),
  ('ADMIN', 'restaurant.approve.global'), ('OWNER', 'restaurant.approve.global'),
  ('ADMIN', 'reservation.read.global'), ('OWNER', 'reservation.read.global')
) AS r(role, key) ON r.key = p.key
ON CONFLICT ("role", "permission_id") DO NOTHING;
