# VivuGo — RBAC Matrix

> Trạng thái: **ACCEPTED — chốt ở Phiên 07 (2026-09-17), implement ở Phiên 12**
> Liên quan: `docs/api/API_CONTRACT.md`, `docs/database/ERD.md`, ADR-001 (Decision 5).
> Nguyên tắc gốc: **authorization nằm ở backend**. Client chỉ ẩn/hiện UI, không phải lớp bảo vệ.

---

## 1. Mô hình

Dùng **RBAC + ownership scope**, không dùng ABAC đầy đủ (over-engineering cho đồ án).

```text
Role  ──grant──►  Permission  ──giới hạn bởi──►  Scope
                                              ├── OWN       chỉ tài nguyên của chính mình
                                              ├── PROPERTY  chỉ tài nguyên thuộc property mình quản lý
                                              └── GLOBAL    toàn hệ thống
```

### 1.1. Actor

| Actor | Định danh | Ghi chú |
|---|---|---|
| **GUEST** | không có token | chỉ đọc dữ liệu public |
| **USER** | `user_roles.role = USER` | traveler |
| **PARTNER** | `user_roles.role = PARTNER` + `partner_profiles.status = ACTIVE` | chỉ sau khi admin duyệt |
| **ADMIN** | `user_roles.role = ADMIN` | quản trị toàn hệ thống |
| **AI_OPERATOR** | permission bundle, **không phải role riêng** | xem §5 |

Một user có thể có nhiều role (bảng `user_roles`). Ví dụ một người vừa là USER vừa là PARTNER.

### 1.2. Quy ước đặt tên permission

```text
<resource>.<action>[.<scope>]
```

Ví dụ: `booking.read.own`, `booking.read.property`, `booking.read.global`, `claim.approve.global`.

Action chuẩn: `read`, `create`, `update`, `delete`, `approve`, `reject`, `activate`, `suspend`, `publish`, `export`.

---

## 2. Ma trận quyền

Ký hiệu: `✅` cho phép · `—` không cho phép · `🔒` cho phép nhưng có điều kiện kèm theo.

### 2.1. Discovery & catalog

| Tài nguyên / hành động | GUEST | USER | PARTNER | ADMIN | AI_OPERATOR |
|---|:--:|:--:|:--:|:--:|:--:|
| Đọc destination/place/restaurant public | ✅ | ✅ | ✅ | ✅ | ✅ |
| Đọc accommodation public | ✅ | ✅ | ✅ | ✅ | ✅ |
| Đọc availability & price public | ✅ | ✅ | ✅ | ✅ | ✅ |
| Đọc weather/route | ✅ | ✅ | ✅ | ✅ | ✅ |
| Tạo/sửa/xóa `places` | — | — | — | ✅ | — |
| Tạo/sửa/xóa `restaurants` | — | — | — | ✅ | — |
| Tạo/sửa/xóa `destinations` | — | — | — | ✅ | — |
| Xem danh sách nguồn/freshness nội bộ | — | — | 🔒 | ✅ | — |

### 2.2. Tài khoản & hồ sơ

| Hành động | GUEST | USER | PARTNER | ADMIN | AI_OPERATOR |
|---|:--:|:--:|:--:|:--:|:--:|
| Tạo session (`POST /auth/session`) | ✅ | ✅ | ✅ | ✅ | ✅ |
| Đọc/sửa hồ sơ của mình | — | ✅ | ✅ | ✅ | ✅ |
| Đọc hồ sơ user khác | — | — | 🔒 | ✅ | — |
| Đổi role của user | — | — | — | ✅ | — |
| Suspend/khôi phục user | — | — | — | ✅ | — |
| Xem audit log | — | — | — | ✅ | — |

🔒 Partner chỉ thấy tên/email/số điện thoại của khách **đã đặt phòng tại property mình quản lý**.

### 2.3. Yêu thích, review, tương tác

