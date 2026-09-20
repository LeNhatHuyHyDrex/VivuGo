# VivuGo — Screen ID Registry (nguồn chuẩn duy nhất)

> Trạng thái: **ACCEPTED — đã áp dụng vào `docs/VivuGo_UX_ARCHITECTURE.md` ở Phiên 02 (2026-09-17)**
> Thay thế mục 7 (inventory ID) của `docs/VivuGo_UX_ARCHITECTURE.md`.
> Lý do tồn tại: file UX architecture cũ dùng prefix `AI-*` cho **hai khu vực khác nhau**, khiến
> screen count không audit được và gây nhầm lẫn khi code, test, analytics và đặt tên Figma.

---

## 1. Vấn đề đã xác định

| Vấn đề | Chi tiết |
|---|---|
| Prefix `AI` bị dùng hai lần | `AI-01`…`AI-12` vừa là Traveler AI Planner, vừa là Admin AI Control Center |
| Screen count không kiểm chứng được | File cũ công bố 120 màn hình nhưng chỉ có **108 ID duy nhất** |
| Danh sách P0 không đọc được | `AI-01…AI-11` xuất hiện trong P0 với hai nghĩa khác nhau |
| Không trace được sang Figma/route/test | Không có quy tắc ánh xạ ID → route → frame → test ID |

**Đã kiểm tra:** ngoài `AI-*`, không có prefix nào khác bị trùng. `SH`, `TR`, `BK`, `CM`, `PA`, `AD` mỗi prefix chỉ thuộc một khu vực.

---

## 2. Quy tắc đặt ID (áp dụng từ nay)

1. **Một prefix = một surface.** Không tái sử dụng prefix cho khu vực khác.
2. ID có dạng `<PREFIX>-<NN>`, hai chữ số, bắt đầu từ `01`, **không đánh số lại** khi thêm màn hình giữa dải — dùng số tiếp theo.
3. ID là **bất biến**. Màn hình bị bỏ thì đánh dấu `deprecated`, không tái sử dụng số.
4. ID xuất hiện trong: tài liệu UX, tên route, tên frame Figma, tên test, tên analytics event.
5. Thêm màn hình mới → thêm vào file này trước, rồi mới code.

### 2.1. Ánh xạ ID sang các nơi khác

| Nơi | Quy ước | Ví dụ |
|---|---|---|
| Route web | lowercase, không mang ID | `TR-10` → `/accommodations/[slug]` |
| Deep link mobile | `/` + resource | `TR-10` → `/accommodation/:id` |
| Frame Figma | `<ID> — <tên>` | `TR-10 — Accommodation Detail (Bookable)` |
| Widget/route Flutter | `snake_case` | `TR-10` → `features/accommodations/presentation/accommodation_detail_page.dart` |
| Component web | `PascalCase` | `TR-10` → `AccommodationDetailView` |
| Analytics event | `snake_case`, prefix theo khu vực | `traveler_accommodation_detail_viewed` |
| Test ID | `id` thường | `TR-10` → `accommodation_detail_root` |

---

## 3. Tám prefix chính thức

| Prefix | Khu vực | Platform | Dải | Số màn hình |
|---|---|---|---|---|
| `SH` | Shared & authentication | Mobile + Web | SH-01 … SH-10 | 10 |
| `TR` | Traveler discovery & detail | Mobile + Web | TR-01 … TR-13 | 13 |
| `TP` | **Traveler AI Planner** (thay `AI` cũ) | Mobile + Web | TP-01 … TP-14 | 14 |
| `BK` | Booking & payment | Mobile + Web | BK-01 … BK-14 | 14 |
| `CM` | Trips, community & profile | Mobile + Web | CM-01 … CM-13 | 13 |
| `PA` | Partner dashboard | Web | PA-01 … PA-21 | 21 |
| `AD` | Admin dashboard | Web | AD-01 … AD-25 | 25 |
| `AC` | **Admin AI Control Center** (thay `AI` cũ) | Web | AC-01 … AC-12 | 12 |
| | | | **Tổng** | **122** |

