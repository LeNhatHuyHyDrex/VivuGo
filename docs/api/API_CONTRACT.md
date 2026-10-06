# VivuGo — API Contract

> Trạng thái: **ACCEPTED — chốt ở Phiên 07 (2026-09-17), implement từ Phiên 10**
> Base URL: `https://api.<domain>` (prod) · `http://localhost:3000` (local) · `/v1` prefix.
> Nguồn dữ liệu: `docs/database/ERD.md` (entity/field), `docs/api/RBAC_MATRIX.md` (quyền),
> `docs/architecture/STATE_MACHINES.md` (transition + mã lỗi liên quan).

---

## 1. Quy ước chung

| Hạng mục | Quyết định |
|---|---|
| Protocol | HTTPS bắt buộc ở staging/prod. HTTP chỉ ở local |
| Versioning | prefix đường dẫn `/v1`. Breaking change → `/v2`, không sửa ngầm |
| Content type | `application/json; charset=utf-8`. Upload dùng `multipart/form-data` hoặc signed direct upload |
| Auth | `Authorization: Bearer <firebase_id_token>` |
| Request ID | server sinh `X-Request-Id` nếu client không gửi; luôn trả lại trong response và log |
| Ngôn ngữ | header `Accept-Language` (`vi-VN` mặc định). Không suy ra từ IP |
| Timezone | mọi timestamp là ISO 8601 UTC (`2026-09-17T08:43:52Z`). Ngày thuần dùng `YYYY-MM-DD` |
| Tiền | trả về object `{ "amount_minor": 1250000, "currency": "VND", "formatted": "1.250.000 ₫" }`. Không trả float |
| ID | UUID dạng chuỗi |
| Null | field không có giá trị trả `null`, không bỏ field — tránh client phải đoán |
| Enum | trả chuỗi `SCREAMING_SNAKE_CASE` đúng như ERD |
| Rate limit | trả header `X-RateLimit-Limit`, `X-RateLimit-Remaining`, `X-RateLimit-Reset` |
| CORS | chỉ cho phép origin trong `CORS_ALLOWED_ORIGINS`. Mobile không cần CORS |

### 1.1. Idempotency

Bắt buộc với các endpoint tạo giao dịch:

```http
POST /v1/bookings
Idempotency-Key: 8f14e45f-ceea-467a-9a3f-2b1c9d5e7a10
```

- Server lưu `(key, endpoint)` trong `idempotency_keys` kèm hash của body.
- Cùng key + cùng body → trả lại response cũ, không tạo bản ghi mới.
- Cùng key + body khác → `409 IDEMPOTENCY_KEY_REUSED`.
- TTL 24h.

Áp dụng cho: `POST /bookings`, `POST /payments`, `POST /trips/:id/use`, `POST /claims`, `POST /reviews`.

### 1.2. Pagination

Cursor-based cho danh sách lớn; offset chỉ cho bảng admin nhỏ.

```http
GET /v1/accommodations?limit=20&cursor=eyJpZCI6Ii4uLiJ9
```

```json
{
  "data": [ ... ],
  "page": { "limit": 20, "next_cursor": "eyJpZCI6Ii4uLiJ9", "has_more": true }
}
```

`limit` mặc định 20, tối đa 100. Cursor là chuỗi opaque, client không được parse.

### 1.3. Filter & sort

- Filter: query param theo tên field, dạng `?city=da-nang&type=HOTEL&bookable_only=true`.
- Nhiều giá trị: `?type=HOTEL,VILLA`.
- Khoảng: `?price_min=200000&price_max=2000000`.
- Sort: `?sort=-rating_avg,price_minor` (`-` = giảm dần). Whitelist field, không nhận field tùy ý.
- Tìm gần: `?near_lat=16.0544&near_lng=108.2022&radius_km=5`.
- Filter không hợp lệ → `400 INVALID_FILTER` kèm danh sách field được phép.

### 1.4. Error envelope

Mọi lỗi trả cùng một cấu trúc:

