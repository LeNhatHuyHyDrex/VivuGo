# ADR-001: MVP Scope & Architecture Decisions (Phiên 01)

> **Status:** Accepted
> **Date:** 2026-09-17
> **Deciders:** Project owner + Agent (Forge)
> **Supersedes:** None
> **Superseded by:** None

## Context

Trước khi viết bất kỳ dòng code nào, VivuGo cần khóa 7 quyết định kiến trúc có khả năng làm thay đổi schema, API contract, UI routing và deployment topology. Các quyết định này được ghi thành một ADR tổng hợp (thay vì 7 file riêng) vì chúng liên quan chặt chẽ với nhau — thay đổi một cái sẽ kéo theo thay đổi cái khác.

**Nguồn tham chiếu:**
- `PROJECT_CONTEXT_VivuGo.md` (tầm nhìn, actor, module, stack, security)
- `docs/api/RBAC_MATRIX.md` (5 actor, permission model)
- `docs/api/API_CONTRACT.md` (endpoint inventory, error envelope)
- `docs/database/ERD.md` (40+ bảng, 10 domain)
- `docs/ENVIRONMENT_STRATEGY.md` (ma trận biến, secret handling)
- Figma `VivuGo Design` (16 frame, 5 tab mobile)

---

## Decision 1: Modular Monolith, không Microservices

### Quyết định
Backend là **NestJS modular monolith** chạy trên một VPS duy nhất (Oracle Cloud), không tách thành microservices.

### Lý do
- **Đồ án đại học / startup giai đoạn đầu**: team 1–2 người, microservices tạo overhead DevOps không cần thiết.
- **Shared database**: mọi module đọc/ghi cùng PostgreSQL/PostGIS instance → transaction ACID đơn giản hơn nhiều so với distributed saga.
- **NestJS modules** cung cấp boundary tự nhiên: mỗi module (auth, booking, accommodation, ai, community...) có controller/service/repository riêng, import/export qua module interface.
- **Deployment**: một Docker image duy nhất push lên VPS, health check tại `/health/live` và `/health/ready`.

### Trade-off
| Ưu điểm | Nhược điểm |
|---|---|
| Đơn giản deploy, debug, test | Scale ngang phải clone toàn bộ app |
| Transaction ACID native | Module coupling nếu không giữ boundary |
| Không cần service mesh / message broker | Startup time tăng khi app lớn |
| Một CI pipeline | Một bug crash cả process |

### Quy tắc cứng
- Module A **không** import trực tiếp repository của module B — dùng service interface hoặc event emitter nội bộ.
- Shared package (`packages/shared`) chỉ tạo khi có **≥2 consumer thực** (ví dụ: DTO types dùng ở cả backend + web).
- Nếu sau này cần tách (ví dụ: AI service nặng), tách bằng cách extract module thành NestJS app riêng, vẫn dùng chung DB.

---

## Decision 2: Layout Monorepo

### Quyết định
Repository cấu trúc monorepo:

```
VivuGo/
├── backend/          # NestJS modular monolith
├── mobile/           # Flutter (Riverpod + GoRouter + Dio)
├── web/              # Next.js (public discovery/booking)
├── admin/            # Next.js (admin dashboard)
├── partner/          # Next.js (partner portal)
├── packages/         # Shared code (chỉ khi ≥2 consumer)
│   └── shared-types/ # API DTO types (optional, generate từ OpenAPI)
├── docs/             # Tài liệu, ADR, ERD, API contract
├── infrastructure/   # Docker, nginx, scripts deploy
├── scripts/          # Automation scripts
├── .env.example      # Master template (KHÔNG chứa giá trị thật)
├── .gitignore
└── cau hinh.txt      # Local secrets (GITIGNORED)
```

### Lý do
- Một repo = một PR có thể thay đổi cả backend + frontend mà không cần sync version.
- CI/CD một pipeline, một commit history.
- `packages/shared-types` có thể generate từ Swagger/OpenAPI của NestJS → type-safe cho web/admin/partner.

### Quy tắc
- **Không** tạo shared package "cho có". Chỉ tạo khi chứng minh được ≥2 app import nó.
- Mobile (Flutter/Dart) không dùng chung TypeScript packages → `packages/` chỉ phục vụ web/admin/partner/backend.
- Mỗi app có `package.json` hoặc `pubspec.yaml` riêng, pin version độc lập.

---