> **Cập nhật Phiên 02:** tổng tăng từ 120 → 122 do đăng ký thêm `PA-20` Customer list và
> `PA-21` Customer detail (gap của review). Đã xác minh `VivuGo_UX_ARCHITECTURE.md` có đúng
> 122 ID duy nhất, 0 tham chiếu `AI-*` còn sót.

### 3.1. Bảng migration bắt buộc

| ID cũ | Ngữ cảnh cũ | ID mới |
|---|---|---|
| `AI-01` … `AI-14` | Traveler AI Planner | `TP-01` … `TP-14` |
| `AI-01` … `AI-12` | Admin AI Control Center | `AC-01` … `AC-12` |

`AI-13` và `AI-14` chỉ thuộc Traveler → `TP-13`, `TP-14`.

---

## 4. Registry đầy đủ

### 4.1. `SH` — Shared & authentication (10)

| ID | Màn hình | Platform | Priority |
|---|---|---|---|
| SH-01 | App / web launch | Mobile + Web | P0 |
| SH-02 | Welcome | Mobile + Web | P0 |
| SH-03 | Onboarding preferences | Mobile | P0 |
| SH-04 | Permission explanation | Mobile | P0 |
| SH-05 | Sign in | Mobile + Web | P0 |
| SH-06 | Sign up | Mobile + Web | P0 |
| SH-07 | Verify email / identity | Mobile + Web | P1 |
| SH-08 | Reset password | Mobile + Web | P1 |
| SH-09 | Global search overlay | Mobile + Web | P0 |
| SH-10 | Notification inbox | Mobile + Web | P1 |

### 4.2. `TR` — Traveler discovery & detail (13)

| ID | Màn hình | Platform | Priority |
|---|---|---|---|
| TR-01 | Home | Mobile + Web | P0 |
| TR-02 | Explore landing | Mobile + Web | P0 |
| TR-03 | Destination results | Mobile + Web | P0 |
| TR-04 | Place results | Mobile + Web | P0 |
| TR-05 | Restaurant results | Mobile + Web | P0 |
| TR-06 | Accommodation results | Mobile + Web | P0 |
| TR-07 | Destination detail | Mobile + Web | P0 |
| TR-08 | Place detail | Mobile + Web | P0 |
| TR-09 | Restaurant detail | Mobile + Web | P0 |
| TR-10 | Accommodation detail | Mobile + Web | P0 |
| TR-11 | Map / list results | Mobile + Web | P0 |
| TR-12 | Weather detail | Mobile + Web | P1 |
| TR-13 | Discovery Score explanation | Mobile + Web | P1 |

### 4.3. `TP` — Traveler AI Planner (14) — *trước đây là `AI-01…AI-14`*

| ID | Màn hình | Platform | Priority | Figma |
|---|---|---|---|---|
| TP-01 | Planner landing | Mobile + Web | P0 | `8:5267` |
| TP-02 | Planner destination | Mobile + Web | P0 | `8:5267` |
| TP-03 | Planner dates / travelers | Mobile + Web | P0 | `8:5267` |
| TP-04 | Planner budget | Mobile + Web | P0 | `8:5267` |
| TP-05 | Planner interests | Mobile + Web | P0 | `8:5267` |
| TP-06 | Planner transport / weather | Mobile + Web | P0 | `8:5267` |
| TP-07 | Planner review constraints | Mobile + Web | P0 | `8:5267` |
| TP-08 | AI generation progress | Mobile + Web | P0 | `8:5267` |
| TP-09 | Itinerary result / editor | Mobile + Web | P0 | `8:5487` |
| TP-10 | Place replacement drawer | Mobile + Web | P0 | `8:5487` |
| TP-11 | AI re-optimization review | Mobile + Web | P0 | `8:5487` |
| TP-12 | Customize-for-me form | Mobile + Web | P1 | — |
| TP-13 | Draft trip list | Mobile | P1 | — |
| TP-14 | AI feedback | Mobile | P1 | — |

### 4.4. `BK` — Booking & payment (14)