```json
{
  "error": {
    "code": "BOOKING_INVENTORY_UNAVAILABLE",
    "message": "Phòng vừa được đặt hết cho ngày bạn chọn.",
    "details": [
      { "field": "stay_date", "issue": "2026-10-02", "message": "Còn 0 phòng" }
    ],
    "retryable": false,
    "request_id": "01J9Z4K2M8Q7X3",
    "timestamp": "2026-09-17T08:43:52Z"
  }
}
```

Quy tắc:

- `code`: hằng số ổn định cho client xử lý logic. **Không** đổi theo ngôn ngữ.
- `message`: hiển thị được cho user, đã dịch theo `Accept-Language`.
- `details`: tùy chọn, dùng cho lỗi validate nhiều field.
- `retryable`: client có nên thử lại không (dùng cho retry tự động).
- Không bao giờ trả stack trace, tên bảng, câu SQL, hay giá trị secret.

### 1.5. Mã trạng thái

| HTTP | Khi dùng |
|---|---|
| 200 | OK |
| 201 | Tạo mới thành công (kèm `Location` header nếu có) |
| 202 | Đã nhận, xử lý bất đồng bộ (ví dụ AI run) |
| 204 | Xóa thành công, không body |
| 400 | Input sai (`VALIDATION_FAILED`, `INVALID_FILTER`) |
| 401 | Thiếu/sai/hết hạn token (`UNAUTHENTICATED`) |
| 403 | Đã xác thực nhưng không đủ quyền (`FORBIDDEN`) |
| 404 | Không tồn tại hoặc không có quyền thấy (`NOT_FOUND`) |
| 409 | Xung đột trạng thái (`BOOKING_STATE_CONFLICT`, `IDEMPOTENCY_KEY_REUSED`, `CLAIM_CONFLICT`) |
| 422 | Đúng cú pháp nhưng vi phạm nghiệp vụ (`BOOKING_ACCOMMODATION_NOT_BOOKABLE`) |
| 429 | Vượt rate limit (`RATE_LIMITED`) |
| 500 | Lỗi hệ thống (`INTERNAL_ERROR`) |
| 502/503 | Provider lỗi/không sẵn sàng (`UPSTREAM_UNAVAILABLE`) |

### 1.6. Danh mục error code (P0)

```text
# Auth
UNAUTHENTICATED · TOKEN_EXPIRED · FORBIDDEN · ACCOUNT_SUSPENDED

# Validation
VALIDATION_FAILED · INVALID_FILTER · INVALID_DATE_RANGE · INVALID_CURRENCY

# Catalog
NOT_FOUND · ACCOMMODATION_NOT_BOOKABLE · SOURCE_DATA_STALE

# Booking
BOOKING_INVENTORY_UNAVAILABLE · BOOKING_PRICE_CHANGED · BOOKING_STATE_CONFLICT
BOOKING_EXPIRED · BOOKING_HOLD_EXPIRED · BOOKING_NOT_OWNED · IDEMPOTENCY_KEY_REUSED

# Promotion *(bổ sung Phiên 07 — bảng `promotions` ERD §5)*
PROMOTION_INVALID · PROMOTION_EXPIRED · PROMOTION_USAGE_LIMIT

# Payment
PAYMENT_ALREADY_PAID · PAYMENT_SIGNATURE_INVALID · PAYMENT_PROVIDER_ERROR
PAYMENT_PENDING_VERIFICATION

# Claim
CLAIM_PLACE_REQUIRED · CLAIM_CONFLICT · CLAIM_ALREADY_DECIDED
EVIDENCE_INVALID_TYPE · EVIDENCE_TOO_LARGE

# Trips / AI
TRIP_NOT_OWNED · TRIP_SOURCE_IMMUTABLE · AI_VALIDATION_FAILED
AI_GROUNDING_FAILED · AI_BUDGET_EXCEEDED · AI_PROVIDER_UNAVAILABLE

# Upload
UPLOAD_INVALID_MIME · UPLOAD_TOO_LARGE · UPLOAD_ORPHAN_CLEANUP_FAILED

# System
RATE_LIMITED · INTERNAL_ERROR · UPSTREAM_UNAVAILABLE
```

