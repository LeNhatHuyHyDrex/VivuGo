# VivuGo — ERD & Data Model

> Trạng thái: **ACCEPTED — chốt ở Phiên 05 (2026-09-17), implement ở Phiên 11**
> Mục tiêu: đủ chi tiết để viết `backend/prisma/schema.prisma` mà không phải tự quyết định thêm.
> Nguồn: `PROJECT_CONTEXT_VivuGo.md` §5, §7–§18, §38–§41; quyết định kiến trúc ở `ADR-001`.

---

## 1. Quy ước chung (áp dụng cho MỌI bảng)

| Hạng mục | Quyết định | Lý do |
|---|---|---|
| Khóa chính | `id UUID` **v7** (time-ordered) | sortable, tránh lộ số lượng bản ghi, an toàn khi merge dữ liệu |
| Timestamp | `timestamptz` (không dùng `timestamp`) | tránh bug timezone; app dùng `Asia/Ho_Chi_Minh` để hiển thị |
| Audit | mọi bảng có `created_at`, `updated_at`; bảng nghiệp vụ quan trọng thêm `created_by`, `updated_by` | truy vết |
| Soft delete | chỉ dùng `deleted_at timestamptz NULL` ở bảng **catalog, media, trip, review, accommodation**. KHÔNG soft-delete booking/payment/audit | booking/payment phải là append-only về mặt lịch sử |
| Tiền | `amount_minor BIGINT` + `currency CHAR(3)` | VND là zero-decimal → `amount_minor` chính là số đồng. Không dùng float |
| Tỉ giá | không tự quy đổi ở MVP; lưu `currency` và chặn trộn currency trong 1 booking | tránh sai số |
| Tọa độ | `geography(Point, 4326)` + cột `lat`/`lng` `numeric(9,6)` để đọc nhanh | PostGIS cho truy vấn khoảng cách, lat/lng cho hiển thị |
| Enum | dùng PostgreSQL enum qua Prisma | ràng buộc ở tầng DB |
| JSON | `jsonb` cho payload linh hoạt (AI trace, provider raw, evidence metadata) | có index GIN khi cần |
| Slug | `slug citext UNIQUE` cho entity public | URL thân thiện, tìm kiếm không phân biệt hoa thường |
| Xóa cứng | chỉ cho dữ liệu tạm (cache, session, hold hết hạn) | |

### 1.1. Extension cần bật

```sql
CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS citext;
CREATE EXTENSION IF NOT EXISTS pg_trgm;   -- tìm kiếm tên gần đúng
```

> Trên Supabase: `postgis` bật qua Dashboard → Database → Extensions. `pg_trgm` cũng vậy.

---

## 2. Enums

```prisma
enum UserRole            { USER PARTNER ADMIN }
enum UserStatus          { ACTIVE SUSPENDED DELETED }

enum EntitySource        { VIVUGO GOOGLE_PLACES MANUAL IMPORT }
enum FreshnessState      { FRESH STALE EXPIRED UNKNOWN }
enum CatalogStatus       { ACTIVE INACTIVE ARCHIVED }

enum AccommodationType   { HOTEL HOMESTAY VILLA RESORT HOSTEL APARTMENT GUESTHOUSE }
enum VerificationStatus  { UNVERIFIED PENDING VERIFIED REJECTED }
enum AccommodationStatus { DRAFT PENDING_REVIEW ACTIVE SUSPENDED REJECTED ARCHIVED }
enum Bookability         { DISCOVERY_ONLY EXTERNAL_BOOKING VIVUGO_BOOKABLE }

enum ClaimStatus         { DRAFT SUBMITTED UNDER_REVIEW NEED_MORE_INFO APPROVED REJECTED WITHDRAWN CONFLICT }

enum InventoryStatus     { OPEN CLOSED STOP_SELL }
enum PolicyType          { CANCELLATION CHECK_IN_CHECK_OUT CHILDREN PETS PAYMENT HOUSE_RULES OTHER }

enum BookingStatus       { PENDING_PAYMENT PAID CONFIRMED COMPLETED EXPIRED PAYMENT_FAILED CANCEL_REQUESTED CANCELLED }
enum BookingItemType     { ROOM NIGHT FEE TAX DISCOUNT }
enum PaymentStatus       { PENDING PROCESSING SUCCESS FAILED EXPIRED REFUNDED PARTIALLY_REFUNDED }
enum PaymentProviderKind { PAYOS VIETQR MOCK }

enum TripStatus          { DRAFT PLANNED UPCOMING IN_PROGRESS COMPLETED ARCHIVED }
enum TripVisibility      { PRIVATE UNLISTED PUBLIC }
enum TripModerationState { NONE PENDING APPROVED REJECTED HIDDEN }
enum TripItemKind        { PLACE RESTAURANT ACCOMMODATION ACTIVITY TRANSPORT NOTE }
enum TripItemSource      { AI_MANUAL AI_GENERATED USER_EDITED REFERENCE_ONLY }

enum ReviewStatus        { PENDING PUBLISHED HIDDEN REMOVED }
enum ReportStatus        { OPEN REVIEWING RESOLVED DISMISSED }
enum ReportTargetType    { TRIP COMMENT REVIEW USER ACCOMMODATION MEDIA }

enum NotificationChannel { IN_APP EMAIL PUSH }
enum NotificationStatus  { QUEUED SENT FAILED READ }
enum EmailStatus         { QUEUED SENT DELIVERED BOUNCED COMPLAINED FAILED }

enum AiRunStatus         { QUEUED RUNNING SUCCEEDED VALIDATION_FAILED FAILED TIMEOUT }
enum AiPromptStatus      { DRAFT ACTIVE ARCHIVED }
```

---

## 3. Identity & authorization