## Decision 3: Phạm vi Web công khai

### Quyết định
Web public (`web/`) bao gồm **discovery + SEO + booking flow**, không chỉ landing page.

### Phân chia
| Tính năng | Web public | Mobile | Admin | Partner |
|---|---|---|---|---|
| Discovery/Search/Browse | ✅ P0 | ✅ P0 | ❌ | ❌ |
| Accommodation detail | ✅ P0 | ✅ P0 | View only | Manage own |
| Booking flow | ✅ P0 | ✅ P0 | Overview | Own bookings |
| AI Trip Planner | ❌ P1 | ✅ P0 | Monitor | ❌ |
| Community/Trips | View only | ✅ P0 | Moderate | ❌ |
| Profile/Settings | ✅ P1 | ✅ P0 | System config | Own profile |
| Partner Claim Portal | ❌ | ❌ | Review | ✅ P0 |

### Lý do
- Traveler có thể bắt đầu tìm kiếm trên desktop/laptop rồi chuyển sang mobile → cần parity ở discovery + booking.
- SEO yêu cầu SSR/SSG → Next.js App Router phù hợp.
- AI Planner là mobile-first (wizard UI phức tạp trên nhỏ) → web chỉ hiển thị itinerary đã tạo, không tạo mới ở P0.

### Trade-off
- Tăng scope web so với "mobile-only discovery", nhưng giảm duplication nhờ shared API contract.

---

## Decision 4: Booking là First-Class Route, không phải Tab thứ 6

### Quyết định
Mobile app giữ **5 tab bottom navigation** (Home, Explore, Trips, Community, Profile). Booking **không** có tab riêng mà là route độc lập truy cập từ:
- Accommodation detail → "Book Now" CTA
- My Trips → existing bookings
- AI Itinerary → bookable items
- Notification deep link

### Lý do
- Figma thiết kế 5 tab (frame `8:3300`, `8:7085`, `8:7754`). Thêm tab thứ 6 phá vỡ layout và cognitive load.
- Booking không phải nơi user "browse" — nó là destination từ context khác.
- GoRouter route: `/booking/:accommodationId`, `/booking/confirm/:bookingId`, `/booking/success/:bookingId`.
- Bottom nav ẩn khi user vào booking flow (full-screen experience).

### Implementation
```dart
// GoRouter routes
GoRoute(
  path: '/booking/:accommodationId',
  builder: (context, state) => BookingPage(...),
  routes: [
    GoRoute(path: 'confirm', builder: ...),
    GoRoute(path: 'success', builder: ...),
  ],
);
```

---

## Decision 5: AI Operator là Permission Bundle, không phải Role

### Quyết định
`AI_OPERATOR` **không** là role thứ tư trong hệ thống (bên cạnh User, Partner, Admin). Nó là một **permission bundle** gán cho Admin hoặc service account cụ thể.

### Chi tiết (tham chiếu `RBAC_MATRIX.md` §5)
- Permissions: `ai.run.create`, `ai.run.read`, `ai.tool.invoke`, `ai.config.update`, `ai.cost.read`.
- Admin có thể grant/revoke từng permission trong bundle.
- AI tool execution luôn qua backend adapter, không gọi thẳng provider từ client.
- AI output phải qua grounding validation trước khi trả user (xem `API_CONTRACT.md`).

### Lý do
- Role cứng (enum trong DB) khó mở rộng. Permission bundle linh hoạt hơn.
- Tránh scenario: tạo role AI_OPERATOR → quên revoke → security hole.
- Service account chạy cron/batch AI tasks cũng dùng permission bundle này, không cần user account.

---

## Decision 6: Chế độ Payment

### Quyết định
**Phase 1 (demo/đồ án):** Mock payment nội bộ + PayOS sandbox song song.

### Flow
```
User click "Pay"
  → Backend tạo payment record (state: pending)
  → Nếu MOCK_MODE=true:
      → Auto-transition sang paid sau 3s (demo flow)
      → Emit internal event → booking confirmed
  → Nếu MOCK_MODE=false (PayOS sandbox):
      → Redirect user sang PayOS checkout URL
      → PayOS webhook POST → verify signature → update state
      → Timeout 15 phút → auto-expire
```

### Quy tắc cứng (từ `API_CONTRACT.md`)
- **Không endpoint nào** cho phép client set `payment_status = success`. Chỉ webhook đã verify hoặc admin reconcile.
- Webhook dedup: `UNIQUE (provider, event_id)` trong `payment_webhook_events`.
- Idempotency key bắt buộc cho create payment.