---

## 2. Endpoint inventory — P0

Ký hiệu quyền: `P` public · `U` user đã đăng nhập · `O` owner · `PA` partner · `AD` admin · `AI` ai-operator.
Chi tiết permission xem `docs/api/RBAC_MATRIX.md`.

### 2.1. Auth & profile

| Method | Path | Quyền | Ghi chú |
|---|---|---|---|
| POST | `/v1/auth/session` | P | Gửi Firebase ID token lần đầu → tạo/cập nhật user, trả profile + roles |
| GET | `/v1/me` | U | |
| PATCH | `/v1/me` | U | `display_name`, `avatar_url`, `locale` |
| GET/PATCH | `/v1/me/preferences` | U | |
| GET | `/v1/me/notifications` | U | phân trang |
| POST | `/v1/me/notifications/:id/read` | O | |
| POST | `/v1/me/push-tokens` | U | đăng ký FCM token |
| DELETE | `/v1/me/push-tokens/:token` | O | |
| POST | `/v1/media/sign` | U | ticket upload Cloudinary (signature/folder); **không** trả `CLOUDINARY_API_SECRET` |

### 2.2. Discovery

| Method | Path | Quyền | Ghi chú |
|---|---|---|---|
| GET | `/v1/home` | P | gộp: destinations, nearby, accommodation nổi bật, community |
| GET | `/v1/search` | P | `?q=&type=&city=` tìm đa entity |
| GET | `/v1/destinations` | P | |
| GET | `/v1/destinations/:slug` | P | |
| GET | `/v1/places` | P | |
| GET | `/v1/places/:slug` | P | |
| GET | `/v1/restaurants` | P | |
| GET | `/v1/restaurants/:slug` | P | |
| GET | `/v1/accommodations` | P | filter theo §1.3 |
| GET | `/v1/accommodations/:slug` | P | kèm `bookability`, `source`, `freshness` |
| GET | `/v1/accommodations/:id/availability` | P | `?check_in=&check_out=&adults=&children=&rooms=` |
| GET | `/v1/accommodations/:id/reviews` | P | |
| GET | `/v1/map/markers` | P | bbox + filter, trả marker rút gọn |
| GET | `/v1/weather` | P | `?lat=&lng=&date=` — có cache |
| GET | `/v1/routes` | P | `?from_lat=&from_lng=&to_lat=&to_lng=&mode=` |

**Response mẫu `GET /v1/accommodations/:slug`:**

```json
{
  "data": {
    "id": "0192f...",
    "slug": "muong-thanh-luxury-da-nang",
    "name": "Mường Thanh Luxury Đà Nẵng",
    "type": "HOTEL",
    "bookability": "VIVUGO_BOOKABLE",
    "source": { "kind": "VIVUGO", "freshness": "FRESH", "fetched_at": "2026-09-16T10:00:00Z" },
    "trust": {
      "verification_status": "VERIFIED",
      "is_partner": true,
      "discovery_score": 87,
      "score_version": 1
    },
    "location": { "lat": 16.0544, "lng": 108.2022, "address_line": "...", "city": "Đà Nẵng" },
    "rating": { "avg": 4.5, "count": 128, "provenance": "VIVUGO_REVIEWS" },
    "media": [ { "url": "...", "width": 1600, "height": 900, "alt": "..." } ],
    "amenities": ["wifi", "pool"],
    "check_in_time": "14:00",
    "check_out_time": "12:00",
    "policies": [ { "type": "CANCELLATION", "title": "...", "is_refundable": true, "free_cancel_until_hours": 48 } ],
    "price_from": { "amount_minor": 1250000, "currency": "VND", "formatted": "1.250.000 ₫" },
    "actions": { "can_book": true, "can_view_external": false }
  }
}
```

> **Quy tắc CTA:** client **chỉ** hiển thị nút "Đặt ngay" khi `actions.can_book === true`. Không tự
> suy luận từ `is_partner`. Nút "Xem nguồn khác" khi `can_view_external === true`.