### `users`
| Cột | Kiểu | Ghi chú |
|---|---|---|
| `id` | uuid PK | |
| `firebase_uid` | text UNIQUE NOT NULL | khóa liên kết với Firebase |
| `email` | citext UNIQUE | có thể NULL nếu đăng nhập bằng phone |
| `phone` | text UNIQUE NULL | |
| `display_name` | text | |
| `avatar_url` | text | Cloudinary URL |
| `status` | UserStatus NOT NULL DEFAULT ACTIVE | |
| `primary_role` | UserRole NOT NULL DEFAULT USER | role hiển thị; quyền thật lấy từ `user_roles` |
| `locale` | text NOT NULL DEFAULT 'vi-VN' | |
| `timezone` | text NOT NULL DEFAULT 'Asia/Ho_Chi_Minh' | |
| `last_login_at` | timestamptz | |
| `created_at`/`updated_at`/`deleted_at` | timestamptz | |

Index: `firebase_uid` (unique), `email` (unique), `status`.

### `user_roles`
Bảng nối để một user có thể vừa USER vừa PARTNER.
| Cột | Kiểu |
|---|---|
| `id` uuid PK | |
| `user_id` uuid FK → users (CASCADE) | |
| `role` UserRole | |
| `granted_by` uuid FK → users NULL | |
| `granted_at` timestamptz | |

Constraint: `UNIQUE (user_id, role)`.

### `permissions`, `role_permissions`
`permissions`: `key` (text unique, ví dụ `booking.read.own`), `description`, `scope` (`OWN`/`PROPERTY`/`GLOBAL`).
`role_permissions`: nối `role` × `permission_id`. Xem `docs/api/RBAC_MATRIX.md`.

### `user_preferences`
| Cột | Kiểu |
|---|---|
| `user_id` uuid PK FK → users | |
| `travel_styles` text[] | sở thích du lịch |
| `budget_level` text | `LOW`/`MEDIUM`/`HIGH` |
| `dietary` text[] | |
| `preferred_transport` text[] | |
| `notify_email` bool DEFAULT true | |
| `notify_push` bool DEFAULT true | |
| `updated_at` timestamptz | |

### `user_sessions` *(chỉ nếu cần quản lý thiết bị)*
`id`, `user_id`, `device_id`, `platform`, `last_seen_at`, `revoked_at`.
MVP có thể bỏ; Firebase đã quản lý session. Giữ lại nếu cần màn hình "thiết bị đang đăng nhập" (`CM-13`).

---

## 4. Catalog & source/freshness

### `places`
| Cột | Kiểu | Ghi chú |
|---|---|---|
| `id` | uuid PK | |
| `source` | EntitySource NOT NULL | `GOOGLE_PLACES` cho discovery-only |
| `external_id` | text NULL | Google Place ID |
| `slug` | citext UNIQUE | |
| `name` | text NOT NULL | |
| `name_normalized` | text | lowercase, bỏ dấu — phục vụ tìm kiếm |
| `category` | text | `BEACH`/`TEMPLE`/`MUSEUM`/... |
| `description` | text | |
| `address_line` | text | |
| `ward`/`district`/`city`/`country_code` | text | `country_code` mặc định `VN` |
| `lat` / `lng` | numeric(9,6) | |
| `location` | geography(Point,4326) | |
| `opening_hours` | jsonb | |
| `price_level` | smallint NULL | |
| `rating_avg` | numeric(2,1) NULL | **từ nguồn**, không phải điểm VivuGo |
| `rating_count` | int NULL | |
| `source_fetched_at` | timestamptz | |
| `freshness` | FreshnessState DEFAULT UNKNOWN | |
| `status` | CatalogStatus DEFAULT ACTIVE | |
| `created_at`/`updated_at`/`deleted_at` | timestamptz | |

Index: `(source, external_id)` UNIQUE (partial, WHERE external_id IS NOT NULL), GIST `location`, GIN `name_normalized` (pg_trgm), `(city, category)`.

> **Ràng buộc nghiệp vụ:** `rating_avg`/`rating_count` ở đây là dữ liệu **nguồn ngoài**. Không được
> trộn với rating do VivuGo thu thập (`reviews`). UI phải hiển thị rõ nguồn.

### `restaurants`
Tương tự `places` + `cuisine_types text[]`, `price_range text`, `reservation_url text`.
Bảng riêng để có trường chuyên biệt; dùng chung enum `EntitySource`, `FreshnessState`.

### `destinations`
`id`, `slug`, `name`, `region`, `description`, `hero_image_url`, `lat`, `lng`, `location`, `best_seasons text[]`, `status`.
Là entity do VivuGo biên tập (curation), không phải dữ liệu Google.

### `data_sources` *(provenance log)*
| Cột | Kiểu |
|---|---|
| `id` uuid PK | |
| `entity_type` text | `PLACE`/`RESTAURANT`/`ACCOMMODATION`/`WEATHER` |
| `entity_id` uuid | |
| `source` EntitySource | |
| `external_id` text | |
| `fetched_at` timestamptz | |
| `expires_at` timestamptz | |
| `payload_hash` text | phát hiện thay đổi |
| `raw` jsonb | |

Index: `(entity_type, entity_id, fetched_at DESC)`.

### `media_assets`
| Cột | Kiểu | Ghi chú |
|---|---|---|
| `id` uuid PK | | |
| `owner_type` text | `ACCOMMODATION`/`ROOM`/`USER`/`TRIP`/`REVIEW`/`EVIDENCE`/`PLACE` |
| `owner_id` uuid | |
| `cloudinary_public_id` text NOT NULL | |
| `secure_url` text NOT NULL | |
| `resource_type` text | `image`/`video` |
| `format` text | |
| `width`/`height` int | dùng để chặn CLS |
| `bytes` bigint | |
| `sort_order` int DEFAULT 0 | |
| `moderation_state` TripModerationState DEFAULT NONE | |
| `uploaded_by` uuid FK → users | |
| `created_at`/`deleted_at` | |