| ID | Màn hình | Platform | Priority | Figma |
|---|---|---|---|---|
| BK-01 | Room / date / guest selector | Mobile + Web | P0 | `8:4784` |
| BK-02 | Room list | Mobile + Web | P0 | `8:4784` |
| BK-03 | Booking review | Mobile + Web | P0 | `8:7356` |
| BK-04 | Guest information | Mobile + Web | P0 | `8:7356` |
| BK-05 | Payment method | Mobile + Web | P0 | `8:4999` |
| BK-06 | Payment processing | Mobile + Web | P0 | `8:4999` |
| BK-07 | Payment pending | Mobile + Web | P0 | `8:4999` |
| BK-08 | Payment failed | Mobile + Web | P0 | `8:4999` |
| BK-09 | Payment expired | Mobile + Web | P0 | `8:4999` |
| BK-10 | Booking confirmation | Mobile + Web | P0 | `8:6462` |
| BK-11 | Booking list (Booking Hub) | Mobile + Web | P0 | — |
| BK-12 | Booking detail | Mobile + Web | P0 | `8:6462` |
| BK-13 | Cancellation request | Mobile + Web | P1 | — |
| BK-14 | Cancellation result | Mobile + Web | P1 | — |

> **Ghi chú quan trọng:** `BK-11` và `BK-12` là **first-class route** (`/bookings`, `/bookings/:id`).
> Booking **không** phải tab thứ 6 của mobile — mobile giữ đúng 5 tab. Booking Hub truy cập từ
> Profile, xác nhận booking và thông báo.

### 4.5. `CM` — Trips, community & profile (13)

| ID | Màn hình | Platform | Priority | Figma |
|---|---|---|---|---|
| CM-01 | Trips hub | Mobile + Web | P0 | `8:7085` |
| CM-02 | Saved trips list | Mobile + Web | P0 | `8:7085` |
| CM-03 | Trip detail | Mobile + Web | P0 | `8:7085` |
| CM-04 | Use This Trip confirmation | Mobile + Web | P0 | `8:6208` |
| CM-05 | Derived trip editor | Mobile + Web | P0 | `8:6208` |
| CM-06 | Community feed | Mobile + Web | P1 | `8:6208` |
| CM-07 | Comment composer | Mobile + Web | P1 | — |
| CM-08 | Review / rating composer | Mobile + Web | P1 | — |
| CM-09 | Followers / following | Mobile + Web | P2 | — |
| CM-10 | Favorites hub | Mobile + Web | P0 | — |
| CM-11 | Profile | Mobile + Web | P0 | `8:7754` |
| CM-12 | Profile editor | Mobile + Web | P1 | `8:7754` |
| CM-13 | Settings | Mobile + Web | P1 | `8:7754` |

### 4.6. `PA` — Partner dashboard (19)

| ID | Màn hình | Priority | Figma |
|---|---|---|---|
| PA-01 | Partner entry | P0 | `8:5822` |
| PA-02 | Partner overview | P0 | `8:5822` |
| PA-03 | Find existing place | P0 | `8:5822` |
| PA-04 | Select Place ID | P0 | `8:5822` |
| PA-05 | Claim form | P0 | `8:5822` |
| PA-06 | Evidence upload | P0 | `8:5822` |
| PA-07 | Claim review / submit | P0 | `8:5822` |
| PA-08 | Verification status | P0 | `8:5822` |
| PA-09 | Accommodation profile editor | P0 | `8:5822` |
| PA-10 | Media manager | P1 | — |
| PA-11 | Rooms manager | P0 | — |
| PA-12 | Inventory calendar | P0 | — |
| PA-13 | Price calendar | P0 | — |
| PA-14 | Partner bookings | P0 | — |
| PA-15 | Partner booking detail | P0 | — |
| PA-16 | Partner reviews | P1 | — |
| PA-17 | Promotions (scoped: chỉ áp dụng promotion có sẵn) | P1 (xem §6) | — |
| PA-18 | Policies | P0 | — |
| PA-19 | Partner profile / settings | P1 | — |
| PA-20 | Customer list | P1 | — |
| PA-21 | Customer detail | P1 | — |

> **PA-20/PA-21** đã được đăng ký chính thức ở Phiên 02 (gap của review — partner cần xem khách
> theo property của mình). ID giữ chỗ ngay từ bây giờ; triển khai code ở **Phiên 28**.

### 4.7. `AD` — Admin dashboard (25)