### 2.3. Favorites & reviews

| Method | Path | Quyền |
|---|---|---|
| GET | `/v1/me/favorites` | U |
| POST | `/v1/me/favorites` | U |
| DELETE | `/v1/me/favorites/:entityType/:entityId` | O |
| GET | `/v1/me/reviews/eligibility` | U — trả booking nào đủ điều kiện review |
| POST | `/v1/reviews` | U — cần `booking_id` hợp lệ |
| PATCH | `/v1/reviews/:id` | O |
| POST | `/v1/reports` | U |

### 2.4. Booking

| Method | Path | Quyền | Ghi chú |
|---|---|---|---|
| POST | `/v1/bookings` | U | **Idempotency-Key bắt buộc**; nhận `promotion_code` (tùy chọn) |
| GET | `/v1/me/bookings` | U | Booking Hub, filter theo status |
| GET | `/v1/bookings/:id` | O | |
| POST | `/v1/bookings/:id/cancel-request` | O | |
| POST | `/v1/bookings/:id/confirm-completion` | O | user xác nhận đã ở |
| GET | `/v1/promotions?accommodation_id=` | P | danh sách promotion ACTIVE áp dụng được (PA-17 hiển thị) |

**Request `POST /v1/bookings`:**

```json
{
  "accommodation_id": "0192f...",
  "room_type_id": "0192a...",
  "check_in_date": "2026-10-02",
  "check_out_date": "2026-10-05",
  "adults": 2,
  "children": 0,
  "rooms_count": 1,
  "guest": { "name": "Nguyễn Văn A", "email": "a@example.com", "phone": "0900000000" },
  "special_request": "Phòng tầng cao",
  "promotion_code": "GIoVang15"
}
```

Server **bắt buộc** làm lại: kiểm tra availability, tính lại giá, so sánh với giá client thấy. Nếu lệch → `409 BOOKING_PRICE_CHANGED` kèm `details` chứa giá mới. `promotion_code` **luôn validate lại server-side**: tồn tại + ACTIVE + trong hạn + đạt min_spend + còn usage_limit → tính `discount` vào pricing; sai → `422 PROMOTION_INVALID` / `PROMOTION_EXPIRED` / `PROMOTION_USAGE_LIMIT` (booking vẫn tạo được nếu bỏ mã). Hold đã expire khi tạo payment → `409 BOOKING_HOLD_EXPIRED`.

**Response 201:**

```json
{
  "data": {
    "id": "0192b...",
    "booking_code": "VVG-2026-8H3K2P",
    "status": "PENDING_PAYMENT",
    "expires_at": "2026-09-17T09:13:52Z",
    "pricing": {
      "subtotal": { "amount_minor": 3750000, "currency": "VND", "formatted": "3.750.000 ₫" },
      "tax": { "amount_minor": 300000, "currency": "VND", "formatted": "300.000 ₫" },
      "fee": { "amount_minor": 0, "currency": "VND", "formatted": "0 ₫" },
      "discount": { "amount_minor": 0, "currency": "VND", "formatted": "0 ₫" },
      "total": { "amount_minor": 4050000, "currency": "VND", "formatted": "4.050.000 ₫" }
    },
    "items": [ { "item_type": "NIGHT", "stay_date": "2026-10-02", "unit_price": { "amount_minor": 1250000, "currency": "VND" } } ],
    "next_action": { "kind": "PAY", "payment_id": "0192c..." }
  }
}
```

### 2.5. Payment

| Method | Path | Quyền | Ghi chú |
|---|---|---|---|
| POST | `/v1/payments` | U | tạo payment cho booking, idempotent |
| GET | `/v1/payments/:id` | O | polling trạng thái |
| POST | `/v1/payments/:id/simulate-success` | U | **chỉ khi `PAYMENT_ENVIRONMENT=mock`** — phải chặn ở prod bằng config |
| POST | `/v1/webhooks/payments/:provider` | P + signature | không dùng Bearer token |

**Webhook contract:**

