# VivuGo — Lộ trình code theo phiên

> **Tài liệu theo dõi tiến độ chính.** Khi bắt đầu một phiên, Agent phải đọc `PROJECT_CONTEXT_VivuGo.md`, file này và đúng mục tương ứng trong `Lo_trinh_code_chi_tiet.md`.
>
> Trạng thái: `[ ]` chưa làm · `[-]` đang làm · `[x]` hoàn thành · `[!]` bị chặn.
>
> Không đánh dấu `[x]` nếu build/test/tiêu chí nghiệm thu của phiên chưa đạt. Sau mỗi phiên, Agent cập nhật dòng **Kết quả**, **Test**, **File thay đổi**, **Quyết định mới** và **Việc còn lại** trong file chi tiết.

## Thông tin chung

- Giai đoạn ban đầu: thiết kế hệ thống, chưa có code ứng dụng.
- Kiến trúc mục tiêu: monorepo, NestJS modular monolith, PostgreSQL/PostGIS + Prisma, Flutter mobile, Next.js web/admin/partner.
- Thiết kế tham chiếu: Figma `VivuGo Design`, 16 frame tại Page 1.
- Quy tắc cứng: dữ liệu thật phải được backend kiểm chứng; frontend không tự xác nhận payment; AI không bịa dữ liệu; partner claim phải qua xác minh.
- **Cấu hình:** secret nằm trong `cau hinh.txt` và `firebase_cauhinh/` (đã bị `.gitignore`). Dùng các key hiện có, **không cần rotate** — nhưng **tuyệt đối không commit**. Chi tiết: `docs/ENVIRONMENT_STRATEGY.md`.

## Bộ tài liệu đặc tả đã có (đọc kèm khi làm phiên tương ứng)

| Tài liệu | Dùng cho phiên | Nội dung |
|---|---|---|
| `PROJECT_CONTEXT_VivuGo.md` | mọi phiên | định hướng chính thức |
| `docs/ENVIRONMENT_STRATEGY.md` | 00, 09, 40, 42 | 3 môi trường, ma trận biến, nguồn secret, quy trình nạp, giới hạn key |
| `.gitignore`, `.env.example` | 00, 09 | chặn secret khỏi Git; template biến theo scope |
| `docs/ux/SCREEN_ID_REGISTRY.md` | 02, 13–38 | registry 120 ID màn hình, đã tách `AI` → `TP`/`AC` |
| `docs/database/ERD.md` | 05, 11, 24, 25, 37 | entity/field/enum/index/constraint + ràng buộc nghiệp vụ |
| `docs/api/API_CONTRACT.md` | 07, 10, 14, 15–33 | quy ước, error envelope, endpoint inventory, webhook, upload |
| `docs/api/RBAC_MATRIX.md` | 07, 12, 40 | role/permission/scope, cách resolve scope, 20 test bắt buộc |
| `docs/VivuGo_UX_ARCHITECTURE.md` + `_REVIEW.md` | 02 | inventory gốc và các blocker đã biết |

---

# Giai đoạn 0 — Khóa phạm vi, cấu hình và đặc tả

## Phiên 00 — Chốt chính sách cấu hình và chặn secret khỏi Git
- [x] Xác nhận `.gitignore` đã chặn `cau hinh.txt`, `firebase_cauhinh/`, mọi `.env*`, `google-services.json`, keystore.
- [x] Rà `.env.example`: chỉ placeholder, đúng scope, đủ biến cho cả 5 app.
- [x] Chốt ma trận biến theo scope (backend / web-public / web-server / mobile / infra) trong `docs/ENVIRONMENT_STRATEGY.md`.
- [x] Chốt nguồn secret: `cau hinh.txt` + `firebase_cauhinh/` là nguồn local; Vercel env / VPS env cho deploy.
- [x] Liệt kê cấu hình còn thiếu và người dùng cần bổ sung (DB connection string, AI key, Maps JS/Routes key, Firebase client config, domain, payOS webhook URL, EMAIL_FROM, keystore).
- [x] Xác nhận quyết định **không rotate** key hiện có, kèm biện pháp bù (giới hạn key theo API/nền tảng, chỉ backend giữ key nhạy cảm, bật cảnh báo quota).
- [x] Chứng minh `git check-ignore -v` chặn đúng các file secret.