| ID | Màn hình | Priority | Figma |
|---|---|---|---|
| AD-01 | Admin sign in | P0 | — |
| AD-02 | Admin overview | P0 | — |
| AD-03 | Users | P0 | — |
| AD-04 | User detail | P0 | — |
| AD-05 | Roles and permissions | P1 | — |
| AD-06 | Partners | P0 | — |
| AD-07 | Claims queue | P0 | `8:6680` |
| AD-08 | Claim review | P0 | `8:6680` |
| AD-09 | Places catalog | P1 | — |
| AD-10 | Restaurants catalog | P1 | — |
| AD-11 | Accommodation catalog | P0 | — |
| AD-12 | Rooms / inventory admin | P1 | — |
| AD-13 | Bookings admin | P0 | — |
| AD-14 | Booking detail admin | P0 | — |
| AD-15 | Payments admin | P0 | — |
| AD-16 | Trips admin | P1 | — |
| AD-17 | Community moderation | P1 | — |
| AD-18 | Reviews moderation | P1 | — |
| AD-19 | Media / content admin | P1 | — |
| AD-20 | Notifications admin | P1 | — |
| AD-21 | Email admin | P1 | — |
| AD-22 | Integrations | P0 | — |
| AD-23 | Analytics | P1 | — |
| AD-24 | System settings | P1 | — |
| AD-25 | Audit logs | P0 | — |

### 4.8. `AC` — Admin AI Control Center (12) — *trước đây là `AI-01…AI-12`*

| ID | Màn hình | Priority |
|---|---|---|
| AC-01 | AI overview | P0 |
| AC-02 | Provider registry | P0 |
| AC-03 | Provider form | P0 |
| AC-04 | Model registry | P1 |
| AC-05 | Prompt registry | P0 |
| AC-06 | Prompt editor | P0 |
| AC-07 | Prompt diff / review | P1 |
| AC-08 | AI playground | P0 |
| AC-09 | Tools / grounding | P0 |
| AC-10 | Safety policies | P0 |
| AC-11 | Versions / rollout | P1 |
| AC-12 | AI observability | P1 |

---

## 5. Tổng hợp theo priority

| Priority | Số màn hình | Ghi chú |
|---|---:|---|
| P0 | 82 | vertical slice của đồ án |
| P1 | 38 | làm sau khi P0 ổn định (gồm PA-20/21) |
| P2 | 1 | `CM-09` |
| Không gắn ID | — | advanced promotion engine, advanced analytics, trip-group discovery UI, AI release governance, provider failover, offline itinerary, multi-region ops |

> Con số P0 (82) lớn hơn khuyến nghị "một vertical slice" của review. **Đã chốt ở Phiên 02:**
> chọn **P0 lõi** cho demo theo danh sách dưới đây, phần P0 còn lại đẩy sang P1 nếu tiến độ chậm:
> `SH-01/02/03/04/05/06/09`, `TR-01…TR-11`, `TP-01…TP-11`, `BK-01…BK-12`,
> `CM-01…CM-05/10/11`, `PA-01…PA-09/11…PA-15/18`, `AD-01…AD-04/06/07/08/11/13/14/15/22/25`,
> `AC-01/02/03/05/06/08/09/10`.

---

## 6. Ba điểm không nhất quán — đã chốt ở Phiên 02

| # | Vấn đề | Quyết định | Trạng thái |
|---|---|---|---|
| 1 | `SH-03`, `SH-04` có cột Priority = P0 nhưng danh sách P0 mục 10.1 của file cũ không liệt kê | Giữ **P0** — first-run experience, thiếu thì app trông chưa hoàn chỉnh khi demo. Đã thêm vào P0 list của UX doc | ✅ chốt |
| 2 | `PA-17 Promotions`: cột Priority = P2, nhưng mục 10.2 xếp "promotions basics" vào P1 | Đặt **P1** nhưng scope giới hạn: chỉ hiển thị/áp dụng promotion có sẵn, **không** có engine tạo khuyến mãi phức tạp. Goal đổi thành "Apply available promotion" | ✅ chốt |
| 3 | Danh sách P0 của file cũ viết theo dải `AI-*` mơ hồ | Đã xử lý bằng cách tách `TP-*` / `AC-*`; UX doc cập nhật đủ 122 ID duy nhất | ✅ chốt |