```http
POST /v1/webhooks/payments/payos
Content-Type: application/json
x-payos-signature: <checksum>
```

Xử lý bắt buộc:

1. Đọc raw body (không parse rồi re-serialize — sẽ hỏng chữ ký).
2. Verify signature bằng `PAYMENT_CHECKSUM_KEY`. Sai → `401 PAYMENT_SIGNATURE_INVALID`, ghi log, không đổi state.
3. Chèn vào `payment_webhook_events` với `UNIQUE (provider, event_id)`. Trùng → trả `200` với `{"status":"duplicate"}` và **không** xử lý lại.
4. Trong transaction: cập nhật `payments.status`, `bookings.status`, chuyển hold → booked, ghi `booking_status_events`.
5. Trả `200` nhanh (< 5s). Việc gửi email/push đẩy sang bước sau, không chặn response.

> **Bắt buộc:** webhook phải chịu được thứ tự đến sai và đến trễ. Payment success trước khi booking
> hết hạn nhưng webhook đến sau → phải phục hồi được, không tự hủy booking.

### 2.6. Trips

| Method | Path | Quyền |
|---|---|---|
| POST | `/v1/trips` | U |
| GET | `/v1/me/trips` | U |
| GET | `/v1/trips/:id` | O hoặc public nếu `visibility != PRIVATE` |
| PATCH | `/v1/trips/:id` | O |
| DELETE | `/v1/trips/:id` | O |
| POST | `/v1/trips/:id/days` | O |
| POST | `/v1/trips/:id/items` | O |
| PATCH | `/v1/trips/:id/items/:itemId` | O |
| DELETE | `/v1/trips/:id/items/:itemId` | O |
| POST | `/v1/trips/:id/reorder` | O — nhận mảng `item_id` theo thứ tự mới |
| POST | `/v1/trips/:id/publish` | O |
| POST | `/v1/trips/:id/unpublish` | O |
| POST | `/v1/trips/:id/use` | U — **tạo derived trip, Idempotency-Key** |
| GET | `/v1/community/trips` | P |
| POST | `/v1/trips/:id/like` | U |
| DELETE | `/v1/trips/:id/like` | U |

**Bất biến:** `POST /v1/trips/:id/use` **không được** sửa trip nguồn. Test phải chứng minh trip nguồn
không đổi (`updated_at`, số item, nội dung) sau khi derived trip bị sửa.

### 2.7. AI Planner

| Method | Path | Quyền | Ghi chú |
|---|---|---|---|
| POST | `/v1/ai/plans` | U | tạo plan, trả `202` + `run_id` |
| GET | `/v1/ai/runs/:id` | O | polling trạng thái + stage |
| POST | `/v1/ai/runs/:id/cancel` | O | |
| POST | `/v1/ai/plans/:tripId/reoptimize` | O | đề xuất diff, **không** tự áp dụng |
| POST | `/v1/ai/plans/:tripId/apply-diff` | O | user chấp nhận toàn bộ hoặc từng phần |
| POST | `/v1/ai/feedback` | U | |

**Response `GET /v1/ai/runs/:id`:**

```json
{
  "data": {
    "id": "0192d...",
    "status": "RUNNING",
    "stage": { "key": "RETRIEVING_PLACES", "label": "Đang tìm địa điểm phù hợp…", "index": 2, "total": 6 },
    "started_at": "2026-09-17T08:43:52Z"
  }
}
```

> **Không trả `progress_percent`** trừ khi server thật sự biết. Client dùng indeterminate progress
> theo `stage`. Đây là quy tắc UX đã chốt — không fake progress bar.

**Khi validation fail:**

```json
{
  "data": {
    "id": "0192d...",
    "status": "VALIDATION_FAILED",
    "validation_errors": [ { "code": "AI_GROUNDING_FAILED", "detail": "3 địa điểm không có nguồn xác thực" } ],
    "fallback": { "kind": "PREVIOUS_VALID_PLAN", "trip_id": "0192e..." },
    "retry_available": true
  }
}
```

### 2.8. Partner