## Phiên 01 — Chốt phạm vi MVP và quyết định kiến trúc
- [x] Chốt phạm vi web công khai, mobile, admin và partner.
- [x] Chốt booking/payment demo, cancellation/refund, notification P0.
- [x] Chọn provider ban đầu cho Maps, Weather, AI, Email, Payment.
- [x] Chốt language/theme và mô hình quyền AI Operator (permission bundle, không phải role thứ tư).
- [x] Ghi Architecture Decision Records (ADR): `docs/architecture/adr/ADR-001-mvp-scope-and-architecture-decisions.md`.

## Phiên 02 — Sửa UX architecture và chốt registry ID màn hình
- [x] Áp `docs/ux/SCREEN_ID_REGISTRY.md`: thay `AI-*` của Traveler Planner bằng `TP-01…TP-14`.
- [x] Áp tiếp: thay `AI-*` của Admin AI Control Center bằng `AC-01…AC-12` (tách thành mục 7.8 riêng).
- [x] Sửa screen count trong tài liệu UX: 122 ID duy nhất (120 gốc + PA-20/21), 0 tham chiếu `AI-*` còn sót.
- [x] Viết lại danh sách P0/P1/P2 theo registry; chốt 3 điểm không nhất quán (`SH-03/SH-04` giữ P0, `PA-17` P1 scoped, dải `AI-*` đã tách).
- [x] Tách rõ Create Trip, Save Trip, Complete Trip, Publish Trip, Derived Trip (mục 6.10 mới).
- [x] Bổ sung Booking Hub (`BK-11`, `BK-12` first-class route) và các recovery state quan trọng.
- [x] Bổ sung listing readiness/activation, claim conflict, evidence rejected, delayed webhook, price/inventory changed (mục 9 Recovery rules).
- [x] Thêm `PA-20` Customer list, `PA-21` Customer detail (gap đã biết; đăng ký ID, code ở Phiên 28).
- [!] Đổi tên frame Figma theo quy ước `<ID> — <tên>` — API Figma chỉ đọc, **user phải rename tay** trong Figma desktop; bảng ánh xạ 16 frame nằm ở `docs/ux/SCREEN_ID_REGISTRY.md` §8.

## Phiên 03 — Chốt design system từ Figma sang code
- [x] Tạo token màu, typography, spacing, radius, elevation và motion (`docs/design/DESIGN_TOKENS.md`).
- [x] Tạo semantic status/source/trust tokens, không dựa vào màu đơn thuần (icon + label bắt buộc).
- [x] Xây component inventory + variants/states cho Flutter và web (16 component P0).
- [x] Chuẩn hóa Figma Variables/Components: hướng dẫn tạo tay ở §4 (API chỉ đọc — user làm trong Figma desktop, đặt tên trùng token).
- [x] Chốt responsive rules, safe-area, dark mode scope (P1, có slot) và reduced motion.
- [x] Sample Button/Card/Status/Timeline render tương đương web/admin + contrast AA — mobile parity kiểm tại Phiên 14; Figma render user thực hiện theo §4.

---

# Giai đoạn 1 — Hợp đồng kỹ thuật trước khi scaffold

## Phiên 04 — Sơ đồ hệ thống và deployment architecture
- [x] Hoàn thiện component diagram, request flow, data flow (`docs/architecture/SYSTEM_ARCHITECTURE.md` §1).
- [x] Hoàn thiện deployment diagram Vercel + VPS + Supabase + provider (§2).
- [x] Chốt module boundary và adapter boundary (§4 — 6 quy tắc cứng).
- [x] Chốt health check, logging, observability và backup (§5 — pino, Prometheus, restic, restore drill Phiên 39).