Index: `(owner_type, owner_id, sort_order)`.

### `weather_cache`
| Cột | Kiểu |
|---|---|
| `id` uuid PK | |
| `lat_rounded` / `lng_rounded` numeric(6,3) | làm tròn ~1km để tăng cache hit |
| `forecast_date` date | |
| `provider` text | |
| `payload` jsonb | |
| `fetched_at` timestamptz | |
| `expires_at` timestamptz | |

Constraint: `UNIQUE (lat_rounded, lng_rounded, forecast_date, provider)`.

---

## 5. Accommodation, room, inventory

### `accommodations`
| Cột | Kiểu | Ghi chú |
|---|---|---|
| `id` uuid PK | | |
| `slug` citext UNIQUE | | |
| `name` | text NOT NULL | |
| `name_normalized` | text | |
| `type` | AccommodationType NOT NULL | |
| `description` | text | |
| `address_line`, `ward`, `district`, `city`, `country_code` | text | |
| `lat` / `lng` / `location` | | |
| `place_id` | uuid FK → places NULL | liên kết tới Place gốc nếu có |
| `google_place_id` | text NULL | giữ để đối chiếu |
| `source` | EntitySource NOT NULL DEFAULT VIVUGO | |
| `partner_id` | uuid FK → partner_profiles NULL | NULL = non-partner (discovery-only) |
| `verification_status` | VerificationStatus DEFAULT UNVERIFIED | |
| `status` | AccommodationStatus DEFAULT DRAFT | |
| `bookability` | Bookability NOT NULL DEFAULT DISCOVERY_ONLY | **trường quyết định CTA** |
| `readiness_passed_at` | timestamptz NULL | do backend tính |
| `rating_avg` | numeric(2,1) NULL | rating VivuGo |
| `review_count` | int DEFAULT 0 | |
| `amenities` | text[] | |
| `check_in_time` / `check_out_time` | time | |
| `freshness` | FreshnessState | |
| `created_at`/`updated_at`/`deleted_at` | | |

Index: GIST `location`, `(city, type, status)`, `(partner_id)`, `(bookability, status)`, GIN `name_normalized`.

**Quy tắc bắt buộc (enforce ở service layer, kiểm tra bằng test):**
`bookability = VIVUGO_BOOKABLE` **chỉ khi** `partner_id IS NOT NULL` **và** `verification_status = VERIFIED`
**và** `status = ACTIVE` **và** `readiness_passed_at IS NOT NULL`.
Nếu không đủ điều kiện → hạ về `DISCOVERY_ONLY` hoặc `EXTERNAL_BOOKING`.

### `room_types`
| Cột | Kiểu |
|---|---|
| `id` uuid PK | |
| `accommodation_id` uuid FK → accommodations (CASCADE) | |
| `name` text NOT NULL | |
| `description` text | |
| `max_occupancy` smallint NOT NULL | |
| `max_adults` / `max_children` smallint | |
| `bed_config` jsonb | |
| `base_price_minor` bigint NOT NULL | giá tham chiếu |
| `currency` char(3) NOT NULL DEFAULT 'VND' | |
| `size_sqm` numeric(6,2) NULL | |
| `amenities` text[] | |
| `total_units` int NOT NULL | số phòng vật lý |
| `status` CatalogStatus DEFAULT ACTIVE | |
| `created_at`/`updated_at`/`deleted_at` | |

Constraint: `CHECK (max_occupancy > 0)`, `CHECK (total_units >= 0)`.

### `room_rates` *(giá theo ngày)*
| Cột | Kiểu |
|---|---|
| `id` uuid PK | |
| `room_type_id` uuid FK | |
| `stay_date` date NOT NULL | |
| `price_minor` bigint NOT NULL | |
| `currency` char(3) NOT NULL | |
| `min_stay_nights` smallint DEFAULT 1 | |
| `closed_to_arrival` bool DEFAULT false | |
| `closed_to_departure` bool DEFAULT false | |
| `created_at`/`updated_at` | |

Constraint: `UNIQUE (room_type_id, stay_date)`.

### `room_inventory`
| Cột | Kiểu | Ghi chú |
|---|---|---|
| `id` uuid PK | | |
| `room_type_id` uuid FK | | |
| `stay_date` date NOT NULL | | |
| `total_units` int NOT NULL | | |
| `booked_units` int NOT NULL DEFAULT 0 | | |
| `held_units` int NOT NULL DEFAULT 0 | | |
| `status` InventoryStatus DEFAULT OPEN | | |
| `version` int NOT NULL DEFAULT 0 | **optimistic locking** | |
| `updated_at` timestamptz | | |

Constraint: `UNIQUE (room_type_id, stay_date)`,
`CHECK (booked_units + held_units <= total_units)`,
`CHECK (booked_units >= 0 AND held_units >= 0)`.

> **Đây là bảng chống overbooking.** Ràng buộc `CHECK` ở tầng DB là lớp bảo vệ cuối cùng. Mọi thay
> đổi phải nằm trong transaction có `SELECT ... FOR UPDATE` hoặc update có điều kiện `WHERE version = ?`.

### `inventory_holds`
| Cột | Kiểu | Ghi chú |
|---|---|---|
| `id` uuid PK | | |
| `booking_id` uuid FK → bookings NULL | NULL khi hold chưa gắn booking |
| `room_type_id` uuid FK | | |
| `stay_date` date | | |
| `units` int NOT NULL | | |
| `expires_at` timestamptz NOT NULL | | |
| `released_at` timestamptz NULL | | |
| `created_at` | | |

Index: `(expires_at) WHERE released_at IS NULL` — cho job dọn hold hết hạn.

