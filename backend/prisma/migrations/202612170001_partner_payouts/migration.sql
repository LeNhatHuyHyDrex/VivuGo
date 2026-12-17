-- Partner payouts: bank account, payout requests and the bookings each one settles. Additive only.
CREATE TYPE "PayoutStatus" AS ENUM ('REQUESTED', 'PAID', 'REJECTED');

CREATE TABLE "partner_payout_accounts" (
  "partner_id" UUID NOT NULL,
  "bank_bin" TEXT NOT NULL,
  "bank_name" TEXT NOT NULL,
  "account_number" TEXT NOT NULL,
  "account_holder" TEXT NOT NULL,
  "qr_image_url" TEXT,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "partner_payout_accounts_pkey" PRIMARY KEY ("partner_id"),
  CONSTRAINT "partner_payout_accounts_partner_id_fkey" FOREIGN KEY ("partner_id") REFERENCES "partner_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "payouts" (
  "id" UUID NOT NULL,
  "code" TEXT NOT NULL,
  "partner_id" UUID NOT NULL,
  "status" "PayoutStatus" NOT NULL DEFAULT 'REQUESTED',
  "is_demo" BOOLEAN NOT NULL DEFAULT false,
  "commission_bps" INTEGER NOT NULL,
  "gross_minor" BIGINT NOT NULL,
  "commission_minor" BIGINT NOT NULL,
  "net_minor" BIGINT NOT NULL,
  "bank_bin" TEXT NOT NULL,
  "bank_name" TEXT NOT NULL,
  "account_number" TEXT NOT NULL,
  "account_holder" TEXT NOT NULL,
  "qr_image_url" TEXT,
  "transfer_ref" TEXT,
  "note" TEXT,
  "requested_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "processed_at" TIMESTAMPTZ(6),
  "processed_by" UUID,
  CONSTRAINT "payouts_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "payouts_partner_id_fkey" FOREIGN KEY ("partner_id") REFERENCES "partner_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "payouts_code_key" ON "payouts"("code");
CREATE INDEX "payouts_partner_id_requested_at_idx" ON "payouts"("partner_id", "requested_at");
CREATE INDEX "payouts_status_requested_at_idx" ON "payouts"("status", "requested_at");

CREATE TABLE "payout_items" (
  "id" UUID NOT NULL,
  "payout_id" UUID NOT NULL,
  "booking_id" UUID NOT NULL,
  "gross_minor" BIGINT NOT NULL,
  "commission_minor" BIGINT NOT NULL,
  "net_minor" BIGINT NOT NULL,
  CONSTRAINT "payout_items_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "payout_items_payout_id_fkey" FOREIGN KEY ("payout_id") REFERENCES "payouts"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "payout_items_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "bookings"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
-- One booking is settled at most once.
CREATE UNIQUE INDEX "payout_items_booking_id_key" ON "payout_items"("booking_id");
CREATE INDEX "payout_items_payout_id_idx" ON "payout_items"("payout_id");

-- Bank details must stay out of Supabase's public Data API; the backend connects as owner.
ALTER TABLE "partner_payout_accounts" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "payouts" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "payout_items" ENABLE ROW LEVEL SECURITY;