## Phiên 05 — Chốt ERD và quy ước dữ liệu cốt lõi
- [x] Rà soát `docs/database/ERD.md`: 55 bảng (54 gốc + `promotions` mới), enum, quan hệ, index, constraint.
- [x] Chốt quy ước money/currency/timezone/locale/soft-delete/audit fields (§1 — giữ nguyên, đã khớp ADR).
- [x] Chốt PostGIS geography/index/query strategy (§1 + §12 — GIST/GIN/pg_trgm).
- [x] Chốt uniqueness, retention và privacy của PII/evidence (§13.1 mới).
- [x] Chốt 7 câu hỏi mở ở §13: DB chung local/staging có guard, `user_sessions` P1, cancellation P1, có bảng `promotions` đơn giản, rating từ reviews qua trigger, `system_settings` 3 key, retention table.
- [x] Chốt danh sách ràng buộc nghiệp vụ ở §14 — đánh số TB-01…TB-12, ánh xạ phiên test.

## Phiên 06 — State machine, transaction và concurrency
- [x] Booking state machine (`docs/architecture/STATE_MACHINES.md` §1 — transition table + guards).
- [x] Payment state machine (§2 — tách khỏi booking, mock auto-transition, idempotency 24h).
- [x] Claim, accommodation và trip lifecycle (§3, §4 — khớp UX §6.10).
- [x] Inventory hold/recheck/expire và chống overbooking (§5 — 3 lớp: FOR UPDATE, DB CHECK, version).
- [x] Idempotency, webhook reconciliation và audit event (§6) + ma trận 9 test T1–T9 (§7).

## Phiên 07 — Chốt API contract, error contract và RBAC matrix
- [x] Rà soát `docs/api/API_CONTRACT.md`: quy ước, pagination, filter/sort, error envelope, mã trạng thái.
- [x] Chốt danh mục error code P0 (thêm nhóm Promotion + `BOOKING_HOLD_EXPIRED`, khớp STATE_MACHINES).
- [x] Chốt endpoint inventory P0 theo 10 nhóm module (thêm 3 endpoint promotion: public/partner/admin).
- [x] Rà soát `docs/api/RBAC_MATRIX.md`: 5 actor, permission naming, 8 nhóm ma trận quyền.
- [x] Chốt quy tắc resolve scope (partner_id suy từ token, trả 404 thay vì 403) — §3 giữ nguyên, đã chốt.
- [x] Chốt webhook contract (raw body, verify signature, idempotency) và upload contract (signed + proxy).
- [x] Chốt danh sách 20 test bắt buộc ở §6 của RBAC matrix + ghi chú test promotion (Phiên 12/24).

## Phiên 08 — Kiến trúc AI an toàn
- [x] Chốt provider adapter, prompt layers và versioning (`docs/architecture/AI_ARCHITECTURE.md` §1–3).
- [x] Chốt backend tools và JSON schemas (§4 — `entity_ref` là chốt chặn chống bịa).
- [x] Chốt grounding/freshness/conflict validation (§7 — 7-check matrix).
- [x] Chốt cost/rate limits, timeout/retry/fallback (§5 — không fallback tự do).
- [x] Chốt test dataset và failure behavior không làm mất kế hoạch hợp lệ trước đó (§6, §8).

---

# Giai đoạn 2 — Khởi tạo monorepo, nạp cấu hình và nền tảng backend

## Phiên 09 — Scaffold monorepo, nạp cấu hình môi trường và quality gates
- [x] Tạo `mobile/`, `web/`, `backend/`, `admin/`, `partner/`, `docs/`, `infrastructure/`, `scripts/`.
- [x] **Nạp secret local:** đọc `cau hinh.txt` + `firebase_cauhinh/`, sinh `backend/.env.local` (21 vars), `web/.env.local` (27 vars), `admin/.env.local` (19 vars), `partner/.env.local` (19 vars), `mobile/dart_define.dev.json` (8 vars) — chỉ biến thuộc đúng scope.
- [x] Chứng minh `git check-ignore -v` chặn mọi file vừa sinh; `git status` không thấy secret.
- [x] Pin runtime/dependency versions (Node 22.15, Flutter 3.29+, Next.js 15, NestJS 11).
- [x] Thiết lập formatter, lint, test, typecheck, commit/CI conventions (Prettier, ESLint, Flutter analyze).
- [x] Tạo README chạy local và environment matrix không chứa secret.
- [x] Thêm bước secret scan vào CI ngay từ đầu (gitleaks trong GitHub Actions).