### `accommodation_policies`
`id`, `accommodation_id` FK, `type` PolicyType, `title`, `description`, `is_refundable bool`, `free_cancel_until_hours int NULL`, `created_at`/`updated_at`.

### `accommodation_amenities`
Dùng `text[]` trên `accommodations` ở MVP. Nếu cần chuẩn hóa sau → tách bảng `amenities` + nối.

### `promotions` *(bổ sung Phiên 05 — phục vụ PA-17 scoped apply-only)*

| Cột | Kiểu | Ghi chú |
|---|---|---|
| `id` uuid PK | | |
| `code` citext UNIQUE | | mã người dùng nhập |
| `title` text NOT NULL | | "Ưu đãi giờ vàng — giảm 15%" |
| `discount_type` enum `PERCENT` / `FIXED_AMOUNT` | | |
| `discount_value` integer NOT NULL | | % hoặc amount_minor |
| `max_discount_minor` bigint NULL | | trần giảm cho PERCENT |
| `min_spend_minor` bigint NULL | | đơn tối thiểu |
| `scope_accommodation_id` uuid FK NULL | | NULL = áp mọi accommodation |
| `valid_from` / `valid_until` timestamptz | | |
| `status` enum `ACTIVE` / `EXPIRED` / `DISABLED` | | |
| `usage_limit` integer NULL | | |
| `used_count` integer DEFAULT 0 | | tăng trong TX booking |
| `created_by` uuid FK → users | | chỉ ADMIN tạo (RBAC: chỉ admin có `promotion.create`) |

> Scope: **không** có engine (không stacking, không per-room-type rule, không auto-apply).
> Partner chỉ xem/áp dụng promotion hợp lệ; tạo/sửa là quyền admin. Checksum mã ở tầng API.

---

## 6. Partner & claim

### `partner_profiles`
| Cột | Kiểu |
|---|---|
| `id` uuid PK | |
| `user_id` uuid FK → users UNIQUE | một user ↔ một partner profile |
| `business_name` text NOT NULL | |
| `legal_name` text NULL | |
| `tax_code` text NULL | |
| `contact_email` text | |
| `contact_phone` text | |
| `status` text | `PENDING`/`ACTIVE`/`SUSPENDED` |
| `verified_at` timestamptz NULL | |
| `created_at`/`updated_at` | |

### `accommodation_claims`
| Cột | Kiểu | Ghi chú |
|---|---|---|
| `id` uuid PK | | |
| `partner_id` uuid FK → partner_profiles | |
| `place_id` uuid FK → places NOT NULL | **bắt buộc** — claim phải từ Place có thật |
| `google_place_id` text | snapshot tại thời điểm claim |
| `accommodation_id` uuid FK NULL | gắn khi được duyệt |
| `status` ClaimStatus NOT NULL DEFAULT DRAFT | |
| `submitted_at` / `decided_at` | timestamptz |
| `decided_by` uuid FK → users NULL | admin |
| `decision_reason` text NULL | |
| `conflict_with_claim_id` uuid FK → accommodation_claims NULL | |
| `created_at`/`updated_at` | |

Constraint chống claim trùng: **partial unique index**
`UNIQUE (place_id) WHERE status IN ('SUBMITTED','UNDER_REVIEW','APPROVED')`.

> **Ràng buộc nghiệp vụ:** không có đường nào tạo claim bằng tên tự do. `place_id` là NOT NULL.

### `claim_evidence`
| Cột | Kiểu | Ghi chú |
|---|---|---|
| `id` uuid PK | | |
| `claim_id` uuid FK → accommodation_claims (CASCADE) | |
| `media_asset_id` uuid FK → media_assets | |
| `evidence_type` text | `BUSINESS_LICENSE`/`OWNERSHIP_PROOF`/`UTILITY_BILL`/`SIGNBOARD_PHOTO`/`OTHER` |
| `note` text | |
| `gps_lat`/`gps_lng` numeric(9,6) NULL | nếu ảnh có EXIF |
| `captured_at` timestamptz NULL | |
| `created_at` | |

> Evidence là **private**: không được trả URL công khai. Dùng signed URL có TTL, chỉ admin + owner claim.

### `claim_review_events`
`id`, `claim_id` FK, `actor_id` FK → users, `action` text (`SUBMIT`/`REQUEST_INFO`/`APPROVE`/`REJECT`/`WITHDRAW`/`CONFLICT_FLAG`), `from_status`, `to_status`, `note`, `created_at`.
Đây là **append-only** — không update/delete.

### `listing_readiness_checks`
`id`, `accommodation_id` FK, `checked_at`, `passed bool`, `failed_rules jsonb` (`[{rule, message}]`), `checked_by` uuid NULL.
Lưu lịch sử để admin xem vì sao listing chưa active.

---

## 7. Booking & payment

### `bookings`
| Cột | Kiểu | Ghi chú |
|---|---|---|
| `id` uuid PK | | |
| `booking_code` text UNIQUE NOT NULL | mã hiển thị cho user, ví dụ `VVG-2026-XXXXXX` |
| `user_id` uuid FK → users NOT NULL | |
| `accommodation_id` uuid FK → accommodations NOT NULL | |
| `status` BookingStatus NOT NULL DEFAULT PENDING_PAYMENT | |
| `check_in_date` date NOT NULL | |
| `check_out_date` date NOT NULL | |
| `nights` smallint NOT NULL | **tính ở backend**, không nhận từ client |
| `adults` / `children` smallint NOT NULL DEFAULT 1 / 0 | |
| `rooms_count` smallint NOT NULL DEFAULT 1 | |
| `currency` char(3) NOT NULL DEFAULT 'VND' | |
| `subtotal_minor` bigint NOT NULL | |
| `tax_minor` bigint NOT NULL DEFAULT 0 | |
| `fee_minor` bigint NOT NULL DEFAULT 0 | |
| `discount_minor` bigint NOT NULL DEFAULT 0 | |
| `total_minor` bigint NOT NULL | `CHECK (total_minor = subtotal + tax + fee - discount)` |
| `guest_name` text | |
| `guest_email` citext | |
| `guest_phone` text | |
| `special_request` text | |
| `contact_snapshot` jsonb | snapshot dữ liệu liên hệ tại thời điểm đặt |
| `pricing_snapshot` jsonb | snapshot giá + rate + policy đã dùng |
| `expires_at` timestamptz | hạn thanh toán |
| `confirmed_at` / `completed_at` / `cancelled_at` | timestamptz NULL |
| `cancel_reason` text NULL | |
| `cancellation_policy_snapshot` jsonb | |
| `created_at`/`updated_at` | |