| Hành động | GUEST | USER | PARTNER | ADMIN | AI_OPERATOR |
|---|:--:|:--:|:--:|:--:|:--:|
| Xem favorites của mình | — | ✅ | ✅ | ✅ | — |
| Thêm/xóa favorite | — | ✅ | ✅ | — | — |
| Đọc review công khai | ✅ | ✅ | ✅ | ✅ | ✅ |
| Viết review | — | 🔒 | 🔒 | — | — |
| Sửa review của mình | — | ✅ | ✅ | — | — |
| Ẩn/xóa review bất kỳ | — | — | — | ✅ | — |
| Like / comment / follow | — | ✅ | ✅ | ✅ | — |
| Report nội dung | — | ✅ | ✅ | ✅ | — |
| Xử lý report | — | — | — | ✅ | — |

🔒 Chỉ được review khi có booking `COMPLETED` tại đúng accommodation đó (ràng buộc DB:
`UNIQUE (user_id, booking_id)`). Partner **không** được review property của chính mình — phải chặn ở service.

### 2.4. Booking & payment

| Hành động | GUEST | USER | PARTNER | ADMIN | AI_OPERATOR |
|---|:--:|:--:|:--:|:--:|:--:|
| Tạo booking | — | ✅ | ✅ | — | — |
| Đọc booking của mình | — | ✅ | ✅ | ✅ | — |
| Đọc booking thuộc property mình | — | — | ✅ | ✅ | — |
| Đọc mọi booking | — | — | — | ✅ | — |
| Hủy booking của mình (request) | — | ✅ | ✅ | — | — |
| Duyệt/từ chối hủy | — | — | 🔒 | ✅ | — |
| **Xác nhận payment** | — | — | **—** | **—** | **—** |
| Đối soát payment thủ công | — | — | — | ✅ | — |
| Đánh dấu booking hoàn tất | — | 🔒 | 🔒 | ✅ | — |
| Sửa booking đã `COMPLETED` | — | — | — | — | — |
| Xem thông tin khách của property mình | — | — | ✅ | ✅ | — |

> **Quan trọng:** cột "Xác nhận payment" **không có ✅ nào**. Payment chỉ được xác nhận bởi webhook
> đã verify (actor `WEBHOOK`) hoặc bởi admin reconcile. Không có API nào cho user/partner set
> `payment_success = true`. Đây là ràng buộc cứng, phải có test.

🔒 Partner chỉ request hủy khi booking thuộc property mình; quyết định cuối thuộc admin hoặc policy
tự động đã cấu hình. Partner không được sửa booking đã `COMPLETED`.

### 2.5. Partner & claim

| Hành động | GUEST | USER | PARTNER | ADMIN | AI_OPERATOR |
|---|:--:|:--:|:--:|:--:|:--:|
| Tìm Place để claim | — | — | ✅ | ✅ | — |
| Tạo claim | — | — | ✅ | — | — |
| Upload evidence cho claim mình | — | — | ✅ | — | — |
| Submit/rút claim | — | — | ✅ | — | — |
| Đọc claim của mình | — | — | ✅ | ✅ | — |
| Đọc mọi claim | — | — | — | ✅ | — |
| **Duyệt/từ chối/yêu cầu bổ sung** | — | — | **—** | ✅ | — |
| Xem evidence của claim người khác | — | — | — | ✅ | — |
| Tạo/sửa accommodation của mình | — | — | 🔒 | ✅ | — |
| Quản lý room type / rate / inventory | — | — | 🔒 | ✅ | — |
| Kích hoạt listing (`activate`) | — | — | 🔒 | ✅ | — |
| Suspend listing | — | — | — | ✅ | — |
| Đổi ownership accommodation | — | — | — | ✅ | — |

🔒 Partner chỉ tạo accommodation **sau khi** claim tương ứng đã `APPROVED`. `activate` chỉ thành công
khi backend xác nhận `readiness_passed`. Partner **không** tự đổi ownership, **không** claim thêm
accommodation khác ngoài quy trình.