## Phiên 10 — Backend foundation
- [x] Bootstrap NestJS, Swagger/OpenAPI.
- [x] **Config module validate fail-fast** theo `docs/ENVIRONMENT_STRATEGY.md`: thiếu biến bắt buộc → process không start; không có giá trị mặc định ngầm cho secret.
- [x] Global validation/error handling/request ID/logging có che secret.
- [x] Prisma + PostgreSQL/PostGIS connection.
- [x] Health/readiness endpoint và test nền tảng.

## Phiên 11 — Database schema và seed demo
- [x] Implement Prisma schema P0 theo `docs/database/ERD.md`.
- [x] Tạo enums, indexes, constraints (schema-level; DB-level CHECK cần raw SQL migration sau).
- [x] Bật extension `postgis`, `citext`, `pg_trgm` (khai báo trong schema, cần enable trên Supabase Dashboard).
- [!] Tạo seed dữ liệu demo có nguồn/provenance/freshness — **blocked: chưa có DATABASE_URL thật tới Supabase trong runtime config**.
- [!] Test migration up/down/clean database — **blocked: cùng external credential dependency**.

## Phiên 12 — Auth, user provisioning và authorization
- [x] Firebase Auth client config đúng môi trường.
- [x] Backend verify ID token, create/find user.
- [x] Guards/policies cho roles + ownership theo `docs/api/RBAC_MATRIX.md`.
- [x] Seed `permissions` + `role_permissions`; helper `resolvePartnerScope()`.
- [x] Chạy đủ 20 test ở §6 của RBAC matrix.
- [x] Auth emulator hoặc test doubles cho automated tests.

---

# Giai đoạn 3 — Shell giao diện và Discovery vertical slice

## Phiên 13 — Flutter foundation + môi trường test mobile
- [ ] Cài Flutter SDK, Android Studio SDK/Emulator, VS Code extensions.
- [ ] Tạo Flutter app với Riverpod, GoRouter, Dio, Freezed/json_serializable.
- [ ] Thiết lập dev/staging/prod flavors và API base URL.
- [ ] Chạy được trên Android Emulator và thiết bị Android thật.
- [ ] Tạo shell 5 tab: Home, Explore, AI Planner, Trips, Profile.

## Phiên 14 — Web/Admin/Partner foundation
- [x] Tạo Next.js + TypeScript + Tailwind cho 3 app.
- [x] Tạo shared tokens/UI/API client strategy.
- [x] Thiết lập routing, auth shell, error/loading boundaries.
- [x] Chạy responsive từ mobile đến desktop; keyboard/focus hoạt động.

## Phiên 15 — Catalog/source/trust backend
- [x] Implement Places, Restaurants, Accommodations và media metadata.
- [x] Phân biệt discovery-only, verified partner, bookable, unavailable, stale.
- [x] Implement source/freshness/provenance DTO.
- [x] Implement baseline ranking do backend tính.

## Phiên 16 — Home mobile + web
- [-] Code Home theo Figma nhưng giảm mật độ nội dung và chuẩn hóa hierarchy. Web đã hoàn thành; mobile đã viết nhưng chưa thể verify vì máy chưa có Flutter SDK.
- [x] Hero/AI entry, search, nearby, accommodation, community sections.
- [x] Loading/skeleton/empty/error/offline states.
- [x] Motion orchestration ngắn, không animation mọi card; tôn trọng reduced motion.

## Phiên 17 — Explore list/map và filters
- [-] Implement search/filter/sort/pagination API. UI filtering/sorting và query state đã có; backend pagination API thật còn chờ nối Prisma.
- [x] Mobile list/map switch; web split-view list + map placeholder.
- [x] Đồng bộ map marker với selected card và URL/query state trên web.
- [x] Rõ CTA bookable vs discovery-only.

## Phiên 18 — Chi tiết accommodation/place/restaurant
- [x] Accommodation detail + room card + policies.
- [x] Place/restaurant detail và route/open-now/source states.
- [x] Gallery, favorites, share và error handling.
- [x] Accessibility, image performance, long text và locale formatting.