### Biến môi trường
```env
PAYMENT_PROVIDER=mock          # mock | payos
PAYMENT_API_KEY=               # PayOS API key (backend-only)
PAYMENT_CHECKSUM_KEY=          # PayOS checksum secret
PAYMENT_WEBHOOK_SECRET=        # Webhook verification
MOCK_PAYMENT_AUTO_CONFIRM=true # Chỉ true ở local/staging
```

### Trade-off
| Mock | PayOS Sandbox |
|---|---|
| Nhanh, không phụ thuộc bên ngoài | Realistic flow |
| Không test được webhook race | Cần internet + valid sandbox keys |
| Phù hợp demo giảng viên | Phù hợp test integration |

→ Cả hai mode cùng tồn tại, toggle bằng `PAYMENT_PROVIDER` env var.

---

## Decision 7: Cancellation / Refund ở P1

### Quyết định
Cancellation và refund **không nằm trong P0**. P0 chỉ hỗ trợ:
- Tạo booking → thanh toán → xác nhận → hoàn tất.
- Expire booking nếu không thanh toán trong 15 phút.
- Admin manual cancel (với audit log).

### Lý do
- Refund flow phức tạp: tính phí cancellation theo policy, partial refund, reverse payment, notify partner, update inventory.
- Đồ án/demo không cần production-grade refund.
- State machine booking (ERD.md) đã có branch `cancelled` nhưng transition logic để dành P1.

### Khi triển khai P1
- Thêm `cancellation_policy` table (link `room_type` hoặc `accommodation`).
- Payment provider refund API (PayOS hỗ trợ refund).
- Notify traveler + partner qua FCM/email.
- Audit trail bắt buộc.

---

## Bổ sung: Các quyết định kèm theo (từ runbook)

### Language & Theme
- **Tiếng Việt** là ngôn ngữ P0. Tiếng Anh ở P1 (i18n via ARB files Flutter, next-intl cho web).
- **Dark mode** là P1. Light theme mặc định. CSS variables / ThemeData thiết kế sẵn slot cho dark nhưng chưa implement.
- **Default trip privacy:** Private. User chủ động publish → community.

### Provider Selection (P0)
| Provider | Dịch vụ | Ghi chú |
|---|---|---|
| Google Maps Platform | Maps, Places, Routes | Cần JS key (web) + Android/iOS key (mobile) + Server key (backend) |
| OpenWeatherMap* | Weather | *Cần xác nhận: key 32-hex trong cau hinh.txt có phải OWM không |
| Gemini / OpenAI | AI Planner | Backend-only key, adapter pattern để swap |
| Resend | Transactional Email | Cần verify sender domain |
| PayOS | Payment (sandbox) | Hoặc mock mode |
| Cloudinary | Media upload | Signed upload, backend proxy |
| Firebase Auth | Authentication | ID token → backend verify |
| Firebase Cloud Messaging | Push notifications | Server key backend-only |

### Database
- **Local development** dùng Supabase pooled connection (port 6543) chung với staging.
- Production tách DB riêng.
- PostGIS extension bắt buộc cho geography queries.

---

## Consequences

### Positive
- Mọi câu hỏi kiến trúc P0 đã đóng → ERD, API contract, scaffold không bị block.
- ADR này là single source of truth cho agent khi code các phiên tiếp theo.
- Payment mock cho phép demo mà không cần PayOS approval.

### Negative
- Monolith sẽ chậm refactor nếu vượt quá ~50K LOC (chưa phải vấn đề ở đồ án).
- Mock payment che giấu edge cases real webhook timing.

### Neutral
- Cancellation/refund đẩy P1 → state machine vẫn có branch nhưng chưa implement logic.

---

## Related Documents
- `docs/api/RBAC_MATRIX.md` — Decision 5 chi tiết
- `docs/api/API_CONTRACT.md` — Decision 6 payment rules
- `docs/database/ERD.md` — Schema ảnh hưởng bởi Decision 4, 6, 7
- `docs/ENVIRONMENT_STRATEGY.md` — Biến môi trường cho Decision 6
- `docs/ux/SCREEN_ID_REGISTRY.md` — Routing ảnh hưởng bởi Decision 3, 4
- `Lo_trinh_code_chi_tiet.md` — Runbook Phiên 01