Index: `booking_code` (unique), `(user_id, status, created_at DESC)`, `(accommodation_id, check_in_date)`, `(status, expires_at)` cho job hết hạn.
Constraint: `CHECK (check_out_date > check_in_date)`.

> **Snapshot là bắt buộc.** Giá và policy thay đổi sau này không được làm sai booking cũ.

### `booking_items`
| Cột | Kiểu |
|---|---|
| `id` uuid PK | |
| `booking_id` uuid FK → bookings (CASCADE) | |
| `item_type` BookingItemType | |
| `room_type_id` uuid FK → room_types NULL | NULL cho FEE/TAX/DISCOUNT |
| `room_type_name_snapshot` text | |
| `stay_date` date NULL | |
| `quantity` int NOT NULL DEFAULT 1 | |
| `unit_price_minor` bigint NOT NULL | |
| `amount_minor` bigint NOT NULL | |
| `description` text | |

### `booking_status_events` *(append-only)*
`id`, `booking_id` FK, `from_status` BookingStatus NULL, `to_status` BookingStatus NOT NULL, `actor_type` text (`USER`/`SYSTEM`/`PARTNER`/`ADMIN`/`WEBHOOK`), `actor_id` uuid NULL, `reason` text, `metadata` jsonb, `created_at`.
Đây là **audit timeline** hiển thị ở `BK-12` và `AD-14`.

### `payments`
| Cột | Kiểu | Ghi chú |
|---|---|---|
| `id` uuid PK | | |
| `booking_id` uuid FK → bookings NOT NULL | |
| `provider` PaymentProviderKind NOT NULL | |
| `status` PaymentStatus NOT NULL DEFAULT PENDING | |
| `amount_minor` bigint NOT NULL | |
| `currency` char(3) NOT NULL | |
| `provider_order_code` text | mã phía provider |
| `provider_transaction_id` text NULL | |
| `provider_payload` jsonb | raw response, đã redaction |
| `checkout_url` text NULL | |
| `qr_payload` text NULL | |
| `expires_at` timestamptz | |
| `paid_at` timestamptz NULL | |
| `failure_reason` text NULL | |
| `created_at`/`updated_at` | |

Constraint: `UNIQUE (provider, provider_order_code)`.

### `payment_webhook_events` *(idempotency + reconciliation)*
| Cột | Kiểu | Ghi chú |
|---|---|---|
| `id` uuid PK | | |
| `provider` PaymentProviderKind | |
| `event_id` text | id do provider gửi |
| `signature` text | |
| `signature_valid` bool | |
| `raw_body` jsonb | |
| `received_at` timestamptz | |
| `processed_at` timestamptz NULL | |
| `process_result` text NULL | `APPLIED`/`DUPLICATE`/`IGNORED`/`ERROR` |
| `error` text NULL | |

Constraint: `UNIQUE (provider, event_id)` — **chống xử lý trùng webhook**.

### `idempotency_keys`
`id`, `key` text, `user_id` uuid NULL, `endpoint` text, `request_hash` text, `response_status` int, `response_body` jsonb, `created_at`, `expires_at`.
Constraint: `UNIQUE (key, endpoint)`.

### `refunds`
`id`, `payment_id` FK, `amount_minor`, `currency`, `status` (`PENDING`/`SUCCEEDED`/`FAILED`), `reason`, `provider_refund_id`, `requested_by` uuid, `created_at`/`updated_at`.
MVP: có thể chỉ ghi nhận thủ công; state machine đã sẵn.

---

## 8. Trips, itinerary, community

### `trips`
| Cột | Kiểu | Ghi chú |
|---|---|---|
| `id` uuid PK | | |
| `owner_id` uuid FK → users NOT NULL | |
| `title` text NOT NULL | |
| `destination_summary` text | |
| `start_date` / `end_date` date NULL | |
| `travelers` smallint | |
| `budget_minor` bigint NULL | |
| `currency` char(3) | |
| `status` TripStatus NOT NULL DEFAULT DRAFT | |
| `visibility` TripVisibility NOT NULL DEFAULT PRIVATE | **mặc định PRIVATE** |
| `moderation_state` TripModerationState NOT NULL DEFAULT NONE | |
| `published_at` timestamptz NULL | |
| `source_trip_id` uuid FK → trips NULL | trip gốc nếu là derived |
| `source_trip_version` int NULL | version của trip gốc lúc clone |
| `trip_group_id` uuid FK → trip_groups NULL | |
| `fingerprint` text NULL | |
| `fingerprint_version` int NULL | |
| `is_verified` bool NOT NULL DEFAULT false | **chỉ hệ thống set** |
| `verified_reason` text NULL | |
| `cover_media_id` uuid FK → media_assets NULL | |
| `like_count` / `comment_count` / `use_count` / `rating_avg` / `rating_count` | int/numeric | denormalized counter, cập nhật trong transaction |
| `created_at`/`updated_at`/`deleted_at` | | |