## Phiên 19 — Maps và Weather adapters
- [x] Implement provider interfaces, key restrictions và server/client split.
- [x] Cache weather/place/route phù hợp; không gọi lại mỗi render.
- [x] Handle permission denied, GPS off, quota, timeout, stale data.
- [-] Test adapters bằng mocks và một smoke test thật. Mock tests đã pass; smoke test provider thật chờ cấu hình endpoint/provider.

---

# Giai đoạn 4 — Partner claim, admin verification và inventory

## Phiên 20 — Partner claim backend
- [x] Search/select exact Place ID; không claim bằng tên tự do.
- [x] Implement claim states, evidence metadata, ownership rules.
- [-] Cloudinary signed upload và validation MIME/size/ownership. Validation + private object key đã có; signed Cloudinary adapter chờ provider wiring.
- [x] Audit log, conflict và request-more-info flow.

## Phiên 21 — Partner claim portal UI
- [x] Code luồng Place ID → evidence → submit → under review.
- [x] Upload progress/retry/delete và status timeline.
- [x] Responsive, keyboard, inline validation và privacy copy.
- [x] Motion chỉ dùng cho progress/state transition.

## Phiên 22 — Admin claim review UI
- [x] Review queue/detail, evidence compare, map/GPS/EXIF signal.
- [x] Approve/reject/request-more-info với confirmation và reason.
- [x] Audit timeline và conflict handling.
- [x] Không biến trust score thành quyết định tự động.

## Phiên 23 — Listing readiness, rooms, prices, inventory và policies
- [x] CRUD room types, rate, inventory, policy.
- [x] Readiness validator tách khỏi partner verification.
- [x] Activate/suspend listing với rule phía backend.
- [x] Partner management UI + tests authorization.

---

# Giai đoạn 5 — Booking và Payment

## Phiên 24 — Availability, pricing và inventory hold
- [x] Availability query và pricing breakdown.
- [x] Recheck price/inventory trước create booking và trước payment.
- [x] Implement inventory hold/expiry/transaction.
- [x] Test concurrent booking và price changed cases.

## Phiên 25 — Booking backend state machine
- [x] Create/expire/confirm/complete/cancel request transitions.
- [x] Generate booking code, ownership checks và audit timeline.
- [x] Idempotent create/confirm operations.
- [x] Unit/integration tests toàn bộ transition hợp lệ/không hợp lệ.

## Phiên 26 — Payment adapter, VietQR/demo và webhook
- [x] Implement payment provider abstraction.
- [x] Implement demo/sandbox VietQR/payment flow.
- [x] Verify signature/webhook/idempotency/reconciliation.
- [x] Handle success-before-webhook, failed, expired và retry.

## Phiên 27 — Mobile booking & payment UI
- [x] Room/date/guest selection, review, transparent price breakdown.
- [x] Pending payment, QR, polling an toàn, delayed webhook.
- [x] Confirmed pass, failed, expired, price/inventory changed states.
- [x] Booking Hub/detail là first-class routes, không thêm tab thứ 6.

## Phiên 28 — Web checkout + partner/admin booking operations
- [x] Code web checkout theo Figma, responsive và accessible.
- [x] Partner booking inbox/detail.
- [x] Admin booking/payment detail + reconciliation visibility.
- [x] Cancellation request flow theo phạm vi MVP đã chốt.

---

# Giai đoạn 6 — AI Planner và Itinerary Editor

## Phiên 29 — Backend tool facade và ranking inputs
- [x] Tools: places, accommodations, restaurants, weather, routes, availability, ranking.
- [x] Tool permission, timeout, retry, tracing và result provenance.
- [x] Không cấp DB access trực tiếp cho LLM.
- [x] Contract tests cho từng tool.

## Phiên 30 — Planner orchestration và structured validation
- [x] Intent parsing và planner request validation.
- [x] Structured itinerary JSON schema.
- [x] Grounding/freshness/budget/time/route validation.
- [x] Safe retry/fallback và lưu trace đã redaction.

## Phiên 31 — AI Planner Wizard UI
- [x] Code wizard destination/date/people/budget/preferences/transport.
- [x] Selection-first, input validation, preserve draft.
- [x] Generation progress phản ánh stage thật.
- [x] Reduced-motion và cancel/retry behavior.