### 2.6. Trips & community

| Hành động | GUEST | USER | PARTNER | ADMIN | AI_OPERATOR |
|---|:--:|:--:|:--:|:--:|:--:|
| Đọc trip public | ✅ | ✅ | ✅ | ✅ | ✅ |
| Đọc trip của mình (mọi visibility) | — | ✅ | ✅ | ✅ | — |
| Tạo/sửa/xóa trip của mình | — | ✅ | ✅ | — | — |
| Publish/unpublish trip của mình | — | ✅ | ✅ | — | — |
| Ẩn trip vi phạm | — | — | — | ✅ | — |
| Dùng "Use This Trip" | — | ✅ | ✅ | — | — |
| Sửa trip nguồn của người khác | — | — | — | — | — |
| Đọc trip `PRIVATE` của người khác | — | — | — | 🔒 | — |
| Đặt `is_verified` cho trip | — | — | — | 🔒 | — |
| Xem/sửa trip group, fingerprint | — | — | — | ✅ | — |

🔒 Admin đọc trip `PRIVATE` chỉ khi có lý do kiểm duyệt/điều tra, và **mọi lần truy cập phải ghi
`audit_logs`** với `action = trip.read.private`.
🔒 `is_verified` do hệ thống set từ bằng chứng (booking/check-in/completion). Admin chỉ có thể xem
và (nếu thật cần) thu hồi kèm lý do — không tự tick.

### 2.7. AI

| Hành động | GUEST | USER | PARTNER | ADMIN | AI_OPERATOR |
|---|:--:|:--:|:--:|:--:|:--:|
| Gọi AI planner | — | ✅ | ✅ | — | ✅ |
| Đọc AI run của mình | — | ✅ | ✅ | — | — |
| Xem mọi AI run | — | — | — | — | ✅ |
| Quản lý provider/model | — | — | — | — | ✅ |
| Quản lý prompt & version | — | — | — | — | ✅ |
| Đổi tool permission / safety policy | — | — | — | — | ✅ |
| Chạy playground | — | — | — | — | ✅ |
| Đọc giá trị API key provider | — | — | — | **—** | **—** |

### 2.8. Cấu hình & vận hành

| Hành động | GUEST | USER | PARTNER | ADMIN | AI_OPERATOR |
|---|:--:|:--:|:--:|:--:|:--:|
| Xem trạng thái integration | — | — | — | ✅ | — |
| Sửa system settings | — | — | — | ✅ | — |
| Xem audit log | — | — | — | ✅ | — |
| Xem email log / notification log | — | — | — | ✅ | — |
| Xem analytics | — | — | 🔒 | ✅ | — |
| Trigger seed/reset demo | — | — | — | ✅ | — |

🔒 Partner chỉ xem analytics của property mình.

---

## 3. Cách xác định scope khi chạy (bắt buộc)

Đây là phần dễ sai nhất. Quy tắc:

```text
1. Lấy user từ token (đã verify Firebase).
2. Lấy roles từ user_roles.
3. Nếu là PARTNER:
      partner_id := SELECT id FROM partner_profiles WHERE user_id = :currentUser
      → KHÔNG BAO GIỜ nhận partner_id từ query/body/header.
4. Với tài nguyên thuộc property:
      thêm điều kiện WHERE accommodation.partner_id = :partner_id
      vào chính câu query, KHÔNG lọc sau khi đã lấy dữ liệu.
5. Nếu tài nguyên không tồn tại HOẶC không thuộc scope → trả 404 (không trả 403),
   để không tiết lộ sự tồn tại của bản ghi.
```

### 3.1. Ba lớp enforcement

