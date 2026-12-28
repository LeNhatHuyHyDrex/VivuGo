-- VivuGo: cấu trúc cơ sở dữ liệu PostgreSQL (66 bảng), trigger và quyền mặc định.
-- Chạy trên một database trống. Không chứa dữ liệu người dùng.

-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateExtension
CREATE EXTENSION IF NOT EXISTS "citext";

-- CreateExtension
CREATE EXTENSION IF NOT EXISTS "pg_trgm";

-- CreateExtension
CREATE EXTENSION IF NOT EXISTS "postgis";

-- CreateEnum
CREATE TYPE "UserRoleEnum" AS ENUM ('USER', 'PARTNER', 'ADMIN', 'OWNER');

-- CreateEnum
CREATE TYPE "UserStatus" AS ENUM ('ACTIVE', 'SUSPENDED', 'DELETED');

-- CreateEnum
CREATE TYPE "EntitySource" AS ENUM ('VIVUGO', 'GOOGLE_PLACES', 'MANUAL_IMPORT');

-- CreateEnum
CREATE TYPE "FreshnessState" AS ENUM ('FRESH', 'STALE', 'EXPIRED', 'UNKNOWN');

-- CreateEnum
CREATE TYPE "CatalogStatus" AS ENUM ('ACTIVE', 'INACTIVE', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "AccommodationType" AS ENUM ('HOTEL', 'HOMESTAY', 'VILLA', 'RESORT', 'HOSTEL', 'APARTMENT', 'GUESTHOUSE');

-- CreateEnum
CREATE TYPE "VerificationStatus" AS ENUM ('UNVERIFIED', 'PENDING', 'VERIFIED', 'REJECTED');

-- CreateEnum
CREATE TYPE "AccommodationStatus" AS ENUM ('DRAFT', 'PENDING_REVIEW', 'ACTIVE', 'SUSPENDED', 'REJECTED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "Bookability" AS ENUM ('DISCOVERY_ONLY', 'EXTERNAL_BOOKING', 'VIVUGO_BOOKABLE');

-- CreateEnum
CREATE TYPE "ClaimStatus" AS ENUM ('DRAFT', 'SUBMITTED', 'UNDER_REVIEW', 'NEED_MORE_INFO', 'APPROVED', 'REJECTED', 'WITHDRAWN', 'CONFLICT');

-- CreateEnum
CREATE TYPE "InventoryStatus" AS ENUM ('OPEN', 'CLOSED', 'STOP_SELL');

-- CreateEnum
CREATE TYPE "PolicyType" AS ENUM ('CANCELLATION', 'CHECK_IN_CHECK_OUT', 'CHILDREN', 'PETS', 'PAYMENT', 'HOUSE_RULES', 'OTHER');

-- CreateEnum
CREATE TYPE "BookingStatus" AS ENUM ('PENDING_PAYMENT', 'PAID', 'CONFIRMED', 'COMPLETED', 'EXPIRED', 'PAYMENT_FAILED', 'CANCEL_REQUESTED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "BookingItemType" AS ENUM ('ROOM', 'NIGHT', 'FEE', 'TAX', 'DISCOUNT');

-- CreateEnum
CREATE TYPE "PaymentStatus" AS ENUM ('PENDING', 'PROCESSING', 'SUCCESS', 'FAILED', 'EXPIRED', 'REFUNDED', 'PARTIALLY_REFUNDED');

-- CreateEnum
CREATE TYPE "PaymentProviderKind" AS ENUM ('PAYOS', 'VIETQR', 'MOCK');

-- CreateEnum
CREATE TYPE "TripStatus" AS ENUM ('DRAFT', 'PLANNED', 'UPCOMING', 'IN_PROGRESS', 'COMPLETED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "TripVisibility" AS ENUM ('PRIVATE', 'UNLISTED', 'PUBLIC');

-- CreateEnum
CREATE TYPE "TripModerationState" AS ENUM ('NONE', 'PENDING', 'APPROVED', 'REJECTED', 'HIDDEN');

-- CreateEnum
CREATE TYPE "TripItemKind" AS ENUM ('PLACE', 'RESTAURANT', 'ACCOMMODATION', 'ACTIVITY', 'TRANSPORT', 'NOTE');

-- CreateEnum
CREATE TYPE "TripItemSource" AS ENUM ('AI_MANUAL', 'AI_GENERATED', 'USER_EDITED', 'REFERENCE_ONLY');

-- CreateEnum
CREATE TYPE "ReviewStatus" AS ENUM ('PENDING', 'PUBLISHED', 'HIDDEN', 'REMOVED');

-- CreateEnum
CREATE TYPE "ReportStatus" AS ENUM ('OPEN', 'REVIEWING', 'RESOLVED', 'DISMISSED');

-- CreateEnum
CREATE TYPE "ReportTargetType" AS ENUM ('TRIP', 'COMMENT', 'REVIEW', 'USER', 'ACCOMMODATION', 'MEDIA');

-- CreateEnum
CREATE TYPE "NotificationChannel" AS ENUM ('IN_APP', 'EMAIL', 'PUSH');

-- CreateEnum
CREATE TYPE "NotificationStatus" AS ENUM ('QUEUED', 'SENT', 'FAILED', 'READ');

-- CreateEnum
CREATE TYPE "EmailStatus" AS ENUM ('QUEUED', 'SENT', 'DELIVERED', 'BOUNCED', 'COMPLAINED', 'FAILED');

-- CreateEnum
CREATE TYPE "AiRunStatus" AS ENUM ('QUEUED', 'RUNNING', 'SUCCEEDED', 'VALIDATION_FAILED', 'FAILED', 'TIMEOUT');

-- CreateEnum
CREATE TYPE "AiPromptStatus" AS ENUM ('DRAFT', 'ACTIVE', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "PermissionScope" AS ENUM ('OWN', 'PROPERTY', 'GLOBAL');

-- CreateEnum
CREATE TYPE "DiscountType" AS ENUM ('PERCENT', 'FIXED_AMOUNT');

-- CreateEnum
CREATE TYPE "PromotionStatus" AS ENUM ('ACTIVE', 'EXPIRED', 'DISABLED');

-- CreateEnum
CREATE TYPE "RefundStatus" AS ENUM ('PENDING', 'SUCCEEDED', 'FAILED');

-- CreateEnum
CREATE TYPE "FingerprintJobStatus" AS ENUM ('QUEUED', 'RUNNING', 'SUCCEEDED', 'FAILED');

-- CreateEnum
CREATE TYPE "NewsAuthorType" AS ENUM ('EDITORIAL', 'USER', 'PARTNER');

-- CreateEnum
CREATE TYPE "PayoutStatus" AS ENUM ('REQUESTED', 'PAID', 'REJECTED');

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL,
    "firebase_uid" TEXT NOT NULL,
    "email" CITEXT,
    "phone" TEXT,
    "display_name" TEXT,
    "avatar_url" TEXT,
    "status" "UserStatus" NOT NULL DEFAULT 'ACTIVE',
    "primary_role" "UserRoleEnum" NOT NULL DEFAULT 'USER',
    "locale" TEXT NOT NULL DEFAULT 'vi-VN',
    "timezone" TEXT NOT NULL DEFAULT 'Asia/Ho_Chi_Minh',
    "last_login_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "deleted_at" TIMESTAMPTZ(6),

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_roles" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "role" "UserRoleEnum" NOT NULL,
    "granted_by" UUID,
    "granted_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "user_roles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "permissions" (
    "id" UUID NOT NULL,
    "key" TEXT NOT NULL,
    "description" TEXT,
    "scope" "PermissionScope" NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "permissions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "role_permissions" (
    "id" UUID NOT NULL,
    "role" "UserRoleEnum" NOT NULL,
    "permission_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "role_permissions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_preferences" (
    "user_id" UUID NOT NULL,
    "travel_styles" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "budget_level" TEXT,
    "dietary" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "preferred_transport" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "notify_email" BOOLEAN NOT NULL DEFAULT true,
    "notify_push" BOOLEAN NOT NULL DEFAULT true,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "user_preferences_pkey" PRIMARY KEY ("user_id")
);

-- CreateTable
CREATE TABLE "places" (
    "source_image_url" TEXT,
    "id" UUID NOT NULL,
    "source" "EntitySource" NOT NULL,
    "external_id" TEXT,
    "slug" CITEXT NOT NULL,
    "name" TEXT NOT NULL,
    "name_normalized" TEXT,
    "category" TEXT,
    "description" TEXT,
    "address_line" TEXT,
    "ward" TEXT,
    "district" TEXT,
    "city" TEXT,
    "country_code" TEXT NOT NULL DEFAULT 'VN',
    "lat" DECIMAL(9,6),
    "lng" DECIMAL(9,6),
    "location" geography(Point,4326),
    "opening_hours" JSONB,
    "price_level" SMALLINT,
    "rating_avg" DECIMAL(2,1),
    "rating_count" INTEGER,
    "source_fetched_at" TIMESTAMPTZ(6),
    "freshness" "FreshnessState" NOT NULL DEFAULT 'UNKNOWN',
    "status" "CatalogStatus" NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "deleted_at" TIMESTAMPTZ(6),

    CONSTRAINT "places_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "restaurants" (
    "source_image_url" TEXT,
    "id" UUID NOT NULL,
    "source" "EntitySource" NOT NULL,
    "external_id" TEXT,
    "slug" CITEXT NOT NULL,
    "name" TEXT NOT NULL,
    "name_normalized" TEXT,
    "cuisine_types" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "price_range" TEXT,
    "reservation_url" TEXT,
    "description" TEXT,
    "address_line" TEXT,
    "ward" TEXT,
    "district" TEXT,
    "city" TEXT,
    "country_code" TEXT NOT NULL DEFAULT 'VN',
    "lat" DECIMAL(9,6),
    "lng" DECIMAL(9,6),
    "location" geography(Point,4326),
    "opening_hours" JSONB,
    "rating_avg" DECIMAL(2,1),
    "rating_count" INTEGER,
    "source_fetched_at" TIMESTAMPTZ(6),
    "freshness" "FreshnessState" NOT NULL DEFAULT 'UNKNOWN',
    "status" "CatalogStatus" NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "deleted_at" TIMESTAMPTZ(6),
    "partner_id" UUID,
    "partner_status" TEXT,
    "review_reason" TEXT,
    "phone" TEXT,
    "reservation_settings" JSONB,

    CONSTRAINT "restaurants_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "table_reservations" (
    "id" UUID NOT NULL,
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
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "table_reservations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "destinations" (
    "id" UUID NOT NULL,
    "slug" CITEXT NOT NULL,
    "name" TEXT NOT NULL,
    "region" TEXT,
    "description" TEXT,
    "hero_image_url" TEXT,
    "lat" DECIMAL(9,6),
    "lng" DECIMAL(9,6),
    "location" geography(Point,4326),
    "best_seasons" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "status" "CatalogStatus" NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "destinations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "data_sources" (
    "id" UUID NOT NULL,
    "entity_type" TEXT NOT NULL,
    "entity_id" UUID NOT NULL,
    "source" "EntitySource" NOT NULL,
    "external_id" TEXT,
    "fetched_at" TIMESTAMPTZ(6) NOT NULL,
    "expires_at" TIMESTAMPTZ(6),
    "payload_hash" TEXT,
    "raw" JSONB,

    CONSTRAINT "data_sources_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "media_assets" (
    "id" UUID NOT NULL,
    "owner_type" TEXT NOT NULL,
    "owner_id" UUID NOT NULL,
    "cloudinary_public_id" TEXT NOT NULL,
    "secure_url" TEXT NOT NULL,
    "resource_type" TEXT,
    "format" TEXT,
    "width" INTEGER,
    "height" INTEGER,
    "bytes" BIGINT,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "moderation_state" "TripModerationState" NOT NULL DEFAULT 'NONE',
    "rejection_reason" TEXT,
    "is_cover" BOOLEAN NOT NULL DEFAULT false,
    "moderated_by" UUID,
    "moderated_at" TIMESTAMPTZ(6),
    "uploaded_by" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMPTZ(6),

    CONSTRAINT "media_assets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "news_articles" (
    "id" SERIAL NOT NULL,
    "slug" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "excerpt" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "image" TEXT,
    "category" TEXT NOT NULL,
    "read_time" TEXT,
    "is_featured" BOOLEAN NOT NULL DEFAULT false,
    "author_name" TEXT,
    "view_count" INTEGER NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'PUBLISHED',
    "published_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "author_type" "NewsAuthorType" NOT NULL DEFAULT 'EDITORIAL',
    "author_id" UUID,
    "accommodation_id" UUID,
    "restaurant_id" UUID,
    "destination" TEXT,
    "like_count" INTEGER NOT NULL DEFAULT 0,
    "moderation_note" TEXT,
    "submitted_at" TIMESTAMPTZ(6),
    "attached_trip_ids" TEXT[] DEFAULT ARRAY[]::TEXT[],

    CONSTRAINT "news_articles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "news_likes" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "article_id" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "news_likes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "weather_cache" (
    "id" UUID NOT NULL,
    "lat_rounded" DECIMAL(6,3) NOT NULL,
    "lng_rounded" DECIMAL(6,3) NOT NULL,
    "forecast_date" DATE NOT NULL,
    "provider" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "fetched_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "weather_cache_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "accommodations" (
    "id" UUID NOT NULL,
    "slug" CITEXT NOT NULL,
    "name" TEXT NOT NULL,
    "name_normalized" TEXT,
    "type" "AccommodationType" NOT NULL,
    "description" TEXT,
    "address_line" TEXT,
    "ward" TEXT,
    "district" TEXT,
    "city" TEXT,
    "country_code" TEXT NOT NULL DEFAULT 'VN',
    "lat" DECIMAL(9,6),
    "lng" DECIMAL(9,6),
    "location" geography(Point,4326),
    "place_id" UUID,
    "google_place_id" TEXT,
    "source" "EntitySource" NOT NULL DEFAULT 'VIVUGO',
    "partner_id" UUID,
    "verification_status" "VerificationStatus" NOT NULL DEFAULT 'UNVERIFIED',
    "status" "AccommodationStatus" NOT NULL DEFAULT 'DRAFT',
    "bookability" "Bookability" NOT NULL DEFAULT 'DISCOVERY_ONLY',
    "readiness_passed_at" TIMESTAMPTZ(6),
    "rating_avg" DECIMAL(2,1),
    "review_count" INTEGER NOT NULL DEFAULT 0,
    "amenities" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "check_in_time" TEXT,
    "check_out_time" TEXT,
    "freshness" "FreshnessState" NOT NULL DEFAULT 'UNKNOWN',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "deleted_at" TIMESTAMPTZ(6),

    CONSTRAINT "accommodations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "room_types" (
    "id" UUID NOT NULL,
    "accommodation_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "max_occupancy" SMALLINT NOT NULL,
    "max_adults" SMALLINT,
    "max_children" SMALLINT,
    "bed_config" JSONB,
    "base_price_minor" BIGINT NOT NULL,
    "currency" CHAR(3) NOT NULL DEFAULT 'VND',
    "size_sqm" DECIMAL(6,2),
    "amenities" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "total_units" INTEGER NOT NULL,
    "status" "CatalogStatus" NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "deleted_at" TIMESTAMPTZ(6),

    CONSTRAINT "room_types_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "room_rates" (
    "id" UUID NOT NULL,
    "room_type_id" UUID NOT NULL,
    "stay_date" DATE NOT NULL,
    "price_minor" BIGINT NOT NULL,
    "currency" CHAR(3) NOT NULL,
    "min_stay_nights" SMALLINT NOT NULL DEFAULT 1,
    "closed_to_arrival" BOOLEAN NOT NULL DEFAULT false,
    "closed_to_departure" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "room_rates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "room_inventory" (
    "id" UUID NOT NULL,
    "room_type_id" UUID NOT NULL,
    "stay_date" DATE NOT NULL,
    "total_units" INTEGER NOT NULL,
    "booked_units" INTEGER NOT NULL DEFAULT 0,
    "held_units" INTEGER NOT NULL DEFAULT 0,
    "status" "InventoryStatus" NOT NULL DEFAULT 'OPEN',
    "version" INTEGER NOT NULL DEFAULT 0,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "room_inventory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "inventory_holds" (
    "id" UUID NOT NULL,
    "booking_id" UUID,
    "room_type_id" UUID NOT NULL,
    "stay_date" DATE NOT NULL,
    "units" INTEGER NOT NULL,
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "released_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "inventory_holds_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "accommodation_policies" (
    "id" UUID NOT NULL,
    "accommodation_id" UUID NOT NULL,
    "type" "PolicyType" NOT NULL,
    "title" TEXT,
    "description" TEXT,
    "is_refundable" BOOLEAN NOT NULL DEFAULT false,
    "free_cancel_until_hours" INTEGER,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "accommodation_policies_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "promotions" (
    "id" UUID NOT NULL,
    "code" CITEXT NOT NULL,
    "title" TEXT NOT NULL,
    "discount_type" "DiscountType" NOT NULL,
    "discount_value" INTEGER NOT NULL,
    "max_discount_minor" BIGINT,
    "min_spend_minor" BIGINT,
    "scope_accommodation_id" UUID,
    "valid_from" TIMESTAMPTZ(6) NOT NULL,
    "valid_until" TIMESTAMPTZ(6) NOT NULL,
    "status" "PromotionStatus" NOT NULL DEFAULT 'ACTIVE',
    "usage_limit" INTEGER,
    "used_count" INTEGER NOT NULL DEFAULT 0,
    "created_by" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "promotions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "partner_profiles" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "business_name" TEXT NOT NULL,
    "legal_name" TEXT,
    "tax_code" TEXT,
    "contact_email" TEXT,
    "contact_phone" TEXT,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "verified_at" TIMESTAMPTZ(6),
    "business_type" TEXT,
    "city" TEXT,
    "address" TEXT,
    "website" TEXT,
    "application_note" TEXT,
    "submitted_at" TIMESTAMPTZ(6),
    "decision_reason" TEXT,
    "decided_at" TIMESTAMPTZ(6),
    "decided_by" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "partner_profiles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "listing_review_events" (
    "id" UUID NOT NULL,
    "accommodation_id" UUID NOT NULL,
    "action" TEXT NOT NULL,
    "reason" TEXT,
    "actor_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "listing_review_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "accommodation_claims" (
    "id" UUID NOT NULL,
    "partner_id" UUID NOT NULL,
    "place_id" UUID NOT NULL,
    "google_place_id" TEXT,
    "accommodation_id" UUID,
    "status" "ClaimStatus" NOT NULL DEFAULT 'DRAFT',
    "submitted_at" TIMESTAMPTZ(6),
    "decided_at" TIMESTAMPTZ(6),
    "decided_by" UUID,
    "decision_reason" TEXT,
    "conflict_with_claim_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "accommodation_claims_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "claim_evidence" (
    "id" UUID NOT NULL,
    "claim_id" UUID NOT NULL,
    "media_asset_id" UUID NOT NULL,
    "evidence_type" TEXT NOT NULL,
    "note" TEXT,
    "gps_lat" DECIMAL(9,6),
    "gps_lng" DECIMAL(9,6),
    "captured_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "claim_evidence_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "claim_review_events" (
    "id" UUID NOT NULL,
    "claim_id" UUID NOT NULL,
    "actor_id" UUID NOT NULL,
    "action" TEXT NOT NULL,
    "from_status" TEXT,
    "to_status" TEXT NOT NULL,
    "note" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "claim_review_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "listing_readiness_checks" (
    "id" UUID NOT NULL,
    "accommodation_id" UUID NOT NULL,
    "checked_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "passed" BOOLEAN NOT NULL,
    "failed_rules" JSONB,
    "checked_by" UUID,

    CONSTRAINT "listing_readiness_checks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "bookings" (
    "id" UUID NOT NULL,
    "booking_code" TEXT NOT NULL,
    "user_id" UUID NOT NULL,
    "accommodation_id" UUID NOT NULL,
    "status" "BookingStatus" NOT NULL DEFAULT 'PENDING_PAYMENT',
    "check_in_date" DATE NOT NULL,
    "check_out_date" DATE NOT NULL,
    "nights" SMALLINT NOT NULL,
    "adults" SMALLINT NOT NULL DEFAULT 1,
    "children" SMALLINT NOT NULL DEFAULT 0,
    "rooms_count" SMALLINT NOT NULL DEFAULT 1,
    "currency" CHAR(3) NOT NULL DEFAULT 'VND',
    "subtotal_minor" BIGINT NOT NULL,
    "tax_minor" BIGINT NOT NULL DEFAULT 0,
    "fee_minor" BIGINT NOT NULL DEFAULT 0,
    "discount_minor" BIGINT NOT NULL DEFAULT 0,
    "total_minor" BIGINT NOT NULL,
    "guest_name" TEXT,
    "guest_email" CITEXT,
    "guest_phone" TEXT,
    "special_request" TEXT,
    "contact_snapshot" JSONB,
    "pricing_snapshot" JSONB,
    "expires_at" TIMESTAMPTZ(6),
    "confirmed_at" TIMESTAMPTZ(6),
    "completed_at" TIMESTAMPTZ(6),
    "cancelled_at" TIMESTAMPTZ(6),
    "cancel_reason" TEXT,
    "cancellation_policy_snapshot" JSONB,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "bookings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "booking_items" (
    "id" UUID NOT NULL,
    "booking_id" UUID NOT NULL,
    "item_type" "BookingItemType" NOT NULL,
    "room_type_id" UUID,
    "room_type_name_snapshot" TEXT,
    "stay_date" DATE,
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "unit_price_minor" BIGINT NOT NULL,
    "amount_minor" BIGINT NOT NULL,
    "description" TEXT,

    CONSTRAINT "booking_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "booking_status_events" (
    "id" UUID NOT NULL,
    "booking_id" UUID NOT NULL,
    "from_status" "BookingStatus",
    "to_status" "BookingStatus" NOT NULL,
    "actor_type" TEXT NOT NULL,
    "actor_id" UUID,
    "reason" TEXT,
    "metadata" JSONB,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "booking_status_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payments" (
    "id" UUID NOT NULL,
    "booking_id" UUID NOT NULL,
    "provider" "PaymentProviderKind" NOT NULL,
    "status" "PaymentStatus" NOT NULL DEFAULT 'PENDING',
    "amount_minor" BIGINT NOT NULL,
    "currency" CHAR(3) NOT NULL,
    "provider_order_code" TEXT NOT NULL,
    "provider_transaction_id" TEXT,
    "provider_payload" JSONB,
    "checkout_url" TEXT,
    "qr_payload" TEXT,
    "expires_at" TIMESTAMPTZ(6),
    "paid_at" TIMESTAMPTZ(6),
    "failure_reason" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "payments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payment_webhook_events" (
    "id" UUID NOT NULL,
    "provider" "PaymentProviderKind" NOT NULL,
    "event_id" TEXT NOT NULL,
    "signature" TEXT,
    "signature_valid" BOOLEAN NOT NULL DEFAULT false,
    "raw_body" JSONB,
    "received_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "processed_at" TIMESTAMPTZ(6),
    "process_result" TEXT,
    "error" TEXT,
    "payment_id" UUID,

    CONSTRAINT "payment_webhook_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "idempotency_keys" (
    "id" UUID NOT NULL,
    "key" TEXT NOT NULL,
    "user_id" UUID,
    "endpoint" TEXT NOT NULL,
    "request_hash" TEXT,
    "response_status" INTEGER,
    "response_body" JSONB,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "idempotency_keys_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "refunds" (
    "id" UUID NOT NULL,
    "payment_id" UUID NOT NULL,
    "amount_minor" BIGINT NOT NULL,
    "currency" CHAR(3) NOT NULL,
    "status" "RefundStatus" NOT NULL DEFAULT 'PENDING',
    "reason" TEXT,
    "provider_refund_id" TEXT,
    "requested_by" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "refunds_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "trips" (
    "id" UUID NOT NULL,
    "owner_id" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "destination_summary" TEXT,
    "start_date" DATE,
    "end_date" DATE,
    "travelers" SMALLINT,
    "budget_minor" BIGINT,
    "currency" CHAR(3),
    "status" "TripStatus" NOT NULL DEFAULT 'DRAFT',
    "visibility" "TripVisibility" NOT NULL DEFAULT 'PRIVATE',
    "moderation_state" "TripModerationState" NOT NULL DEFAULT 'NONE',
    "published_at" TIMESTAMPTZ(6),
    "source_trip_id" UUID,
    "source_trip_version" INTEGER,
    "trip_group_id" UUID,
    "fingerprint" TEXT,
    "fingerprint_version" INTEGER,
    "is_verified" BOOLEAN NOT NULL DEFAULT false,
    "verified_reason" TEXT,
    "cover_media_id" UUID,
    "like_count" INTEGER NOT NULL DEFAULT 0,
    "comment_count" INTEGER NOT NULL DEFAULT 0,
    "use_count" INTEGER NOT NULL DEFAULT 0,
    "rating_avg" DECIMAL(2,1),
    "rating_count" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "deleted_at" TIMESTAMPTZ(6),
    "is_sample" BOOLEAN NOT NULL DEFAULT false,
    "sample_order" INTEGER,
    "sample_hidden" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "trips_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "trip_days" (
    "id" UUID NOT NULL,
    "trip_id" UUID NOT NULL,
    "day_index" SMALLINT NOT NULL,
    "date" DATE,
    "title" TEXT,
    "note" TEXT,

    CONSTRAINT "trip_days_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "trip_items" (
    "id" UUID NOT NULL,
    "trip_day_id" UUID NOT NULL,
    "order_index" SMALLINT NOT NULL,
    "kind" "TripItemKind" NOT NULL,
    "source" "TripItemSource" NOT NULL,
    "place_id" UUID,
    "restaurant_id" UUID,
    "accommodation_id" UUID,
    "title_snapshot" TEXT NOT NULL,
    "start_time" TEXT,
    "end_time" TEXT,
    "duration_minutes" INTEGER,
    "estimated_cost_minor" BIGINT,
    "transport_mode" TEXT,
    "travel_minutes_from_previous" INTEGER,
    "distance_meters_from_previous" INTEGER,
    "note" TEXT,
    "ai_rationale" TEXT,
    "snapshot" JSONB,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "trip_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "trip_groups" (
    "id" UUID NOT NULL,
    "fingerprint" TEXT NOT NULL,
    "fingerprint_version" INTEGER NOT NULL,
    "destination_key" TEXT,
    "day_count" SMALLINT,
    "canonical_payload" JSONB,
    "member_count" INTEGER NOT NULL DEFAULT 0,
    "original_trip_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "trip_groups_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "trip_uses" (
    "id" UUID NOT NULL,
    "source_trip_id" UUID NOT NULL,
    "derived_trip_id" UUID NOT NULL,
    "used_by" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "trip_uses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "trip_likes" (
    "trip_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "trip_likes_pkey" PRIMARY KEY ("trip_id","user_id")
);

-- CreateTable
CREATE TABLE "comments" (
    "id" UUID NOT NULL,
    "trip_id" UUID,
    "review_id" UUID,
    "parent_comment_id" UUID,
    "user_id" UUID NOT NULL,
    "body" TEXT NOT NULL,
    "status" "ReviewStatus" NOT NULL DEFAULT 'PUBLISHED',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "deleted_at" TIMESTAMPTZ(6),

    CONSTRAINT "comments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "favorites" (
    "user_id" UUID NOT NULL,
    "entity_type" TEXT NOT NULL,
    "entity_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "favorites_pkey" PRIMARY KEY ("user_id","entity_type","entity_id")
);

-- CreateTable
CREATE TABLE "follows" (
    "follower_id" UUID NOT NULL,
    "followee_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "follows_pkey" PRIMARY KEY ("follower_id","followee_id")
);

-- CreateTable
CREATE TABLE "site_feedback" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "rating" SMALLINT NOT NULL,
    "body" TEXT NOT NULL,
    "status" "ReviewStatus" NOT NULL DEFAULT 'PUBLISHED',
    "moderated_by" UUID,
    "moderated_at" TIMESTAMPTZ(6),
    "moderation_note" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "site_feedback_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "trip_ratings" (
    "trip_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "score" SMALLINT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "trip_ratings_pkey" PRIMARY KEY ("trip_id","user_id")
);

-- CreateTable
CREATE TABLE "reviews" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "accommodation_id" UUID,
    "place_id" UUID,
    "restaurant_id" UUID,
    "booking_id" UUID,
    "rating" SMALLINT NOT NULL,
    "title" TEXT,
    "body" TEXT,
    "status" "ReviewStatus" NOT NULL DEFAULT 'PENDING',
    "is_verified_stay" BOOLEAN NOT NULL DEFAULT false,
    "moderated_by" UUID,
    "moderated_at" TIMESTAMPTZ(6),
    "moderation_note" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "deleted_at" TIMESTAMPTZ(6),

    CONSTRAINT "reviews_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "moderation_reports" (
    "id" UUID NOT NULL,
    "reporter_id" UUID NOT NULL,
    "target_type" "ReportTargetType" NOT NULL,
    "target_id" UUID NOT NULL,
    "reason" TEXT NOT NULL,
    "detail" TEXT,
    "status" "ReportStatus" NOT NULL DEFAULT 'OPEN',
    "handled_by" UUID,
    "handled_at" TIMESTAMPTZ(6),
    "resolution_note" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "moderation_reports_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "trip_fingerprint_jobs" (
    "id" UUID NOT NULL,
    "trip_id" UUID NOT NULL,
    "status" "FingerprintJobStatus" NOT NULL DEFAULT 'QUEUED',
    "fingerprint" TEXT,
    "error" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "processed_at" TIMESTAMPTZ(6),

    CONSTRAINT "trip_fingerprint_jobs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notifications" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "channel" "NotificationChannel" NOT NULL,
    "status" "NotificationStatus" NOT NULL DEFAULT 'QUEUED',
    "type" TEXT NOT NULL,
    "title" TEXT,
    "body" TEXT,
    "deep_link" TEXT,
    "payload" JSONB,
    "read_at" TIMESTAMPTZ(6),
    "sent_at" TIMESTAMPTZ(6),
    "failed_at" TIMESTAMPTZ(6),
    "retry_count" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "email_logs" (
    "id" UUID NOT NULL,
    "user_id" UUID,
    "to_email" CITEXT NOT NULL,
    "template_key" TEXT NOT NULL,
    "provider_message_id" TEXT,
    "status" "EmailStatus" NOT NULL DEFAULT 'QUEUED',
    "error" TEXT,
    "payload" JSONB,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "email_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "push_tokens" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "token" TEXT NOT NULL,
    "platform" TEXT NOT NULL,
    "device_id" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "last_seen_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "push_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_logs" (
    "id" UUID NOT NULL,
    "actor_id" UUID,
    "actorRole" "UserRoleEnum",
    "action" TEXT NOT NULL,
    "target_type" TEXT NOT NULL,
    "target_id" UUID NOT NULL,
    "before" JSONB,
    "after" JSONB,
    "ip" TEXT,
    "user_agent" TEXT,
    "request_id" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "system_settings" (
    "key" TEXT NOT NULL,
    "value" JSONB NOT NULL,
    "description" TEXT,
    "updated_by" UUID,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "system_settings_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "ai_providers" (
    "id" UUID NOT NULL,
    "key" TEXT NOT NULL,
    "display_name" TEXT,
    "base_url" TEXT,
    "secret_ref" TEXT NOT NULL,
    "is_enabled" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "ai_providers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ai_models" (
    "id" UUID NOT NULL,
    "provider_id" UUID NOT NULL,
    "model_key" TEXT NOT NULL,
    "display_name" TEXT,
    "max_tokens" INTEGER,
    "input_cost_per_1k_minor" BIGINT,
    "output_cost_per_1k_minor" BIGINT,
    "is_enabled" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "ai_models_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ai_prompts" (
    "id" UUID NOT NULL,
    "key" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "status" "AiPromptStatus" NOT NULL DEFAULT 'DRAFT',
    "template" TEXT NOT NULL,
    "variables" JSONB,
    "output_schema" JSONB,
    "created_by" UUID NOT NULL,
    "approved_by" UUID,
    "activated_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ai_prompts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ai_tool_policies" (
    "id" UUID NOT NULL,
    "prompt_id" UUID,
    "tool_key" TEXT NOT NULL,
    "is_enabled" BOOLEAN NOT NULL DEFAULT true,
    "max_calls_per_run" INTEGER,
    "timeout_ms" INTEGER,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "ai_tool_policies_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ai_runs" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "trip_id" UUID,
    "provider_id" UUID NOT NULL,
    "model_id" UUID NOT NULL,
    "prompt_id" UUID NOT NULL,
    "status" "AiRunStatus" NOT NULL DEFAULT 'QUEUED',
    "input" JSONB,
    "output_raw" JSONB,
    "output_validated" JSONB,
    "validation_errors" JSONB,
    "grounding_failures" JSONB,
    "tool_calls" JSONB,
    "prompt_tokens" INTEGER,
    "completion_tokens" INTEGER,
    "cost_minor" BIGINT,
    "latency_ms" INTEGER,
    "error" TEXT,
    "request_id" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finished_at" TIMESTAMPTZ(6),

    CONSTRAINT "ai_runs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ai_call_logs" (
    "id" UUID NOT NULL,
    "feature" TEXT NOT NULL,
    "source" TEXT NOT NULL DEFAULT 'WEB',
    "provider_id" TEXT,
    "model" TEXT,
    "status" TEXT NOT NULL,
    "user_id" UUID,
    "input_preview" TEXT,
    "output_preview" TEXT,
    "prompt_tokens" INTEGER NOT NULL DEFAULT 0,
    "completion_tokens" INTEGER NOT NULL DEFAULT 0,
    "tokens_estimated" BOOLEAN NOT NULL DEFAULT false,
    "latency_ms" INTEGER NOT NULL DEFAULT 0,
    "error" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ai_call_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ai_usage_daily" (
    "usage_date" DATE NOT NULL,
    "user_id" UUID NOT NULL,
    "provider_id" UUID NOT NULL,
    "run_count" INTEGER NOT NULL DEFAULT 0,
    "prompt_tokens" BIGINT NOT NULL DEFAULT 0,
    "completion_tokens" BIGINT NOT NULL DEFAULT 0,
    "cost_minor" BIGINT NOT NULL DEFAULT 0,

    CONSTRAINT "ai_usage_daily_pkey" PRIMARY KEY ("usage_date","user_id","provider_id")
);

-- CreateTable
CREATE TABLE "featured_sections" (
    "key" TEXT NOT NULL,
    "max_items" INTEGER NOT NULL DEFAULT 8,
    "updated_by" UUID,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "featured_sections_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "featured_items" (
    "id" UUID NOT NULL,
    "section_key" TEXT NOT NULL,
    "entity_type" TEXT NOT NULL,
    "entity_id" UUID NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "created_by" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "featured_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_interactions" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "entity_type" TEXT NOT NULL,
    "entity_id" UUID NOT NULL,
    "event" TEXT NOT NULL,
    "surface" TEXT,
    "context" JSONB,
    "model_version" TEXT,
    "client_event_id" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "user_interactions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "partner_payout_accounts" (
    "partner_id" UUID NOT NULL,
    "bank_bin" TEXT NOT NULL,
    "bank_name" TEXT NOT NULL,
    "account_number" TEXT NOT NULL,
    "account_holder" TEXT NOT NULL,
    "qr_image_url" TEXT,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "partner_payout_accounts_pkey" PRIMARY KEY ("partner_id")
);

-- CreateTable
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

    CONSTRAINT "payouts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payout_items" (
    "id" UUID NOT NULL,
    "payout_id" UUID NOT NULL,
    "booking_id" UUID NOT NULL,
    "gross_minor" BIGINT NOT NULL,
    "commission_minor" BIGINT NOT NULL,
    "net_minor" BIGINT NOT NULL,

    CONSTRAINT "payout_items_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_firebase_uid_key" ON "users"("firebase_uid");

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "users_phone_key" ON "users"("phone");

-- CreateIndex
CREATE INDEX "users_status_idx" ON "users"("status");

-- CreateIndex
CREATE UNIQUE INDEX "user_roles_user_id_role_key" ON "user_roles"("user_id", "role");

-- CreateIndex
CREATE UNIQUE INDEX "permissions_key_key" ON "permissions"("key");

-- CreateIndex
CREATE UNIQUE INDEX "role_permissions_role_permission_id_key" ON "role_permissions"("role", "permission_id");

-- CreateIndex
CREATE UNIQUE INDEX "places_slug_key" ON "places"("slug");

-- CreateIndex
CREATE INDEX "places_city_category_idx" ON "places"("city", "category");

-- CreateIndex
CREATE UNIQUE INDEX "places_source_external_id_key" ON "places"("source", "external_id");

-- CreateIndex
CREATE UNIQUE INDEX "restaurants_slug_key" ON "restaurants"("slug");

-- CreateIndex
CREATE INDEX "restaurants_city_idx" ON "restaurants"("city");

-- CreateIndex
CREATE INDEX "restaurants_partner_id_idx" ON "restaurants"("partner_id");

-- CreateIndex
CREATE UNIQUE INDEX "restaurants_source_external_id_key" ON "restaurants"("source", "external_id");

-- CreateIndex
CREATE UNIQUE INDEX "table_reservations_code_key" ON "table_reservations"("code");

-- CreateIndex
CREATE INDEX "table_reservations_restaurant_id_reserve_date_slot_time_idx" ON "table_reservations"("restaurant_id", "reserve_date", "slot_time");

-- CreateIndex
CREATE INDEX "table_reservations_user_id_created_at_idx" ON "table_reservations"("user_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "destinations_slug_key" ON "destinations"("slug");

-- CreateIndex
CREATE INDEX "data_sources_entity_type_entity_id_fetched_at_idx" ON "data_sources"("entity_type", "entity_id", "fetched_at" DESC);

-- CreateIndex
CREATE INDEX "media_assets_owner_type_owner_id_sort_order_idx" ON "media_assets"("owner_type", "owner_id", "sort_order");

-- CreateIndex
CREATE UNIQUE INDEX "news_articles_slug_key" ON "news_articles"("slug");

-- CreateIndex
CREATE INDEX "news_articles_category_published_at_idx" ON "news_articles"("category", "published_at");

-- CreateIndex
CREATE INDEX "news_articles_is_featured_published_at_idx" ON "news_articles"("is_featured", "published_at");

-- CreateIndex
CREATE INDEX "news_articles_status_author_type_published_at_idx" ON "news_articles"("status", "author_type", "published_at");

-- CreateIndex
CREATE INDEX "news_articles_author_id_idx" ON "news_articles"("author_id");

-- CreateIndex
CREATE INDEX "news_likes_article_id_idx" ON "news_likes"("article_id");

-- CreateIndex
CREATE UNIQUE INDEX "news_likes_user_id_article_id_key" ON "news_likes"("user_id", "article_id");

-- CreateIndex
CREATE UNIQUE INDEX "weather_cache_lat_rounded_lng_rounded_forecast_date_provide_key" ON "weather_cache"("lat_rounded", "lng_rounded", "forecast_date", "provider");

-- CreateIndex
CREATE UNIQUE INDEX "accommodations_slug_key" ON "accommodations"("slug");

-- CreateIndex
CREATE INDEX "accommodations_city_type_status_idx" ON "accommodations"("city", "type", "status");

-- CreateIndex
CREATE INDEX "accommodations_partner_id_idx" ON "accommodations"("partner_id");

-- CreateIndex
CREATE INDEX "accommodations_bookability_status_idx" ON "accommodations"("bookability", "status");

-- CreateIndex
CREATE UNIQUE INDEX "room_rates_room_type_id_stay_date_key" ON "room_rates"("room_type_id", "stay_date");

-- CreateIndex
CREATE UNIQUE INDEX "room_inventory_room_type_id_stay_date_key" ON "room_inventory"("room_type_id", "stay_date");

-- CreateIndex
CREATE INDEX "inventory_holds_expires_at_idx" ON "inventory_holds"("expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "promotions_code_key" ON "promotions"("code");

-- CreateIndex
CREATE UNIQUE INDEX "partner_profiles_user_id_key" ON "partner_profiles"("user_id");

-- CreateIndex
CREATE INDEX "listing_review_events_accommodation_id_created_at_idx" ON "listing_review_events"("accommodation_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "accommodation_claims_place_id_status_idx" ON "accommodation_claims"("place_id", "status");

-- CreateIndex
CREATE INDEX "claim_review_events_claim_id_created_at_idx" ON "claim_review_events"("claim_id", "created_at");

-- CreateIndex
CREATE INDEX "listing_readiness_checks_accommodation_id_checked_at_idx" ON "listing_readiness_checks"("accommodation_id", "checked_at" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "bookings_booking_code_key" ON "bookings"("booking_code");

-- CreateIndex
CREATE INDEX "bookings_user_id_status_created_at_idx" ON "bookings"("user_id", "status", "created_at" DESC);

-- CreateIndex
CREATE INDEX "bookings_accommodation_id_check_in_date_idx" ON "bookings"("accommodation_id", "check_in_date");

-- CreateIndex
CREATE INDEX "bookings_status_expires_at_idx" ON "bookings"("status", "expires_at");

-- CreateIndex
CREATE INDEX "booking_items_booking_id_idx" ON "booking_items"("booking_id");

-- CreateIndex
CREATE INDEX "booking_status_events_booking_id_created_at_idx" ON "booking_status_events"("booking_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "payments_provider_provider_order_code_key" ON "payments"("provider", "provider_order_code");

-- CreateIndex
CREATE UNIQUE INDEX "payment_webhook_events_provider_event_id_key" ON "payment_webhook_events"("provider", "event_id");

-- CreateIndex
CREATE INDEX "idempotency_keys_expires_at_idx" ON "idempotency_keys"("expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "idempotency_keys_key_endpoint_key" ON "idempotency_keys"("key", "endpoint");

-- CreateIndex
CREATE INDEX "trips_owner_id_status_idx" ON "trips"("owner_id", "status");

-- CreateIndex
CREATE INDEX "trips_visibility_moderation_state_published_at_idx" ON "trips"("visibility", "moderation_state", "published_at" DESC);

-- CreateIndex
CREATE INDEX "trips_trip_group_id_idx" ON "trips"("trip_group_id");

-- CreateIndex
CREATE INDEX "trips_fingerprint_fingerprint_version_idx" ON "trips"("fingerprint", "fingerprint_version");

-- CreateIndex
CREATE UNIQUE INDEX "trip_days_trip_id_day_index_key" ON "trip_days"("trip_id", "day_index");

-- CreateIndex
CREATE INDEX "trip_items_trip_day_id_order_index_idx" ON "trip_items"("trip_day_id", "order_index");

-- CreateIndex
CREATE UNIQUE INDEX "trip_groups_fingerprint_fingerprint_version_key" ON "trip_groups"("fingerprint", "fingerprint_version");

-- CreateIndex
CREATE UNIQUE INDEX "trip_uses_derived_trip_id_key" ON "trip_uses"("derived_trip_id");

-- CreateIndex
CREATE INDEX "trip_uses_source_trip_id_idx" ON "trip_uses"("source_trip_id");

-- CreateIndex
CREATE INDEX "comments_trip_id_created_at_idx" ON "comments"("trip_id", "created_at");

-- CreateIndex
CREATE INDEX "comments_review_id_created_at_idx" ON "comments"("review_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "site_feedback_user_id_key" ON "site_feedback"("user_id");

-- CreateIndex
CREATE INDEX "site_feedback_status_created_at_idx" ON "site_feedback"("status", "created_at");

-- CreateIndex
CREATE INDEX "reviews_accommodation_id_status_idx" ON "reviews"("accommodation_id", "status");

-- CreateIndex
CREATE INDEX "reviews_place_id_status_idx" ON "reviews"("place_id", "status");

-- CreateIndex
CREATE INDEX "reviews_restaurant_id_status_idx" ON "reviews"("restaurant_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "reviews_user_id_booking_id_key" ON "reviews"("user_id", "booking_id");

-- CreateIndex
CREATE INDEX "moderation_reports_target_type_target_id_idx" ON "moderation_reports"("target_type", "target_id");

-- CreateIndex
CREATE INDEX "moderation_reports_status_created_at_idx" ON "moderation_reports"("status", "created_at");

-- CreateIndex
CREATE INDEX "trip_fingerprint_jobs_status_created_at_idx" ON "trip_fingerprint_jobs"("status", "created_at");

-- CreateIndex
CREATE INDEX "notifications_user_id_read_at_created_at_idx" ON "notifications"("user_id", "read_at", "created_at" DESC);

-- CreateIndex
CREATE INDEX "email_logs_status_created_at_idx" ON "email_logs"("status", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "push_tokens_token_key" ON "push_tokens"("token");

-- CreateIndex
CREATE INDEX "audit_logs_target_type_target_id_created_at_idx" ON "audit_logs"("target_type", "target_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "audit_logs_actor_id_created_at_idx" ON "audit_logs"("actor_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "audit_logs_action_created_at_idx" ON "audit_logs"("action", "created_at" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "ai_providers_key_key" ON "ai_providers"("key");

-- CreateIndex
CREATE UNIQUE INDEX "ai_models_provider_id_model_key_key" ON "ai_models"("provider_id", "model_key");

-- CreateIndex
CREATE UNIQUE INDEX "ai_prompts_key_version_key" ON "ai_prompts"("key", "version");

-- CreateIndex
CREATE INDEX "ai_tool_policies_prompt_id_idx" ON "ai_tool_policies"("prompt_id");

-- CreateIndex
CREATE INDEX "ai_runs_user_id_created_at_idx" ON "ai_runs"("user_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "ai_runs_status_created_at_idx" ON "ai_runs"("status", "created_at" DESC);

-- CreateIndex
CREATE INDEX "ai_call_logs_feature_created_at_idx" ON "ai_call_logs"("feature", "created_at" DESC);

-- CreateIndex
CREATE INDEX "ai_call_logs_created_at_idx" ON "ai_call_logs"("created_at" DESC);

-- CreateIndex
CREATE INDEX "featured_items_section_key_sort_order_idx" ON "featured_items"("section_key", "sort_order");

-- CreateIndex
CREATE UNIQUE INDEX "featured_items_section_key_entity_type_entity_id_key" ON "featured_items"("section_key", "entity_type", "entity_id");

-- CreateIndex
CREATE INDEX "user_interactions_user_id_created_at_idx" ON "user_interactions"("user_id", "created_at");

-- CreateIndex
CREATE INDEX "user_interactions_entity_type_entity_id_idx" ON "user_interactions"("entity_type", "entity_id");

-- CreateIndex
CREATE INDEX "user_interactions_event_idx" ON "user_interactions"("event");

-- CreateIndex
CREATE UNIQUE INDEX "user_interactions_user_id_client_event_id_key" ON "user_interactions"("user_id", "client_event_id");

-- CreateIndex
CREATE UNIQUE INDEX "payouts_code_key" ON "payouts"("code");

-- CreateIndex
CREATE INDEX "payouts_partner_id_requested_at_idx" ON "payouts"("partner_id", "requested_at");

-- CreateIndex
CREATE INDEX "payouts_status_requested_at_idx" ON "payouts"("status", "requested_at");

-- CreateIndex
CREATE UNIQUE INDEX "payout_items_booking_id_key" ON "payout_items"("booking_id");

-- CreateIndex
CREATE INDEX "payout_items_payout_id_idx" ON "payout_items"("payout_id");

-- AddForeignKey
ALTER TABLE "user_roles" ADD CONSTRAINT "user_roles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_roles" ADD CONSTRAINT "user_roles_granted_by_fkey" FOREIGN KEY ("granted_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "role_permissions" ADD CONSTRAINT "role_permissions_permission_id_fkey" FOREIGN KEY ("permission_id") REFERENCES "permissions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_preferences" ADD CONSTRAINT "user_preferences_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "restaurants" ADD CONSTRAINT "restaurants_partner_id_fkey" FOREIGN KEY ("partner_id") REFERENCES "partner_profiles"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "table_reservations" ADD CONSTRAINT "table_reservations_restaurant_id_fkey" FOREIGN KEY ("restaurant_id") REFERENCES "restaurants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "table_reservations" ADD CONSTRAINT "table_reservations_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "media_assets" ADD CONSTRAINT "media_assets_uploaded_by_fkey" FOREIGN KEY ("uploaded_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "media_assets" ADD CONSTRAINT "media_assets_moderated_by_fkey" FOREIGN KEY ("moderated_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "news_articles" ADD CONSTRAINT "news_articles_author_id_fkey" FOREIGN KEY ("author_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "news_likes" ADD CONSTRAINT "news_likes_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "news_likes" ADD CONSTRAINT "news_likes_article_id_fkey" FOREIGN KEY ("article_id") REFERENCES "news_articles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "accommodations" ADD CONSTRAINT "accommodations_place_id_fkey" FOREIGN KEY ("place_id") REFERENCES "places"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "accommodations" ADD CONSTRAINT "accommodations_partner_id_fkey" FOREIGN KEY ("partner_id") REFERENCES "partner_profiles"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "room_types" ADD CONSTRAINT "room_types_accommodation_id_fkey" FOREIGN KEY ("accommodation_id") REFERENCES "accommodations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "room_rates" ADD CONSTRAINT "room_rates_room_type_id_fkey" FOREIGN KEY ("room_type_id") REFERENCES "room_types"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "room_inventory" ADD CONSTRAINT "room_inventory_room_type_id_fkey" FOREIGN KEY ("room_type_id") REFERENCES "room_types"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "inventory_holds" ADD CONSTRAINT "inventory_holds_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "bookings"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "inventory_holds" ADD CONSTRAINT "inventory_holds_room_type_id_fkey" FOREIGN KEY ("room_type_id") REFERENCES "room_types"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "accommodation_policies" ADD CONSTRAINT "accommodation_policies_accommodation_id_fkey" FOREIGN KEY ("accommodation_id") REFERENCES "accommodations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "promotions" ADD CONSTRAINT "promotions_scope_accommodation_id_fkey" FOREIGN KEY ("scope_accommodation_id") REFERENCES "accommodations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "promotions" ADD CONSTRAINT "promotions_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "partner_profiles" ADD CONSTRAINT "partner_profiles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "listing_review_events" ADD CONSTRAINT "listing_review_events_accommodation_id_fkey" FOREIGN KEY ("accommodation_id") REFERENCES "accommodations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "accommodation_claims" ADD CONSTRAINT "accommodation_claims_partner_id_fkey" FOREIGN KEY ("partner_id") REFERENCES "partner_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "accommodation_claims" ADD CONSTRAINT "accommodation_claims_place_id_fkey" FOREIGN KEY ("place_id") REFERENCES "places"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "accommodation_claims" ADD CONSTRAINT "accommodation_claims_accommodation_id_fkey" FOREIGN KEY ("accommodation_id") REFERENCES "accommodations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "accommodation_claims" ADD CONSTRAINT "accommodation_claims_decided_by_fkey" FOREIGN KEY ("decided_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "accommodation_claims" ADD CONSTRAINT "accommodation_claims_conflict_with_claim_id_fkey" FOREIGN KEY ("conflict_with_claim_id") REFERENCES "accommodation_claims"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "claim_evidence" ADD CONSTRAINT "claim_evidence_claim_id_fkey" FOREIGN KEY ("claim_id") REFERENCES "accommodation_claims"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "claim_evidence" ADD CONSTRAINT "claim_evidence_media_asset_id_fkey" FOREIGN KEY ("media_asset_id") REFERENCES "media_assets"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "claim_review_events" ADD CONSTRAINT "claim_review_events_claim_id_fkey" FOREIGN KEY ("claim_id") REFERENCES "accommodation_claims"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "claim_review_events" ADD CONSTRAINT "claim_review_events_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "listing_readiness_checks" ADD CONSTRAINT "listing_readiness_checks_accommodation_id_fkey" FOREIGN KEY ("accommodation_id") REFERENCES "accommodations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "listing_readiness_checks" ADD CONSTRAINT "listing_readiness_checks_checked_by_fkey" FOREIGN KEY ("checked_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_accommodation_id_fkey" FOREIGN KEY ("accommodation_id") REFERENCES "accommodations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "booking_items" ADD CONSTRAINT "booking_items_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "bookings"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "booking_items" ADD CONSTRAINT "booking_items_room_type_id_fkey" FOREIGN KEY ("room_type_id") REFERENCES "room_types"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "booking_status_events" ADD CONSTRAINT "booking_status_events_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "bookings"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "bookings"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_webhook_events" ADD CONSTRAINT "payment_webhook_events_payment_id_fkey" FOREIGN KEY ("payment_id") REFERENCES "payments"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "refunds" ADD CONSTRAINT "refunds_payment_id_fkey" FOREIGN KEY ("payment_id") REFERENCES "payments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "refunds" ADD CONSTRAINT "refunds_requested_by_fkey" FOREIGN KEY ("requested_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trips" ADD CONSTRAINT "trips_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trips" ADD CONSTRAINT "trips_source_trip_id_fkey" FOREIGN KEY ("source_trip_id") REFERENCES "trips"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trips" ADD CONSTRAINT "trips_trip_group_id_fkey" FOREIGN KEY ("trip_group_id") REFERENCES "trip_groups"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trips" ADD CONSTRAINT "trips_cover_media_id_fkey" FOREIGN KEY ("cover_media_id") REFERENCES "media_assets"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trip_days" ADD CONSTRAINT "trip_days_trip_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "trips"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trip_items" ADD CONSTRAINT "trip_items_trip_day_id_fkey" FOREIGN KEY ("trip_day_id") REFERENCES "trip_days"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trip_items" ADD CONSTRAINT "trip_items_place_id_fkey" FOREIGN KEY ("place_id") REFERENCES "places"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trip_items" ADD CONSTRAINT "trip_items_restaurant_id_fkey" FOREIGN KEY ("restaurant_id") REFERENCES "restaurants"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trip_items" ADD CONSTRAINT "trip_items_accommodation_id_fkey" FOREIGN KEY ("accommodation_id") REFERENCES "accommodations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trip_uses" ADD CONSTRAINT "trip_uses_source_trip_id_fkey" FOREIGN KEY ("source_trip_id") REFERENCES "trips"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trip_uses" ADD CONSTRAINT "trip_uses_derived_trip_id_fkey" FOREIGN KEY ("derived_trip_id") REFERENCES "trips"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trip_uses" ADD CONSTRAINT "trip_uses_used_by_fkey" FOREIGN KEY ("used_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trip_likes" ADD CONSTRAINT "trip_likes_trip_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "trips"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trip_likes" ADD CONSTRAINT "trip_likes_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comments" ADD CONSTRAINT "comments_trip_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "trips"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comments" ADD CONSTRAINT "comments_review_id_fkey" FOREIGN KEY ("review_id") REFERENCES "reviews"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comments" ADD CONSTRAINT "comments_parent_comment_id_fkey" FOREIGN KEY ("parent_comment_id") REFERENCES "comments"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comments" ADD CONSTRAINT "comments_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "favorites" ADD CONSTRAINT "favorites_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "follows" ADD CONSTRAINT "follows_follower_id_fkey" FOREIGN KEY ("follower_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "follows" ADD CONSTRAINT "follows_followee_id_fkey" FOREIGN KEY ("followee_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "site_feedback" ADD CONSTRAINT "site_feedback_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trip_ratings" ADD CONSTRAINT "trip_ratings_trip_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "trips"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trip_ratings" ADD CONSTRAINT "trip_ratings_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_accommodation_id_fkey" FOREIGN KEY ("accommodation_id") REFERENCES "accommodations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_place_id_fkey" FOREIGN KEY ("place_id") REFERENCES "places"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_restaurant_id_fkey" FOREIGN KEY ("restaurant_id") REFERENCES "restaurants"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "bookings"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_moderated_by_fkey" FOREIGN KEY ("moderated_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "moderation_reports" ADD CONSTRAINT "moderation_reports_reporter_id_fkey" FOREIGN KEY ("reporter_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "moderation_reports" ADD CONSTRAINT "moderation_reports_handled_by_fkey" FOREIGN KEY ("handled_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trip_fingerprint_jobs" ADD CONSTRAINT "trip_fingerprint_jobs_trip_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "trips"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "email_logs" ADD CONSTRAINT "email_logs_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "push_tokens" ADD CONSTRAINT "push_tokens_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "system_settings" ADD CONSTRAINT "system_settings_updated_by_fkey" FOREIGN KEY ("updated_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_models" ADD CONSTRAINT "ai_models_provider_id_fkey" FOREIGN KEY ("provider_id") REFERENCES "ai_providers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_prompts" ADD CONSTRAINT "ai_prompts_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_prompts" ADD CONSTRAINT "ai_prompts_approved_by_fkey" FOREIGN KEY ("approved_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_tool_policies" ADD CONSTRAINT "ai_tool_policies_prompt_id_fkey" FOREIGN KEY ("prompt_id") REFERENCES "ai_prompts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_runs" ADD CONSTRAINT "ai_runs_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_runs" ADD CONSTRAINT "ai_runs_trip_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "trips"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_runs" ADD CONSTRAINT "ai_runs_provider_id_fkey" FOREIGN KEY ("provider_id") REFERENCES "ai_providers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_runs" ADD CONSTRAINT "ai_runs_model_id_fkey" FOREIGN KEY ("model_id") REFERENCES "ai_models"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_runs" ADD CONSTRAINT "ai_runs_prompt_id_fkey" FOREIGN KEY ("prompt_id") REFERENCES "ai_prompts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_usage_daily" ADD CONSTRAINT "ai_usage_daily_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_usage_daily" ADD CONSTRAINT "ai_usage_daily_provider_id_fkey" FOREIGN KEY ("provider_id") REFERENCES "ai_providers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_interactions" ADD CONSTRAINT "user_interactions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "partner_payout_accounts" ADD CONSTRAINT "partner_payout_accounts_partner_id_fkey" FOREIGN KEY ("partner_id") REFERENCES "partner_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payouts" ADD CONSTRAINT "payouts_partner_id_fkey" FOREIGN KEY ("partner_id") REFERENCES "partner_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payout_items" ADD CONSTRAINT "payout_items_payout_id_fkey" FOREIGN KEY ("payout_id") REFERENCES "payouts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payout_items" ADD CONSTRAINT "payout_items_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "bookings"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Trigger tính điểm đánh giá trung bình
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


-- Quyền mặc định của các vai trò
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

INSERT INTO "permissions" ("id", "key", "scope") VALUES
  (gen_random_uuid(), 'news.create.own', 'OWN'),
  (gen_random_uuid(), 'news.like.own', 'OWN'),
  (gen_random_uuid(), 'news.create.own_property', 'PROPERTY'),
  (gen_random_uuid(), 'news.manage.global', 'GLOBAL')
ON CONFLICT ("key") DO NOTHING;

INSERT INTO "role_permissions" ("id", "role", "permission_id")
SELECT gen_random_uuid(), r.role::"UserRoleEnum", p.id
FROM "permissions" p
JOIN (VALUES
  ('USER', 'news.create.own'), ('PARTNER', 'news.create.own'), ('ADMIN', 'news.create.own'), ('OWNER', 'news.create.own'),
  ('USER', 'news.like.own'), ('PARTNER', 'news.like.own'), ('ADMIN', 'news.like.own'), ('OWNER', 'news.like.own'),
  ('PARTNER', 'news.create.own_property'), ('OWNER', 'news.create.own_property'),
  ('ADMIN', 'news.manage.global'), ('OWNER', 'news.manage.global')
) AS r(role, key) ON r.key = p.key
ON CONFLICT ("role", "permission_id") DO NOTHING;

INSERT INTO "permissions" ("id", "key", "scope") VALUES
  (gen_random_uuid(), 'content.curate.global', 'GLOBAL')
ON CONFLICT ("key") DO NOTHING;

INSERT INTO "role_permissions" ("id", "role", "permission_id")
SELECT gen_random_uuid(), r.role::"UserRoleEnum", p.id
FROM "permissions" p
JOIN (VALUES ('ADMIN', 'content.curate.global'), ('OWNER', 'content.curate.global')) AS r(role, key) ON r.key = p.key
ON CONFLICT ("role", "permission_id") DO NOTHING;