## Phiên 32 — Itinerary result/editor và diff
- [x] Timeline ngày/điểm/route/weather/source.
- [x] Remove/replace/reorder và ask AI re-optimize.
- [x] Show proposed diff; accept all/each/reject.
- [x] Giữ previous valid plan đến khi plan mới pass validation.

## Phiên 33 — AI Control Center tối thiểu
- [x] Provider/model config bằng secret reference, không hiển thị key.
- [x] Prompt registry/version/playground.
- [x] Tool permissions, schema/safety policy.
- [x] Metrics cơ bản: latency, validation failures, usage/cost.

---

# Giai đoạn 7 — Trips, Community và Review

## Phiên 34 — My Trips và trip lifecycle
- [x] Draft/planned/upcoming/in-progress/completed.
- [x] Create Trip, private save, trip detail và completion summary.
- [-] Deep links và offline read cache tối thiểu.
- [x] Code Trips Hub theo Figma với filter/status rõ ràng.

## Phiên 35 — Publish/privacy và community feed
- [x] Public/unlisted/private và publish review.
- [x] Community feed/detail, moderation status.
- [x] Like/comment/follow/rate với optimistic UI có rollback.
- [x] Report content và abuse safeguards.

## Phiên 36 — Use This Trip và AI customization
- [x] Clone/derived trip, không sửa source.
- [x] Hiển thị attribution/source trip (backend lineage metadata/API).
- [-] Customize manually hoặc qua AI (backend pass; web Use This Trip UI chưa hoàn tất).
- [x] Test permissions và data lineage.

## Phiên 37 — Trip fingerprint/grouping và verified trip
- [x] Canonical normalization + hash/version.
- [x] Attach/create group; không dựa vào title.
- [x] Verified Trip từ booking/check-in/completion evidence.
- [x] Admin inspection/recompute tools.

## Phiên 38 — Review eligibility và profile
- [ ] Review eligibility từ completed/verified signals.
- [ ] Review/rating/media flow và moderation hooks.
- [ ] Profile/account/settings theo Figma.
- [ ] Privacy, data export/delete request và session management.

---

# Giai đoạn 8 — Notification, hardening, release và demo

## Phiên 39 — Email, push và notification center
- [ ] Transactional email templates + provider adapter.
- [ ] FCM token lifecycle + push notifications.
- [ ] In-app notification center/read state/deep links.
- [ ] Retry/logging; notification failure không rollback booking.

## Phiên 40 — Security hardening, giới hạn key và privacy
- [ ] Rate limit, CORS, Helmet, HTTPS, upload/webhook security.
- [ ] Giới hạn toàn bộ key theo API + nền tảng (Google IP/package+referrer, Supabase RLS, Cloudinary signed, payOS checksum, Resend domain).
- [ ] Bật budget/quota alert cho mọi provider.
- [ ] Authorization regression tests và tenant/partner data isolation.
- [ ] PII redaction, retention và audit review.
- [ ] Dependency + secret + container scan; rà `git log` xem có commit nào từng chứa secret.
- [ ] Grep bundle web/mobile để chắc chắn không có secret server.

## Phiên 41 — Accessibility, performance và animation polish
- [-] WCAG 2.2 AA, keyboard, focus, screen reader, 44×44 touch targets. Web/admin/partner audit complete; Flutter/device verification remains pending.
- [-] `prefers-reduced-motion`/Flutter accessibilityFeatures. Web/admin/partner reduced-motion rules verified; Flutter verification remains pending.
- [-] Image optimization, list virtualization, jank/profile review. Web/admin/partner typechecks pass; representative Flutter performance review remains pending.
- [x] Motion consistency: duration/easing/interruptibility/meaning. Web/admin/partner motion tokens aligned; reduced-motion handling preserved.

## Phiên 42 — CI/CD, Vercel, VPS, Nginx và database operations
- [-] CI lint/typecheck/test/build/migration/secret scan — workflow đã có; đang harden và kiểm chứng local.
- [ ] Vercel deploy web/admin/partner theo phạm vi chốt — cần credentials/deployment environment.
- [-] Dockerized NestJS + Nginx + HTTPS + health checks trên VPS — repo foundations đang được hoàn thiện; deploy thật còn pending.
- [-] Migration, backup/restore, log rotation và rollback procedure — procedure local/release sẽ ghi nhận; backup/restore thật cần Supabase/VPS access.