---

## 7. Việc áp dụng registry (cập nhật Phiên 02)

- [x] Cập nhật `docs/VivuGo_UX_ARCHITECTURE.md`: thay prefix `AI` bằng `TP`/`AC`, sửa screen count
  thành 122 ID duy nhất, sửa danh sách P0 (thêm SH-03/04, tách TP/AC), bổ sung trip lifecycle (§6.10),
  Booking Hub recovery states, partner/admin recovery rules, PA-20/21.
- [x] Chốt 3 điểm không nhất quán (§6).
- [ ] Đổi tên frame Figma theo `<ID> — <tên>` — **cần user làm thủ công trong Figma desktop**
  (API Figma chỉ đọc, không rename được). Xem phụ lục §8.
- [ ] Tạo route/screen tương ứng trong Flutter GoRouter và Next.js App Router — làm ở các phiên
  scaffold/UI (Phiên 14+, 17+, 21+).
- [ ] Sinh hằng số ID dùng chung (`shared/analytics/screen_ids.dart` và `lib/analytics/screen-ids.ts`)
  — làm ở Phiên 14 (mobile foundation) và Phiên 17 (web foundation).
- [ ] Mọi test E2E đặt tên theo ID màn hình — quy tắc có hiệu lực từ Phiên 12.
- [x] Từ nay, màn hình mới phải được thêm vào file này **trước** khi code.

---

## 8. Phụ lục — Đổi tên frame Figma (việc của user, làm thủ công)

Figma REST API **không hỗ trợ rename** node, nên 16 frame hiện tại cần user đổi tên tay trong
Figma desktop (double-click tên frame → paste). Ánh xạ đề xuất (16 frame hiện có):

| Tên frame hiện tại | nodeId | Tên mới theo registry |
|---|---|---|
| VivuGo Mobile Home (Locked Living Atlas) | `8:3300` | `TR-01 — Mobile Home` |
| Concept B: Modern AI Travel | `8:3613` | `REF — Concept B (không gắn ID)` |
| VivuGo Desktop Home (Refined Living Atlas) | `8:3946` | `TR-01 — Desktop Home` |
| VivuGo Mobile Explore & Map Split | `8:4508` | `TR-02/TR-11 — Explore & Map` |
| VivuGo Accommodation Detail (Bookable) | `8:4784` | `TR-10/BK-01/BK-02 — Accommodation Detail` |
| VivuGo Mobile Booking & Payment State | `8:4999` | `BK-05…BK-09 — Booking & Payment` |
| VivuGo Mobile AI Planner Wizard | `8:5267` | `TP-01…TP-08 — AI Planner Wizard` |
| VivuGo Mobile AI Itinerary Editor | `8:5487` | `TP-09…TP-11 — AI Itinerary Editor` |
| VivuGo Partner Claim & Verification Portal | `8:5822` | `PA-01…PA-09 — Partner Claim & Verification` |
| VivuGo Mobile Community Trip & Use This Trip | `8:6208` | `CM-03/CM-04/CM-05 — Community Trip` |
| VivuGo Mobile Booking Confirmed & Pass | `8:6462` | `BK-10/BK-12 — Booking Confirmed & Pass` |
| VivuGo Admin Partner Claim Review & Audit | `8:6680` | `AD-07/AD-08 — Claim Review & Audit` |
| VivuGo Mobile My Trips & Itinerary Hub | `8:7085` | `CM-01/CM-02 — My Trips Hub` |
| VivuGo Web Booking & Checkout Summary | `8:7356` | `BK-03/BK-04 — Web Checkout` |
| VivuGo Mobile Profile & Account Hub | `8:7754` | `CM-11…CM-13 — Profile & Account` |
| VivuGo Web Explore & Interactive Map Split | `8:8048` | `TR-02/TR-11 — Web Explore & Map` |

> Một frame cover nhiều màn hình wizard → dùng dải ID. Frame "Concept B" là reference, không gắn
> ID màn hình thật. Sau khi rename xong, báo agent để cập nhật cột Figma trong registry.