| Method | Path | Quyền |
|---|---|---|
| POST | `/v1/partner/places/search` | PA — tìm Place để claim, trả Place ID |
| POST | `/v1/partner/claims` | PA — **bắt buộc `place_id`** |
| GET | `/v1/partner/claims` | PA — chỉ claim của mình |
| GET | `/v1/partner/claims/:id` | PA |
| POST | `/v1/partner/claims/:id/evidence` | PA |
| POST | `/v1/partner/claims/:id/submit` | PA |
| POST | `/v1/partner/claims/:id/withdraw` | PA |
| GET | `/v1/partner/accommodations` | PA |
| POST | `/v1/partner/accommodations` | PA — chỉ khi claim đã APPROVED |
| PATCH | `/v1/partner/accommodations/:id` | PA — chỉ property của mình |
| GET/POST/PATCH | `/v1/partner/accommodations/:id/room-types` | PA |
| PUT | `/v1/partner/room-types/:id/rates` | PA — bulk upsert theo dải ngày |
| PUT | `/v1/partner/room-types/:id/inventory` | PA — bulk upsert |
| GET | `/v1/partner/accommodations/:id/readiness` | PA — trả `passed` + `failed_rules` |
| POST | `/v1/partner/accommodations/:id/activate` | PA — backend kiểm readiness lại |
| GET | `/v1/partner/bookings` | PA — chỉ booking thuộc property của mình |
| GET | `/v1/partner/bookings/:id` | PA |
| GET | `/v1/partner/customers` | PA — scoped theo property |
| GET | `/v1/partner/promotions` | PA — chỉ đọc danh sách promotion áp dụng cho property của mình (PA-17) |

> **Cách ly dữ liệu:** mọi endpoint `/v1/partner/*` phải lọc theo `partner_id` suy ra từ token, **không**
> nhận `partner_id` từ client. Test bắt buộc: partner A không đọc được booking/room của partner B.

### 2.9. Admin

| Method | Path | Quyền |
|---|---|---|
| GET | `/v1/admin/overview` | AD |
| GET/PATCH | `/v1/admin/users`, `/v1/admin/users/:id` | AD |
| GET/PATCH | `/v1/admin/users/:id/roles` | AD |
| GET | `/v1/admin/claims` | AD |
| POST | `/v1/admin/claims/:id/approve` | AD — `reason` bắt buộc |
| POST | `/v1/admin/claims/:id/reject` | AD — `reason` bắt buộc |
| POST | `/v1/admin/claims/:id/request-info` | AD — `reason` bắt buộc |
| GET/PATCH | `/v1/admin/accommodations` | AD |
| POST | `/v1/admin/accommodations/:id/suspend` | AD |
| GET | `/v1/admin/bookings`, `/v1/admin/bookings/:id` | AD |
| GET | `/v1/admin/payments`, `/v1/admin/payments/:id` | AD |
| POST | `/v1/admin/payments/:id/reconcile` | AD — đối soát thủ công |
| GET/POST/PATCH | `/v1/admin/promotions`, `/v1/admin/promotions/:id` | AD — tạo/sửa promotion (PA-17 scoped: không engine) |
| GET | `/v1/admin/moderation/*` | AD |
| GET | `/v1/admin/audit-logs` | AD |
| GET/PATCH | `/v1/admin/settings` | AD |
| GET | `/v1/admin/integrations` | AD — **chỉ trạng thái, không trả key** |

### 2.10. AI Control Center

| Method | Path | Quyền |
|---|---|---|
| GET | `/v1/admin/ai/overview` | AI |
| GET/POST/PATCH | `/v1/admin/ai/providers` | AI — trả `configured: true/false`, **không trả key** |
| GET/POST/PATCH | `/v1/admin/ai/prompts` | AI |
| POST | `/v1/admin/ai/prompts/:id/activate` | AI |
| POST | `/v1/admin/ai/playground` | AI — chạy thử, có redaction |
| GET/PATCH | `/v1/admin/ai/tool-policies` | AI |
| GET/PATCH | `/v1/admin/ai/safety-policies` | AI |
| GET | `/v1/admin/ai/runs` | AI — observability |