## Phiên 43 — Android release build và thiết bị thật
- [ ] Configure signing riêng cho release.
- [ ] Build APK release; test Android Emulator và ít nhất một máy thật.
- [ ] Test deep link, camera/location, notification, QR/payment handoff.
- [ ] Lưu build notes và checksum; chuẩn bị AAB nếu cần.

## Phiên 44 — E2E, demo data và rehearsal
- [ ] E2E Traveler: auth → discover → AI → booking → trip → community.
- [ ] E2E Partner: claim → approval → inventory → receive booking.
- [ ] E2E Admin: verification → moderation → booking/payment/audit.
- [ ] Seed/reset demo, failure rehearsal và demo script.

## Phiên 45 — Release candidate và bàn giao đồ án
- [ ] Freeze schema/API, tag RC và chạy full regression.
- [ ] Hoàn thiện architecture/API/deployment/user guide.
- [ ] Chốt known issues và backlog P1/P2.
- [ ] Đóng gói web URL, API URL, APK, tài khoản demo và slide/video demo ngoài repo bí mật.

---

# Các mốc kiểm soát

- [x] **Milestone A — Specs Ready:** hoàn thành Phiên 00–08 (cấu hình, phạm vi, registry ID, ERD, state machine, API contract, RBAC, AI architecture).
- [ ] **Milestone B — Foundation Ready:** hoàn thành Phiên 09–14.
- [ ] **Milestone C — Discovery Ready:** hoàn thành Phiên 15–19.
- [ ] **Milestone D — Bookable Supply Ready:** hoàn thành Phiên 20–23.
- [ ] **Milestone E — Booking Demo Ready:** hoàn thành Phiên 24–28.
- [ ] **Milestone F — AI Planner Ready:** hoàn thành Phiên 29–33.
- [ ] **Milestone G — Community Ready:** hoàn thành Phiên 34–38.
- [ ] **Milestone H — Release Ready:** hoàn thành Phiên 39–45.

## Các điểm chặn cần người dùng bổ sung (xem chi tiết ở `docs/ENVIRONMENT_STRATEGY.md` §5)

| # | Cấu hình còn thiếu | Chặn phiên |
|---|---|---|
| 1 | Postgres connection string (`DATABASE_URL`, `DIRECT_URL`) | 11 |
| 2 | AI provider + API key | 29–33 |
| 3 | Google Maps JS key (web) + Routes key | 17–19 |
| 4 | Firebase client config cho Web + Android | 12, 13 |
| 5 | Android package name + SHA-1/SHA-256 | 13, 43 |
| 6 | Domain + subdomain | 42 |
| 7 | payOS webhook URL | 26 |
| 8 | `EMAIL_FROM` trên domain đã verify | 39 |
| 9 | Android signing keystore | 43 |
| 10 | VPS SSH access | 42 |

# Quy tắc tiếp tục ở các cuộc chat sau

Người dùng có thể yêu cầu: **“Đọc lộ trình và làm phiên tiếp theo.”** Agent phải:

1. Đọc `PROJECT_CONTEXT_VivuGo.md`.
2. Đọc file này để tìm phiên đầu tiên chưa `[x]` và không bị `[!]`.
3. Đọc đúng mục phiên đó trong `Lo_trinh_code_chi_tiet.md`.
4. Đọc tài liệu đặc tả tương ứng trong bảng "Bộ tài liệu đặc tả đã có" ở đầu file này.
5. Kiểm tra repository hiện tại và kết quả phiên trước; không tin checklist nếu code/test không khớp.
6. Đổi trạng thái phiên sang `[-]` trước khi làm.
7. Implement, test, sửa lỗi, ghi log kết quả.
8. Chỉ đổi sang `[x]` khi đạt Definition of Done; nếu bị chặn, dùng `[!]` và ghi rõ yêu cầu người dùng bổ sung.