Index: `(owner_id, status)`, `(visibility, moderation_state, published_at DESC)`, `(trip_group_id)`, `(fingerprint, fingerprint_version)`.
Constraint: `CHECK (source_trip_id IS NULL OR source_trip_id <> id)` — không tự trỏ chính mình.

> **Ràng buộc nghiệp vụ:** `is_verified` không có API nào cho user set. Chỉ service nội bộ set khi có
> bằng chứng booking/check-in/completion.

### `trip_days`
`id`, `trip_id` FK (CASCADE), `day_index` smallint NOT NULL, `date` date NULL, `title` text, `note` text.
Constraint: `UNIQUE (trip_id, day_index)`.

### `trip_items`
| Cột | Kiểu | Ghi chú |
|---|---|---|
| `id` uuid PK | | |
| `trip_day_id` uuid FK → trip_days (CASCADE) | | |
| `order_index` smallint NOT NULL | | |
| `kind` TripItemKind NOT NULL | | |
| `source` TripItemSource NOT NULL | `REFERENCE_ONLY` cho item không có entity thật |
| `place_id` / `restaurant_id` / `accommodation_id` | uuid FK NULL | ít nhất một trong ba, hoặc `REFERENCE_ONLY` |
| `title_snapshot` text NOT NULL | luôn có, kể cả khi entity bị xóa |
| `start_time` / `end_time` | time NULL | |
| `duration_minutes` int NULL | |
| `estimated_cost_minor` bigint NULL | |
| `transport_mode` text NULL | |
| `travel_minutes_from_previous` int NULL | |
| `distance_meters_from_previous` int NULL | |
| `note` text | |
| `ai_rationale` text NULL | vì sao AI chọn |
| `created_at`/`updated_at` | |

Constraint: `CHECK (kind = 'NOTE' OR kind = 'TRANSPORT' OR place_id IS NOT NULL OR restaurant_id IS NOT NULL OR accommodation_id IS NOT NULL OR source = 'REFERENCE_ONLY')`.

> **Ràng buộc nghiệp vụ:** item `REFERENCE_ONLY` phải hiển thị rõ "chưa xác minh / chỉ tham khảo",
> không được tính vào ngân sách như dữ liệu thật.

### `trip_groups`
`id`, `fingerprint` text NOT NULL, `fingerprint_version` int NOT NULL, `destination_key` text, `day_count` smallint, `canonical_payload` jsonb, `member_count` int DEFAULT 0, `original_trip_id` uuid FK → trips NULL, `created_at`/`updated_at`.
Constraint: `UNIQUE (fingerprint, fingerprint_version)`.

### `trip_uses` *(lineage của derived trip)*
`id`, `source_trip_id` FK, `derived_trip_id` FK UNIQUE, `used_by` uuid FK → users, `created_at`.
Constraint: `UNIQUE (derived_trip_id)` — một derived trip chỉ có một nguồn.

### `trip_likes`
`trip_id` FK, `user_id` FK, `created_at`. PK tổ hợp `(trip_id, user_id)`.

### `comments`
`id`, `trip_id` FK NULL, `review_id` FK NULL, `parent_comment_id` FK NULL (self), `user_id` FK, `body` text, `status` ReviewStatus, `created_at`/`updated_at`/`deleted_at`.
Constraint: phải thuộc đúng một trong `trip_id`/`review_id`.

### `favorites`
`user_id` FK, `entity_type` text, `entity_id` uuid, `created_at`. PK tổ hợp `(user_id, entity_type, entity_id)`.

### `follows`
`follower_id` FK, `followee_id` FK, `created_at`. PK `(follower_id, followee_id)`. `CHECK (follower_id <> followee_id)`.

### `reviews`
| Cột | Kiểu | Ghi chú |
|---|---|---|
| `id` uuid PK | | |
| `user_id` uuid FK | | |
| `accommodation_id` uuid FK NULL | | |
| `booking_id` uuid FK NULL | **điều kiện eligibility** |
| `rating` smallint NOT NULL | `CHECK (rating BETWEEN 1 AND 5)` |
| `title` / `body` | text | |
| `status` ReviewStatus DEFAULT PENDING | | |
| `is_verified_stay` bool DEFAULT false | set bởi hệ thống từ booking COMPLETED |
| `moderated_by` / `moderated_at` / `moderation_note` | | |
| `created_at`/`updated_at`/`deleted_at` | | |

Constraint: `UNIQUE (user_id, booking_id) WHERE booking_id IS NOT NULL` — mỗi booking review một lần.

### `moderation_reports`
`id`, `reporter_id` FK, `target_type` ReportTargetType, `target_id` uuid, `reason` text, `detail` text, `status` ReportStatus DEFAULT OPEN, `handled_by` FK NULL, `handled_at`, `resolution_note`, `created_at`.

### `trip_fingerprint_jobs`
`id`, `trip_id` FK, `status`, `fingerprint` text NULL, `error` text NULL, `created_at`, `processed_at`. Cho job recompute.

---

## 9. Notification & audit

### `notifications`
| Cột | Kiểu |
|---|---|
| `id` uuid PK | |
| `user_id` uuid FK | |
| `channel` NotificationChannel | |
| `status` NotificationStatus DEFAULT QUEUED | |
| `type` text | `BOOKING_CONFIRMED`/`PAYMENT_PENDING`/`CLAIM_APPROVED`/... |
| `title` / `body` | text |
| `deep_link` text | phải map tới route ở SCREEN_ID_REGISTRY |
| `payload` jsonb | |
| `read_at` timestamptz NULL | |
| `sent_at` / `failed_at` | |
| `retry_count` int DEFAULT 0 | |
| `created_at` | |

Index: `(user_id, read_at, created_at DESC)`.