| Lớp | Ở đâu | Kiểm gì |
|---|---|---|
| 1. Authentication | `FirebaseAuthGuard` | token hợp lệ, user tồn tại, `status = ACTIVE` |
| 2. Authorization | `RolesGuard` + `PolicyGuard` | có permission cần thiết không |
| 3. Ownership | trong **service + query** | bản ghi này có thuộc scope không |
| 4. Ràng buộc cuối | DB constraint | `CHECK`, `UNIQUE`, partial index |

Lớp 3 **không được** bỏ qua dù lớp 2 đã pass. Ví dụ: partner có `booking.read.property` vẫn phải lọc
theo `partner_id` của mình.

---

## 4. Danh sách permission P0

```text
# Auth / self
me.read.own · me.update.own · me.preferences.update.own
notification.read.own · push_token.manage.own · media.upload.own
media.moderate.global

# Catalog
catalog.read.public
place.manage.global · restaurant.manage.global · destination.manage.global

# Discovery
accommodation.read.public · availability.read.public · map.read.public
weather.read.public · route.read.public

# Favorites / reviews
favorite.manage.own · review.create.own · review.update.own · report.create.own
review.moderate.global · report.resolve.global

# Booking
booking.create.own · booking.read.own · booking.read.property · booking.read.global
booking.cancel_request.own · booking.cancel_decide.global · booking.complete.own
payment.create.own · payment.read.own · payment.read.global · payment.reconcile.global

# Promotion *(bổ sung Phiên 07 — khớp bảng `promotions` ERD, PA-17 scoped)*
promotion.read.public · promotion.apply.own · promotion.read.own_property
promotion.manage.global   ← CHỈ admin (tạo/sửa/disable); partner KHÔNG có quyền tạo

# Partner / claim
claim.create.own · claim.read.own · claim.evidence.manage.own · claim.submit.own
claim.approve.global · claim.reject.global · claim.request_info.global
accommodation.manage.own_property · room.manage.own_property
rate.manage.own_property · inventory.manage.own_property
accommodation.activate.own_property · accommodation.suspend.global
partner.customer.read.own_property · partner.analytics.read.own_property

# Trips / community
trip.create.own · trip.read.own · trip.read.public · trip.update.own · trip.delete.own
trip.publish.own · trip.use.public · trip.like.own · comment.create.own · follow.manage.own
trip.moderate.global · trip_group.manage.global · trip.verify.system

# AI
ai.plan.create.own · ai.run.read.own
ai.provider.manage.global · ai.prompt.manage.global · ai.tool_policy.manage.global
ai.safety.manage.global · ai.playground.run.global · ai.run.read.global

# Admin / ops
user.read.global · user.manage.global · role.manage.global
audit.read.global · settings.manage.global · integration.read.global
email_log.read.global · notification_log.read.global · analytics.read.global
```

### 4.1. Gán permission cho role

| Role | Permission |
|---|---|
| GUEST | `catalog.read.public`, `accommodation.read.public`, `availability.read.public`, `map.read.public`, `weather.read.public`, `route.read.public`, `trip.read.public`, `promotion.read.public` |
| USER | tất cả của GUEST + toàn bộ `*.own` của traveler + `review.create.own` + `trip.use.public` + `promotion.apply.own` |
| PARTNER | tất cả của USER + `claim.*.own` + `*.own_property` + `booking.read.property` + `promotion.read.own_property` |
| ADMIN | toàn bộ `*.global` trừ nhóm `ai.*.global` (gồm `promotion.manage.global`) |
| AI_OPERATOR | `ai.*.global` + `ai.run.read.global` |

`trip.verify.system` **không gán cho role nào** — chỉ service nội bộ dùng.

---

## 5. Quyết định: AI_OPERATOR là permission bundle, không phải role

**Đề xuất: chọn permission bundle.** Lý do:

- Không phát sinh role thứ tư trong bảng `user_roles` enum.
- Một admin kiêm vận hành AI chỉ cần được grant thêm permission, không phải đổi role.
- Tránh tình huống user có cả ADMIN và AI_OPERATOR gây nhập nhằng thứ tự kiểm tra quyền.
- Dễ thu hồi: xóa permission thay vì đổi role.

Cách làm: thêm cột `ai_operator` boolean trên `user_roles` hoặc một bảng `user_permission_grants`
(đơn giản hơn: dùng `user_roles` với `role = ADMIN` + bảng `user_permission_grants` cho các permission `ai.*`).

**Việc phải làm:** ghi quyết định này thành ADR ở Phiên 01.

---

## 6. Ma trận test bắt buộc (Phiên 12, 40)

Mỗi dòng phải có test tự động, không chỉ kiểm tra thủ công:

| # | Kịch bản | Kỳ vọng |
|---|---|---|
| 1 | GUEST gọi `GET /v1/me/bookings` | `401` |
| 2 | USER A đọc booking của USER B | `404` |
| 3 | PARTNER A đọc booking thuộc property của PARTNER B | `404` |
| 4 | PARTNER A sửa room của PARTNER B | `404` |
| 5 | PARTNER A truyền `partner_id` của B trong query | bị bỏ qua, vẫn chỉ thấy dữ liệu của A |
| 6 | PARTNER gọi `POST /v1/admin/claims/:id/approve` | `403` |
| 7 | USER gọi `POST /v1/partner/claims` khi chưa có `partner_profile` | `403` |
| 8 | PARTNER tạo accommodation khi claim chưa `APPROVED` | `422` |
| 9 | PARTNER gọi `activate` khi readiness chưa pass | `422` |
| 10 | Bất kỳ ai gọi API set `payment_success` | `404` (route không tồn tại) |
| 11 | USER A dùng "Use This Trip" trên trip của B rồi sửa | trip B không đổi |
| 12 | USER gọi `PATCH /v1/trips/:id` với trip `PRIVATE` của người khác | `404` |
| 13 | USER gọi API set `is_verified` | `403`/`404` |
| 14 | ADMIN đọc trip `PRIVATE` | thành công **và** có bản ghi `audit_logs` |
| 15 | AI_OPERATOR gọi `GET /v1/admin/ai/providers` | trả `configured`, **không** trả key |
| 16 | ADMIN không có permission `ai.*` gọi endpoint AI Control Center | `403` |
| 17 | Partner review property của chính mình | `403` |
| 18 | USER review accommodation không có booking `COMPLETED` | `422` |
| 19 | Token hết hạn | `401 TOKEN_EXPIRED` |
| 20 | User `status = SUSPENDED` gọi API | `403 ACCOUNT_SUSPENDED` |

> **Promotion (bổ sung Phiên 07):** test validate `promotion_code` server-side (INVALID/EXPIRED/
> USAGE_LIMIT) thuộc nhóm test booking ở **Phiên 24**; permission test `promotion.manage.global`
> (partner POST /v1/admin/promotions → 403) chạy cùng ma trận 20 test trên ở Phiên 12.

---

## 7. Việc phải làm khi implement (Phiên 12)

- [ ] Tạo `permissions` + `role_permissions` + seed từ §4.
- [ ] `@RequirePermissions('booking.read.property')` decorator + `PolicyGuard`.
- [ ] `@CurrentUser()` trả cả user và roles/permissions đã resolve.
- [ ] Helper `resolvePartnerScope(user)` dùng chung cho mọi endpoint partner.
- [ ] Bật `class-validator` whitelist để field lạ như `partner_id` bị từ chối, không âm thầm bỏ qua.
- [ ] Bật RLS của Supabase như lớp phòng thủ thứ hai (không thay thế backend).
- [ ] Ghi `audit_logs` cho mọi hành động `*.approve`, `*.reject`, `*.suspend`, `*.manage.global`, `trip.read.private`.
- [ ] Chạy đủ 20 test ở §6 trong CI.