> **Tuyệt đối:** API admin AI **không** trả giá trị API key của provider dưới mọi hình thức. Chỉ trả
> tên biến môi trường và trạng thái đã cấu hình hay chưa.

---

## 3. Upload contract

Hai chế độ, chọn theo ngữ cảnh:

**A. Signed direct upload (khuyến nghị cho ảnh lớn)**

```text
1. POST /v1/media/sign  → { signature, timestamp, api_key, folder, upload_preset }
2. Client upload trực tiếp lên Cloudinary
3. POST /v1/media/confirm { public_id, secure_url, owner_type, owner_id, width, height, bytes }
4. Server verify ownership, secure Cloudinary URL, and server-controlled folder → tạo media_assets
5. GET /v1/media/:owner_type/:owner_id → public approved gallery ordered by sort_order
```

`CLOUDINARY_API_SECRET` chỉ ở backend. Bước 3 bắt buộc — nếu không, sẽ có ảnh mồ côi không kiểm soát được.

**B. Proxy upload (cho evidence của claim)**

```http
POST /v1/partner/claims/:id/evidence
Authorization: Bearer <Firebase ID token>
Content-Type: multipart/form-data

file=<binary>            # field name "file" (bắt buộc, 1 file/request)
kind=BUSINESS_LICENSE    # BUSINESS_LICENSE | PROPERTY_PROOF | AUTHORIZATION_LETTER | OTHER
```

Quyền: `claim.evidence.manage.own` (PARTNER). Claim của partner khác trả `404` (RBAC §3.5).
Chỉ nhận evidence khi claim ở `DRAFT` / `REJECTED` / `NEED_MORE_INFO`.

Server kiểm: magic bytes (không tin `Content-Type`/`mimetype` client gửi), kích thước ≤ `UPLOAD_MAX_SIZE_MB`
(mặc định 10 MB), định dạng cho phép (PDF/JPEG/PNG/WebP), tối đa 10 file/claim. Evidence lưu private với
object key do server sinh (`private/claims/<claim_id>/<uuid>`), ghi `media_assets` + `claim_evidence` trong
một transaction và thêm một `claim_review_events` (`EVIDENCE_UPLOADED`). Trả `{ data: <claim> }`.

> **Cloudinary:** secret chỉ ở backend. Bản local hiện ghi metadata private (`MediaAsset.secure_url` = object
> key) thay vì upload lên Cloudinary; việc ký + upload/confirm provider là phần provider-wiring còn lại
> (xem `agent/DECISIONS.md` D-015). Endpoint không bao giờ tin `public_id` do client cung cấp, nên không có
> đường ghi metadata giả mà không cần bytes hợp lệ.

---

## 4. Header & bảo mật

| Header | Chiều | Ghi chú |
|---|---|---|
| `Authorization: Bearer <token>` | client → server | Firebase ID token |
| `X-Request-Id` | cả hai | |
| `Idempotency-Key` | client → server | bắt buộc ở endpoint giao dịch |
| `Accept-Language` | client → server | |
| `X-RateLimit-*` | server → client | |
| `X-Correlation-Id` | server → server | trace qua adapter |

Bắt buộc ở tầng app: Helmet security headers, CORS theo whitelist, rate limit theo user + IP,
giới hạn body size, timeout cho mọi lời gọi provider, che secret trong log.

---

## 5. Việc phải làm khi implement (Phiên 10–12)

- [ ] Sinh OpenAPI từ NestJS decorator; commit `docs/api/openapi.json` mỗi khi contract đổi.
- [ ] Sinh type client (web) và model (Flutter) từ OpenAPI để tránh lệch contract.
- [ ] Mọi DTO validate bằng `class-validator`; bật `whitelist: true`, `forbidNonWhitelisted: true`.
- [ ] Global exception filter map lỗi nội bộ → error code ở §1.6.
- [ ] Integration test cho mỗi error code P0.
- [ ] Test riêng cho: idempotency, webhook trùng, webhook đến trễ, partner data isolation.