### `email_logs`
`id`, `user_id` FK NULL, `to_email` citext, `template_key` text, `provider_message_id` text, `status` EmailStatus, `error` text, `payload` jsonb, `created_at`, `updated_at`.

### `push_tokens`
`id`, `user_id` FK, `token` text UNIQUE, `platform` text (`ANDROID`/`IOS`/`WEB`), `device_id` text, `is_active` bool, `last_seen_at`, `created_at`.

### `audit_logs` *(append-only)*
| Cột | Kiểu |
|---|---|
| `id` uuid PK | |
| `actor_id` uuid FK → users NULL | |
| `actor_role` UserRole NULL | |
| `action` text | `claim.approve`/`accommodation.activate`/`booking.cancel`/... |
| `target_type` text | |
| `target_id` uuid | |
| `before` jsonb NULL | |
| `after` jsonb NULL | |
| `ip` inet NULL | |
| `user_agent` text NULL | |
| `request_id` text | |
| `created_at` timestamptz | |

Index: `(target_type, target_id, created_at DESC)`, `(actor_id, created_at DESC)`, `(action, created_at DESC)`.

### `system_settings`
`key` text PK, `value` jsonb, `description`, `updated_by` FK, `updated_at`. Cho các cấu hình admin đổi được mà không deploy.

---

## 10. AI operations

### `ai_providers`
`id`, `key` text UNIQUE (`openai`/`gemini`/...), `display_name`, `base_url`, `secret_ref` text (**tên biến môi trường, KHÔNG lưu key**), `is_enabled` bool, `created_at`/`updated_at`.

> **Bắt buộc:** bảng này lưu **tên biến env**, không lưu API key. UI Admin (`AC-03`) chỉ hiển thị trạng thái "đã cấu hình / chưa", không hiển thị giá trị.

### `ai_models`
`id`, `provider_id` FK, `model_key` text, `display_name`, `max_tokens`, `input_cost_per_1k_minor` bigint, `output_cost_per_1k_minor` bigint, `is_enabled`, `created_at`/`updated_at`.
Constraint: `UNIQUE (provider_id, model_key)`.

### `ai_prompts`
`id`, `key` text, `version` int NOT NULL, `status` AiPromptStatus, `template` text, `variables` jsonb, `output_schema` jsonb, `created_by` FK, `approved_by` FK NULL, `activated_at`, `created_at`.
Constraint: `UNIQUE (key, version)`.

### `ai_tool_policies`
`id`, `prompt_id` FK NULL, `tool_key` text, `is_enabled` bool, `max_calls_per_run` int, `timeout_ms` int, `created_at`/`updated_at`.

### `ai_runs`
| Cột | Kiểu | Ghi chú |
|---|---|---|
| `id` uuid PK | | |
| `user_id` uuid FK | | |
| `trip_id` uuid FK NULL | trip được tạo/cập nhật | |
| `provider_id` / `model_id` | uuid FK | |
| `prompt_id` uuid FK | |
| `status` AiRunStatus | |
| `input` jsonb | đã redaction PII |
| `output_raw` jsonb | |
| `output_validated` jsonb NULL | |
| `validation_errors` jsonb NULL | |
| `grounding_failures` jsonb NULL | entity nào không có evidence |
| `tool_calls` jsonb | `[{tool, args_hash, ms, ok}]` |
| `prompt_tokens` / `completion_tokens` int | |
| `cost_minor` bigint | |
| `latency_ms` int | |
| `error` text NULL | |
| `request_id` text | |
| `created_at` / `finished_at` | |

Index: `(user_id, created_at DESC)`, `(status, created_at DESC)`.

### `ai_usage_daily`
`usage_date` date, `user_id` uuid NULL, `provider_id`, `run_count` int, `prompt_tokens` bigint, `completion_tokens` bigint, `cost_minor` bigint. PK `(usage_date, user_id, provider_id)`.
Dùng để enforce `AI_DAILY_BUDGET_USD`.

---

## 11. Quan hệ then chốt (dạng văn bản)

```text
users 1─n user_roles
users 1─1 user_preferences
users 1─1 partner_profiles            (chỉ với user có role PARTNER)
users 1─n bookings
users 1─n trips
users 1─n reviews
users 1─n notifications

places 1─n accommodation_claims        (claim bắt buộc từ place)
places 1─1 accommodations              (optional link)
partner_profiles 1─n accommodations
partner_profiles 1─n accommodation_claims

accommodations 1─n room_types
room_types 1─n room_rates
room_types 1─n room_inventory
room_types 1─n inventory_holds

accommodations 1─n bookings
bookings 1─n booking_items
bookings 1─n booking_status_events
bookings 1─n payments
bookings 1─1 reviews                   (qua booking_id)
payments 1─n payment_webhook_events
payments 1─n refunds

trips 1─n trip_days 1─n trip_items
trips n─1 trip_groups                  (qua fingerprint)
trips 1─n trip_uses                    (source → derived)
trips 1─n trip_likes / comments / reviews
trips 1─n media_assets

ai_providers 1─n ai_models
ai_prompts 1─n ai_runs
ai_runs n─1 trips
```

---

## 12. Index bắt buộc phải có

| Bảng | Index | Phục vụ |
|---|---|---|
| `places`, `restaurants`, `accommodations` | GIST `location` | tìm gần đây |
| `places`, `accommodations` | GIN `name_normalized` (pg_trgm) | search |
| `room_inventory` | `(room_type_id, stay_date)` UNIQUE | tra availability |
| `inventory_holds` | `(expires_at) WHERE released_at IS NULL` | job dọn hold |
| `bookings` | `(status, expires_at)` | job hết hạn booking |
| `bookings` | `(user_id, status, created_at DESC)` | Booking Hub |
| `payment_webhook_events` | `(provider, event_id)` UNIQUE | idempotency |
| `trips` | `(visibility, moderation_state, published_at DESC)` | community feed |
| `trip_groups` | `(fingerprint, fingerprint_version)` UNIQUE | grouping |
| `audit_logs` | `(target_type, target_id, created_at DESC)` | audit UI |
| `notifications` | `(user_id, read_at, created_at DESC)` | inbox |
| `ai_runs` | `(user_id, created_at DESC)` | observability |

---

## 13. Đã quyết ở Phiên 05 (7 câu hỏi mở trước đây)

| # | Câu hỏi | Quyết định | Lý do |
|---|---|---|---|
| 1 | Local dùng chung DB với staging? | **Dùng chung 1 Supabase project cho local + staging** ở P0; quy tắc: (a) migrate chạy bằng `DIRECT_URL`, (b) seed phải idempotent, (c) CẤM destructive reset trên DB chung — reset chỉ qua script có `--confirm`, (d) integration test trong CI dùng Postgres Docker ephemeral, KHÔNG chạm Supabase | tiết kiệm free tier; tránh seed/test phá dữ liệu chung; production sẽ tách project riêng |
| 2 | Có cần `user_sessions` không? | **Không ở P0.** Firebase quản lý session/token. Bảng giữ trong ERD đánh dấu optional-P1 (màn "thiết bị đăng nhập") | giảm khối lượng P0, Firebase đã có `firebase_auth_sessions` |
| 3 | Cancellation/refund P0? | **P1** (ADR-001 Decision 7). Bảng `refunds` giữ trong schema; admin vẫn manual-cancel có audit ở P0 | refund flow phức tạp, không cần cho demo |
| 4 | Promotion cần bảng riêng? | **Có — bảng `promotions` đơn giản** (đã thêm §5). Partner apply-only; admin tạo. Không engine | PA-17 đã chốt P1 scoped ở Phiên 02; frame home có "Ưu đãi giảm 15%" |
| 5 | Rating nguồn? | **Luôn tính từ `reviews`** — cột denormalized `rating_avg`/`rating_count` trên `accommodations` cập nhật qua trigger sau review write. CẤM nhập tay. Seed demo phải tạo reviews đi kèm | chống dữ liệu demo giả không audit được; trigger đơn giản hơn worker |
| 6 | `system_settings` ngay? | **Có, tối thiểu 3 key P0:** `maintenance_mode` (bool), `community_publish_enabled` (bool), `ai_enabled` (bool). Cache in-memory 60s | đủ cho admin demo + kill-switch AI khẩn; không quá tải |
| 7 | Retention? | Xem §13.1 bên dưới | giới hạn dung lượng Supabase free tier |

### 13.1. Retention & privacy của PII/evidence

| Dữ liệu | Giữ | Xử lý hết hạn |
|---|---|---|
| `claim_evidence` files | 12 tháng sau claim đóng | job xóa file Cloudinary + row; `claim_review_events` giữ lại (không chứa file) |
| `audit_logs` | 1 năm | xóa cứng (append-only, không archive P0) |
| `ai_runs` | 90 ngày (full trace) | xóa; tổng hợp giữ lại trong `ai_usage_daily` vĩnh viễn |
| `payment_webhook_events` | 180 ngày | xóa sau reconcile xong |
| `email_logs` | 180 ngày | xóa |
| `notifications` (đã read) | 90 ngày | xóa |
| PII | `users.phone` chỉ lưu nếu user nhập; evidence không hiện số CMND/full-text trong UI admin (mask); webhook payload chứa PII phải redact khi log | |
| Số điện thoại/email trong `bookings.guest_info` | giữ theo booking, xóa cùng booking theo policy 24 tháng | |

Retention job chạy nightly (Phiên 39), dry-run trước khi bật delete thật.

---

## 14. Ràng buộc nghiệp vụ phải có test (đã chốt ở Phiên 05 — ánh xạ phiên test)

Đánh số `TB-01…TB-12`; các test này **bắt buộc pass** trước khi tick phiên liên quan:

- [ ] `TB-01` Không thể tạo `booking` cho accommodation có `bookability != VIVUGO_BOOKABLE`. *(Phiên 24)*
- [ ] `TB-02` Không thể đặt quá `total_units - booked_units - held_units` (test 2 request đồng thời). *(Phiên 26)*
- [ ] `TB-03` Không thể confirm booking chỉ từ request của client — chỉ từ webhook đã verify. *(Phiên 26)*
- [ ] `TB-04` Webhook trùng `event_id` không được tạo payment/booking thứ hai. *(Phiên 26)*
- [ ] `TB-05` Không thể tạo `accommodation_claims` không có `place_id`. *(Phiên 22)*
- [ ] `TB-06` Hai claim cùng `place_id` đang xử lý → claim thứ hai vào `CONFLICT`. *(Phiên 22)*
- [ ] `TB-07` `bookability` tự hạ khi thiếu điều kiện readiness. *(Phiên 22)*
- [ ] `TB-08` `is_verified` trên `trips` không đổi được qua API user. *(Phiên 30)*
- [ ] `TB-09` Derived trip thay đổi không làm đổi trip gốc (test cả hai chiều). *(Phiên 32)*
- [ ] `TB-10` `trip_items` không thể tham chiếu entity không tồn tại (hoặc phải là `REFERENCE_ONLY`). *(Phiên 30)*
- [ ] `TB-11` `ai_runs.output_validated` NULL khi validation fail; không ghi đè trip đang hợp lệ. *(Phiên 31)*
- [ ] `TB-12` `audit_logs` và `booking_status_events` không có API update/delete. *(Phiên 12 — route không tồn tại là điều kiện cần, test e2e xác nhận 404/405)*

> Đồng bộ với RBAC_MATRIX.md: 20 test authz chạy ở Phiên 12; TB-01…TB-12 là lớp nghiệp vụ.
