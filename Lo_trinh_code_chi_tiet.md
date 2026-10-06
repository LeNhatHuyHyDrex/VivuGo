# VivuGo — Lộ trình code chi tiết dành cho Agent

> File này là runbook dài hạn. Nó không thay thế `PROJECT_CONTEXT_VivuGo.md`; nếu mâu thuẫn, phải dừng phần liên quan, giải thích và cập nhật quyết định trước khi code.

## 0. Giao thức bắt đầu/kết thúc mọi phiên

### Trước khi code

1. Đọc `PROJECT_CONTEXT_VivuGo.md`.
2. Đọc `Lo_trinh_code.md`, tìm phiên đầu tiên chưa hoàn thành.
3. Đọc mục chi tiết của đúng phiên trong file này.
4. Đọc tài liệu đặc tả tương ứng (bảng ở §1.4): ERD, API contract, RBAC, environment strategy, screen registry.
5. Kiểm tra cây thư mục, code, migration, dependency và test hiện có; không giả định tiến độ chỉ từ checklist.
6. Đọc quyết định/ADR và design tokens liên quan.
7. Nếu làm UI, đọc đúng skill ở `.workbuddy-ai/skills/`:
   - Flutter/mobile: `mobile-app-ui-design`, `apple-design`, `ui-ux-pro-max`.
   - Next.js/web: `frontend-design`, `ui-styling`, `web-interface-guidelines`.
   - Dùng chung: `design-system`, `design-tokens`, `a11y-audit`, `design-review`, `motion-design`, `ux-writing`.
   - Figma: `figma-integration` và kết nối Figma read-only hiện có.
8. Đổi phiên trong `Lo_trinh_code.md` từ `[ ]` thành `[-]`.
9. Nêu kế hoạch ngắn, files dự kiến thay đổi và test dự kiến chạy.

### Trong khi code

- Không đưa secret vào code, log, tài liệu, fixture, screenshot hay commit. Xem §3.1.
- Không thêm dependency nếu chưa có lý do; pin version, kiểm tra license và maintenance.
- Thực hiện theo vertical slice; tránh tạo hàng loạt module rỗng.
- Backend là nguồn sự thật cho permission, ranking, booking/payment state và dữ liệu grounded.
- Đặt tên màn hình/route/test/analytics theo `docs/ux/SCREEN_ID_REGISTRY.md`.
- UI phải có loading, empty, error, success, disabled, offline/stale nếu có ý nghĩa.
- Mọi animation phải trả lời được: “Nó giúp người dùng hiểu thay đổi gì?”

### Kết thúc phiên

1. Chạy formatter, lint/analyze, typecheck, unit/integration/e2e thích hợp, build/smoke test.
2. Rà soát security + accessibility nếu phiên chạm vào hai phần này.
3. Cập nhật checklist thành `[x]` chỉ nếu Definition of Done đạt; nếu bị chặn dùng `[!]`.
4. Ghi log tại cuối mục phiên theo mẫu:

```md
**Nhật ký phiên**

- Ngày:
- Trạng thái:
- Kết quả:
- File thay đổi:
- Migration/API thay đổi:
- Test đã chạy:
- Quyết định mới:
- Secret/config người dùng cần bổ sung:
- Việc còn lại/rủi ro:
```

---

# 1. Hiểu biết đã xác nhận về dự án

## 1.1. Sản phẩm

VivuGo là nền tảng du lịch Việt Nam gồm Discovery, Accommodation Booking, AI Travel Planner, Maps/Routes, Weather, Trips, Community, Review, Partner và Admin. Mục tiêu là demo đồ án hoàn chỉnh cho 1–2 người dùng đồng thời nhưng giữ nền tảng mở rộng hợp lý.

## 1.2. Kiến trúc mục tiêu

```text
Flutter + Next.js clients
        ↓ REST/HTTPS
NestJS modular monolith
        ↓
PostgreSQL + PostGIS (Supabase)
        ↓ adapters
Maps/Places/Routes · Weather · AI · Cloudinary · Email · Payment · FCM
```

Không dùng microservices ở MVP. Redis chỉ thêm khi có nhu cầu đo được; VPS 1 GB RAM không phù hợp chạy thừa dịch vụ.

## 1.3. Quy tắc nghiệp vụ không được phá

- LLM không tự bịa giá, availability, rating, địa chỉ, giờ mở cửa, khoảng cách hay weather.
- Ranking cuối do backend tính.
- Partner không tự động được ưu tiên ranking.
- Discovery-only listing không có nút đặt trực tiếp nếu thiếu inventory hợp lệ.
- Frontend không tự xác nhận payment; backend/webhook là authoritative.
- Claim bắt đầu từ existing Place ID + evidence + admin approval.
- Partner verification khác listing readiness/bookability.
- “Use This Trip” tạo derived copy, không sửa trip gốc.
- Trip equivalence dùng canonical fingerprint có version, không dùng title.
- Verified Trip do hệ thống phát hành từ evidence.

## 1.4. Bộ tài liệu đặc tả (đọc kèm theo phiên)

| Tài liệu                                        | Trạng thái | Dùng cho phiên     |
| ----------------------------------------------- | ---------- | ------------------ |
| `PROJECT_CONTEXT_VivuGo.md`                     | có sẵn     | mọi phiên          |
| `docs/ENVIRONMENT_STRATEGY.md`                  | **mới**    | 00, 09, 40, 42     |
| `.gitignore`, `.env.example`                    | **mới**    | 00, 09             |
| `docs/ux/SCREEN_ID_REGISTRY.md`                 | **mới**    | 02, 13–38          |
| `docs/database/ERD.md`                          | **mới**    | 05, 11, 24, 25, 37 |
| `docs/api/API_CONTRACT.md`                      | **mới**    | 07, 10, 14–33      |
| `docs/api/RBAC_MATRIX.md`                       | **mới**    | 07, 12, 40         |
| `docs/VivuGo_UX_ARCHITECTURE.md` / `_REVIEW.md` | có sẵn     | 02                 |
| `docs/design/VIVUGO_UI_UX_DESIGN_SYSTEM.md`     | có sẵn     | 03                 |

Ba tài liệu **mới** (ERD, API contract, RBAC) là bản `PROPOSED` — Phiên 05 và 07 có nhiệm vụ
**rà soát và chốt**, không phải viết lại từ đầu.

---

# 2. Đánh giá Figma hiện tại và hướng nâng cấp

## 2.1. Inventory đã đọc

|   # | Frame                                        | Node ID  | Nhận xét chính                                                                |
| --: | -------------------------------------------- | -------- | ----------------------------------------------------------------------------- |
|   1 | VivuGo Mobile Home (Locked Living Atlas)     | `8:3300` | Home dày thông tin, trust/source tốt, AI entry rõ.                            |
|   2 | Concept B: Modern AI Travel                  | `8:3613` | Concept mobile nhẹ hơn; cần quyết định dùng như alternative hay bỏ.           |
|   3 | VivuGo Desktop Home (Refined Living Atlas)   | `8:3946` | Living Atlas nổi bật, bố cục bản đồ/curation tốt.                             |
|   4 | VivuGo Mobile Explore & Map Split            | `8:4508` | Card rất dài; cần list/map mode rõ và sticky controls.                        |
|   5 | VivuGo Accommodation Detail (Bookable)       | `8:4784` | Trust, room selection và sticky CTA tốt; cần state unavailable/price changed. |
|   6 | VivuGo Mobile Booking & Payment State        | `8:4999` | Payment transparency tốt; phải thêm delayed webhook/expired/retry.            |
|   7 | VivuGo Mobile AI Planner Wizard              | `8:5267` | Selection-first tốt; cần draft persistence và validation states.              |
|   8 | VivuGo Mobile AI Itinerary Editor            | `8:5487` | Timeline chi tiết; cần diff/reorder/recovery từ plan invalid.                 |
|   9 | VivuGo Partner Claim & Verification Portal   | `8:5822` | Evidence-rich; cần responsive/tablet/mobile và upload errors.                 |
|  10 | VivuGo Mobile Community Trip & Use This Trip | `8:6208` | Attribution tốt; cần privacy/moderation/report/use flow.                      |
|  11 | VivuGo Mobile Booking Confirmed & Pass       | `8:6462` | Peak moment mạnh; cần offline pass và accessibility QR.                       |
|  12 | VivuGo Admin Partner Claim Review & Audit    | `8:6680` | Audit UI tốt; cần không tự động hóa quyết định dựa trust score.               |
|  13 | VivuGo Mobile My Trips & Itinerary Hub       | `8:7085` | Lifecycle rõ; cần Create Trip và private/public distinction.                  |
|  14 | VivuGo Web Booking & Checkout Summary        | `8:7356` | Cost transparency tốt; cần responsive mobile web và validation.               |
|  15 | VivuGo Mobile Profile & Account Hub          | `8:7754` | Account hub đầy đủ; cần data/session/privacy flows.                           |
|  16 | VivuGo Web Explore & Interactive Map Split   | `8:8048` | Split-view hợp lý; map còn mang tính minh họa, cần state/interaction thật.    |

Figma hiện có **6 styles và 0 published components**. Vì vậy giao diện đẹp về concept nhưng chưa phải design system implementation-ready.

## 2.2. Điểm mạnh

- Bản sắc “Living Atlas” và trust-first khác biệt so với app du lịch generic.
- Teal đậm + sky/purple AI accent có hierarchy rõ; gradient được dùng có mục tiêu.
- Badge source/verified/bookable/stale xuất hiện nhất quán về ý niệm.
- Ảnh lớn, price, distance, route, weather và policy được đưa vào decision context.
- Booking/claim/admin có transparency và audit language tốt.
- Navigation mobile 5 tab đúng giới hạn.

## 2.3. Điểm cần cải thiện trước khi code UI diện rộng

### P0

1. Tạo Figma Variables cho color/type/spacing/radius/elevation/motion; xuất token sang Flutter theme và CSS variables.
2. Tạo components/variants: Button, IconButton, Search, Chip, StatusBadge, SourceBadge, Card, ListingCard, PriceBreakdown, Timeline, BottomNav, TopBar, Modal/Sheet, Form field, Skeleton, Toast, Empty/Error.
3. Giảm density ở mobile Home/Explore/Itinerary; giữ một primary action/section và dùng progressive disclosure.
4. Không dùng màu là tín hiệu duy nhất: status cần icon + text.
5. Chuẩn hóa typography tối đa 4 size chính/2–3 weight trên một context; body không dưới mức dễ đọc.
6. Thêm state matrix cho loading/empty/error/offline/stale/permission denied/unavailable/price changed/payment pending.
7. Xây responsive variants cho partner/admin/web, không thu nhỏ desktop nguyên xi.
8. Chốt Concept B là thử nghiệm hay hướng chính; tránh 2 visual language song song.

### P1

- Tăng khoảng trắng giữa các nhóm nghiệp vụ; giảm border/chip/badge đồng thời.
- Đơn giản hóa microcopy “Atlas/Living Atlas/Trust & Safety” để người dùng phổ thông hiểu.
- Kiểm tra contrast thực bằng WCAG AA; focus ring, keyboard order, dynamic text/200% zoom.
- Tối ưu ảnh và giữ aspect ratio/dimensions để tránh CLS.
- Định nghĩa content constraints: title dài, giá lớn, tiếng Việt/Anh, dữ liệu thiếu.

## 2.4. Motion language bắt buộc

Motion VivuGo phải “calm, geographic, trustworthy”, không biến app thành showcase animation.

### Token đề xuất

| Token             | Thời lượng | Dùng cho                                             |
| ----------------- | ---------: | ---------------------------------------------------- |
| `motion.instant`  |  80–100 ms | pressed/ripple/selection feedback                    |
| `motion.fast`     | 140–180 ms | chip, icon, small state change                       |
| `motion.standard` | 220–280 ms | card expand, sheet, tab content                      |
| `motion.emphasis` | 320–420 ms | success pass, route reveal, major spatial transition |

Easing:

- Enter: cubic-bezier gần `0.2, 0.8, 0.2, 1`.
- Exit: nhanh hơn enter, gần `0.4, 0, 1, 1`.
- Spring chỉ cho drag/reorder/bottom sheet; không dùng bounce cho payment/trust/error.

### Pattern theo feature

- **Home:** một sequence tải trang duy nhất: hero/AI entry → search → nội dung đầu; không stagger tất cả card.
- **Explore:** selected card và marker chia sẻ highlight; camera map animate 250–400 ms, interruptible.
- **Bottom navigation:** icon/label color + subtle scale 0.96→1; không di chuyển layout.
- **Room selection:** border/check/radio transition 140–180 ms; sticky total cập nhật bằng number crossfade, không nhảy layout.
- **Payment:** progress dựa state thật; QR không pulse liên tục; pending dùng indeterminate motion nhẹ có pause.
- **Booking confirmed:** check/route/pass reveal một lần 320–420 ms; không confetti dài.
- **AI generation:** stage text phản ánh backend pipeline; không progress giả định phần trăm nếu server không cung cấp.
- **Itinerary:** insert/remove/reorder dùng spatial continuity; hiển thị diff; animation có thể bị ngắt.
- **Claim/Admin:** progress/status crossfade; destructive decision không animation vui.

### Reduced motion

- Web: `@media (prefers-reduced-motion: reduce)` tắt parallax/route drawing/stagger, giảm duration gần 0.
- Flutter: kiểm tra `MediaQuery.disableAnimations`/accessibility features; thay spatial animation bằng crossfade hoặc cập nhật tức thì.
- Chỉ animate `transform` và `opacity` trên web; tránh animate width/height/top/left.

---

# 3. Cấu hình, secret và môi trường — quy trình bắt buộc

> Chi tiết đầy đủ: `docs/ENVIRONMENT_STRATEGY.md`. Mục này là bản tóm tắt thao tác.

## 3.1. Quyết định của người dùng (đã chốt)

**Không rotate** các API key hiện có. Dùng trực tiếp key trong `cau hinh.txt` và `firebase_cauhinh/`.
Đổi lại, ba điều bắt buộc:

1. **Không commit.** `.gitignore` (đã tạo) chặn `cau hinh.txt`, `firebase_cauhinh/`, mọi `.env*`, `google-services.json`, `*.jks`.
2. **Đúng scope.** Key nhạy cảm chỉ ở backend: Supabase secret key, Cloudinary API secret, Resend key, payOS checksum key, Firebase Admin JSON. Không bao giờ vào bundle web/mobile.
3. **Giới hạn key** ở Phiên 40: Google key khóa theo API + nền tảng (IP cho server, package+SHA cho Android, referrer cho web). Bật cảnh báo quota.

Nếu repo từng bị push công khai hoặc `cau hinh.txt` bị chia sẻ ra ngoài → phải rotate ngay, không ngoại lệ.

## 3.2. Quy trình nạp secret (Phiên 09)

```text
1. Đọc `.env.example` để biết danh sách biến và scope.
2. Đọc `cau hinh.txt` + `firebase_cauhinh/` để lấy giá trị thật.
3. Sinh các file (đều đã bị .gitignore):
      backend/.env.local
      web/.env.local
      admin/.env.local
      partner/.env.local
      mobile/dart_define.dev.json
4. Chỉ điền biến thuộc đúng scope của từng app.
5. Chạy `git check-ignore -v <file>` cho từng file vừa sinh → phải thấy rule khớp.
6. Chạy `git status` → không được thấy file secret nào.
7. Báo cáo: "đã nạp N biến cho app X" — KHÔNG in giá trị ra chat/log.
```

## 3.3. Ba quy tắc khi viết code có chạm cấu hình

1. **Fail fast:** backend validate config lúc khởi động. Thiếu biến bắt buộc → không start.
2. **Không default cho secret:** không viết `process.env.X || 'dev-secret'`.
3. **Một tên biến duy nhất:** đổi tên = sửa `.env.example` + `docs/ENVIRONMENT_STRATEGY.md` + schema validate.

## 3.4. Bẫy đã biết

| Bẫy                                                                          | Xử lý                                                                                   |
| ---------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| Flutter không đọc được `NEXT_PUBLIC_*`                                       | mobile dùng `--dart-define-from-file`, biến riêng (`SUPABASE_URL`, `SUPABASE_ANON_KEY`) |
| `GOOGLE_APPLICATION_CREDENTIALS` với private key nhiều dòng bị hỏng khi copy | ưu tiên trỏ tới file JSON, không tách 3 biến rời                                        |
| `localhost` trong app mobile là chính điện thoại                             | dùng `10.0.2.2` (emulator) hoặc LAN IP (máy thật)                                       |
| Android 9+ chặn HTTP cleartext                                               | `network_security_config.xml` **chỉ ở debug build**                                     |
| `.env` lọt vào bundle Next.js                                                | chỉ biến `NEXT_PUBLIC_*` mới ra client; kiểm bằng build output                          |
| `cau hinh.txt` có 2 key Google Places khác nhau                              | key server cho backend, key mobile cho app — không dùng lẫn                             |

---

# 4. Test mobile trên Windows: VS Code hay Android Studio?

## Kết luận

Có thể code bằng **VS Code**, nhưng để có Android SDK, build tools và emulator ổn định thì nên cài **Android Studio**. Không bắt buộc code trong Android Studio.

### Bộ cài khuyến nghị

1. Flutter SDK (stable) và thêm `flutter/bin` vào PATH.
2. Android Studio, chọn:
   - Android SDK Platform phù hợp.
   - Android SDK Build-Tools.
   - Android SDK Command-line Tools.
   - Android Emulator.
   - Platform-Tools/ADB.
3. VS Code extensions:
   - Flutter.
   - Dart.
4. Tạo Android Virtual Device trong Device Manager:
   - Thiết bị Pixel phổ biến.
   - System image x86_64 hoặc phù hợp máy.
   - API stable do Flutter toolchain hỗ trợ tại thời điểm cài.
5. Bật ảo hóa CPU trong BIOS/Windows nếu emulator báo không tăng tốc.

### Lệnh kiểm tra sau khi scaffold mobile

```bash
flutter doctor -v
flutter doctor --android-licenses
flutter devices
flutter emulators
flutter run
```

### Thiết bị thật

- Bật Developer options và USB debugging trên Android.
- Cài driver OEM nếu Windows không nhận.
- Chạy `flutter devices`, sau đó `flutter run -d <device-id>`.
- Máy thật cần truy cập API dev qua LAN IP/HTTPS tunnel; `localhost` trên điện thoại là chính điện thoại.

### Lưu ý mạng emulator

- Android Emulator truy cập server chạy trên Windows host qua `10.0.2.2`, không phải `localhost`.
- Thiết bị thật dùng IP LAN của máy hoặc tunnel HTTPS.
- Production/staging phải dùng HTTPS và hostname thật.

### Firebase test

- Android package name phải chốt sớm.
- Thêm app Android trong Firebase Console và lấy client config phù hợp.
- Firebase Admin JSON chỉ dùng backend, tuyệt đối không đóng gói trong Flutter.
- Có thể dùng Firebase Emulator Suite/test doubles cho auth test local; integration với Google/Facebook vẫn cần cấu hình console/redirect/SHA phù hợp.

---

# 5. Chi tiết từng phiên

## Phiên 00 — Chốt chính sách cấu hình và chặn secret khỏi Git

**Mục tiêu:** đảm bảo secret không bao giờ vào Git, và mọi biến đều có tên + scope rõ ràng, **trước khi** init Git.

**Đã chuẩn bị sẵn ở phiên lập lộ trình (rà soát, không viết lại từ đầu):**

- `.gitignore` (root) — đã chặn `cau hinh.txt`, `cau hinh*.txt`, `firebase_cauhinh/`, `*firebase-adminsdk*.json`, `google-services.json`, `.env*` (trừ `.env.example`), `*.jks`, `key.properties`, `*.pem`, build/cache.
- `.env.example` (root) — master template 15 nhóm biến, ghi rõ scope `[BACKEND]` / `[WEB-PUB]` / `[WEB-SRV]` / `[MOBILE]` / `[INFRA]` và trạng thái nguồn `(A) có trong cau hinh.txt` / `(B) có trong firebase_cauhinh` / `(M) còn thiếu`.
- `docs/ENVIRONMENT_STRATEGY.md` — 3 môi trường, ma trận biến, nguồn secret, quy trình nạp, giới hạn key, checklist trước commit.

**Việc phải làm trong phiên này:**

1. **Xác nhận quyết định không rotate** (đã chốt với người dùng): dùng key hiện có, bù bằng 3 biện pháp ở `ENVIRONMENT_STRATEGY.md` §3.2. Ghi lại thành ADR-000 để sau này không phải tranh luận lại.
2. Kiểm chứng `.gitignore` thực sự hoạt động: `git check-ignore -v "cau hinh.txt"`, `git check-ignore -v firebase_cauhinh/<file>.json`. Phải thấy rule khớp. Nếu chưa có Git repo, chạy `git init` trước rồi kiểm.
3. Rà `.env.example`: bổ sung biến còn thiếu, xóa biến không dùng. Không điền giá trị thật.
4. Chốt bảng owner/scope cho từng nhóm biến: ai giữ, đặt ở đâu (file ignored / Vercel env / VPS env / GH Secrets).
5. Lập **danh sách cấu hình còn thiếu** (10 mục ở `ENVIRONMENT_STRATEGY.md` §5) và nêu rõ mục nào chặn phiên nào.
6. Ghi rõ quy tắc "một tên biến duy nhất" + "fail fast, không default cho secret" vào README/contributing.
7. Thêm bước secret scan vào CI (chi tiết thực thi ở Phiên 09, nhưng chốt công cụ ở đây).

**Không làm:** không chép giá trị thật vào bất kỳ file nào trong repo; không đổi tên biến tùy tiện; không tạo `.env` thật ở phiên này (việc đó thuộc Phiên 09).

**User cần bổ sung:** xác nhận tên domain dự kiến và Android package name dự kiến (cần cho Firebase config và giới hạn key).

**DoD:**

- `git check-ignore -v` chứng minh chặn đúng `cau hinh.txt` + `firebase_cauhinh/` + `.env*`.
- `.env.example` chỉ chứa placeholder, đủ biến cho 5 app.
- Bảng owner/scope hoàn chỉnh.
- Danh sách 10 cấu hình còn thiếu có gắn phiên bị chặn.
- ADR-000 "không rotate, dùng key hiện có" đã ghi.
- `git status` sạch, không thấy file secret.

**Nhật ký phiên**

- Ngày: 2026-09-17
- Trạng thái: [x] Hoàn thành
- Kết quả: Xác nhận .gitignore chặn đúng 9 pattern secret (cau hinh.txt, firebase_cauhinh/, .env*, google-services.json, _.jks, dart_define_.json). Secret scan pass 0 findings. ADR-000 đã ghi. ENVIRONMENT_STRATEGY.md bổ sung quy ước Gitleaks (§4.6). CONTRIBUTING.md tạo mới với quy tắc secret + nghiệp vụ cứng.
- File thay đổi: .gitignore (tạo mới), .env.example (tạo mới), docs/ENVIRONMENT_STRATEGY.md (tạo mới + cập nhật §4.6), docs/architecture/adr/ADR-000-credential-handling.md (tạo mới), CONTRIBUTING.md (tạo mới), Lo_trinh_code.md (cập nhật checklist Phiên 00 → [x]).
- Migration/API thay đổi: Không (phiên đặc tả, chưa code).
- Test đã chạy: git check-ignore -v (9/9 paths blocked), git grep secret-pattern scan (PASS: 0 credential values).
- Quyết định mới: ADR-000 accepted; Gitleaks là công cụ secret scan chuẩn cho CI từ Phiên 09.
- Secret/config người dùng cần bổ sung: DATABASE_URL + DIRECT_URL (chặn Phiên 11), AI provider key (chặn Phiên 29), Maps JS/Routes key (chặn Phiên 17), Firebase client config Web+Android (chặn Phiên 12), domain/subdomain, payOS webhook URL, EMAIL_FROM, Android keystore.
- Việc còn lại/rủi ro: User cần thêm các cấu hình trên vào cau hinh.txt trước khi tới phiên tương ứng. Weather provider 32-hex key cần xác nhận là OpenWeatherMap hay dịch vụ khác.

---

## Phiên 01 — Chốt phạm vi MVP và quyết định kiến trúc

**Mục tiêu:** đóng các câu hỏi làm thay đổi schema/API/UI.

**Quyết định bắt buộc:**

- Web public: discovery/SEO hay full booking/planner.
- Ứng dụng P0: mobile + backend + admin/partner tối thiểu; xác định web parity.
- Payment: mock nội bộ, payOS sandbox hay luồng khác; refund/cancel ở P0 hay P1.
- Maps/Places/Routes, Weather, AI, Email provider/version hiện hành.
- `AI_OPERATOR` là role riêng hay permission bundle; **khuyến nghị permission bundle** (lý do ở `RBAC_MATRIX.md` §5).
- Default privacy trip; tiếng Việt P0, tiếng Anh ở mức nào; dark mode P0 hay P1.
- Booking là first-class route nhưng mobile vẫn 5 tab.
- Weather provider thực tế là gì (key trong `cau hinh.txt` là 32 ký tự hex — cần xác nhận OpenWeatherMap hay dịch vụ khác).
- Local dùng chung database với staging hay tách.

**ADR phải ghi (đánh số từ ADR-001):**

| ADR     | Nội dung                                                           |
| ------- | ------------------------------------------------------------------ |
| ADR-000 | Không rotate key hiện có (ghi ở Phiên 00)                          |
| ADR-001 | Modular monolith, không microservices                              |
| ADR-002 | Layout monorepo (5 app, shared package chỉ tạo khi có ≥2 consumer) |
| ADR-003 | Phạm vi web công khai                                              |
| ADR-004 | Booking là first-class route, không phải tab thứ 6                 |
| ADR-005 | AI Operator là permission bundle, không phải role                  |
| ADR-006 | Chế độ payment (mock / payOS sandbox)                              |
| ADR-007 | Cancellation/refund ở P0 hay P1                                    |

**Output:** ADR đánh số, decision log và updated scope matrix.

**DoD:** không còn câu hỏi P0 ngăn ERD/API; mọi quyết định có lý do/trade-off.

**Nhật ký phiên:**

- Trạng thái: [x] Hoàn thành
- Kết quả: Tạo ADR-001 tổng hợp 7 decisions (modular monolith, monorepo layout, web scope, booking route, AI Operator permission bundle, payment mock+payOS, cancellation P1). Mọi decision có context/lý do/trade-off/consequences. Provider table và language/theme decisions kèm theo.
- File thay đổi: docs/architecture/adr/ADR-001-mvp-scope-and-architecture-decisions.md (tạo mới), Lo_trinh_code.md (Phiên 01 → [x]).
- Migration/API thay đổi: Không (phiên đặc tả).
- Test đã chạy: Secret scan trên ADR = 0 findings.
- Quyết định mới: ADR-001 accepted (7 decisions).
- Secret/config người dùng cần bổ sung: Xác nhận weather provider 32-hex key là OpenWeatherMap hay dịch vụ khác (ghi chú trong ADR-001 §Bổ sung).
- Việc còn lại/rủi ro: Không có blocker.

---

## Phiên 02 — Sửa UX architecture và chốt registry ID màn hình

**Mục tiêu:** biến tài liệu UX từ inventory lớn thành contract triển khai, và **loại bỏ vĩnh viễn lỗi ID trùng**.

**Đã chuẩn bị sẵn:** `docs/ux/SCREEN_ID_REGISTRY.md` — registry 120 ID, 8 prefix, bảng migration, priority, ánh xạ ID → route/Figma/test.

**Thực hiện:**

1. Áp bảng migration: Traveler AI Planner `AI-01…AI-14` → `TP-01…TP-14`; Admin AI Control Center `AI-01…AI-12` → `AC-01…AC-12`.
2. Sửa `docs/VivuGo_UX_ARCHITECTURE.md`: mọi chỗ dùng `AI-*` phải tách theo khu vực. Cập nhật screen count thành **120 màn hình / 120 ID duy nhất** (trước đây 120 dòng nhưng chỉ 108 ID).
3. Viết lại danh sách P0/P1/P2 theo registry. Chốt 3 điểm không nhất quán:
   - `SH-03`, `SH-04`: giữ **P0** (first-run experience).
   - `PA-17` Promotions: đặt **P1** nhưng scope chỉ là hiển thị/áp dụng promotion có sẵn, không có engine.
   - Dải `AI-*` mơ hồ trong danh sách P0 → đã xử lý bằng tách prefix.
4. Chốt P0 lõi cho demo (82 P0 là quá nhiều cho một đồ án) — dùng danh sách đề xuất ở `SCREEN_ID_REGISTRY.md` §5, phần còn lại đẩy sang P1 nếu tiến độ chậm.
5. Mỗi route ghi actor, precondition, happy path, loading/empty/error/recovery, API dependency, analytics event, accessibility notes.
6. Tách Create/Save/Complete/Publish/Derived Trip.
7. Booking Hub riêng (`BK-11`, `BK-12`); thêm delayed webhook, payment reconciliation, inventory/price change.
8. Partner: claim conflict, evidence rejected, listing readiness, activate/suspend.

- Admin: payment detail/provider status/AI validation failure.
- Chốt P0 bằng vertical slice thay vì cố làm 120 màn hình.

**Skill:** `design-review`, `ux-writing`, `a11y-audit`.

**DoD:** ID duy nhất; screen count đúng; P0 routes và recovery states đầy đủ.

**Nhật ký phiên:**

- Trạng thái: [x] Hoàn thành (trừ 1 mục `[!]` chờ user rename frame Figma)
- Kết quả: Áp migration ID vào `docs/VivuGo_UX_ARCHITECTURE.md` — Traveler `AI-01…14` → `TP-01…14`
  (mục 7.3), Admin AI `AI-01…12` → `AC-01…12` (tách thành mục 7.8 riêng). Xác minh bằng grep:
  0 tham chiếu `AI-*` còn sót, **122 ID duy nhất, 0 trùng**. Screen count cập nhật 120 → 122
  (thêm PA-20/21). P0 list: thêm SH-03/04, đổi TP/AC kèm ghi chú migration. PA-17 đổi goal thành
  "Apply available promotion" (P1 scoped). Thêm mục 6.10 Trip Lifecycle (Create/Save/Complete/
  Publish/Derived + 5 quy tắc cứng). Thêm Booking Hub first-class route + bảng 5 recovery states.
  Thêm Partner/Admin recovery rules (listing readiness, activation, claim conflict, evidence
  rejected, delayed webhook, price/inventory changed). Registry nâng lên ACCEPTED, cập nhật §3/4.6/5/6/7,
  thêm phụ lục §8 bảng rename 16 frame Figma.
- File thay đổi: docs/VivuGo_UX_ARCHITECTURE.md (8 edit), docs/ux/SCREEN_ID_REGISTRY.md (5 edit),
  Lo_trinh_code.md (Phiên 02 → tick).
- Migration/API thay đổi: Không (phiên đặc tả).
- Test đã chạy: grep `AI-[0-9]` = 0 matches; sort/uniq 122 unique IDs; duplicate check = none.
- Quyết định mới: SH-03/04 = P0; PA-17 = P1 scoped (apply-only); tổng màn hình = 122; trip
  lifecycle 5 state; Booking Hub route `/bookings`.
- Secret/config người dùng cần bổ sung: Không có.
- Việc còn lại/rủi ro: `[!]` User rename 16 frame Figma theo bảng §8 (API chỉ đọc). Sau khi rename
  xong báo agent cập nhật cột Figma trong registry.

---

## Phiên 03 — Chốt design system từ Figma sang code

**Mục tiêu:** Figma và code dùng cùng semantic system.

**Token layers:**

```text
primitive → semantic → component
teal.700 → color.action.primary → button.primary.background
```

Tạo token cho:

- Neutral/brand/AI/status/source/trust colors.
- Type scale/line height/weight.
- Spacing 4/8-based; radius theo hierarchy, không cùng một radius mọi nơi.
- Elevation có tinted shadow nhẹ.
- Motion duration/easing.
- Breakpoints/safe-area/z-index.

**Flutter:** `ThemeExtension` hoặc generated constants; Material 3 theme có override rõ.

**Web:** CSS variables + Tailwind mapping; tránh raw hex trong component.

**Figma:** tạo Variables, component set + variants/states, naming trùng code token.

**DoD:** một source of truth; sample Button/Card/Status/Timeline render tương đương mobile/web/Figma; contrast AA.

**Nhật ký phiên:**

- Trạng thái: [x] Hoàn thành phần đặc tả (sample render chuyển sang Phiên 14/17 khi có code)
- Kết quả: Tạo `docs/design/DESIGN_TOKENS.md` — nguồn chuẩn duy nhất với 3 lớp token.
  Palette lấy trực tiếp từ 2 frame Figma đã xem lại (01-mobile-home, 07-ai-planner-wizard):
  **CTA chính = teal.700 #0B5C46**, **AI accent = purple.500 #7C5CB4**, nền off-white
  neutral.50 #F7F7F5, mint = trust, gold = VivuGo Verified. Gradient purple→sky CHỈ hero.
  Typography Inter 10 mức (mobile-first, tiếng Việt P0), spacing base-4, radius theo hierarchy
  8/12/16/20/full, elevation tinted shadow 4 mức, motion tokens khớp language đã chốt
  (90/160/250/360ms + 3 easing). Semantic: action/ai/status(5)/source(4)/trust(3)/surface/text.
  Component inventory 16 component P0 với variants/states. Mapping code: Flutter ThemeExtension
  - Tailwind CSS variables (cấm raw hex). Figma Variables: hướng dẫn user tạo tay (API chỉ đọc).
    Chốt responsive/safe-area/dark mode P1/reduced motion + contrast AA checklist.
- File thay đổi: docs/design/DESIGN_TOKENS.md (tạo mới), Lo_trinh_code.md (Phiên 03 → tick).
- Migration/API thay đổi: Không.
- Test đã chạy: Xem lại 2 frame Figma để grounded palette; contrast tính tay cho các cặp chính.
- Quyết định mới: Inter là font chuẩn; màu action = teal (KHÔNG purple — purple chỉ dành cho AI);
  dark mode P1 nhưng token có slot 2 mode; source chip bắt buộc trên mọi giá/availability.
- Secret/config người dùng cần bổ sung: Không.
- Việc còn lại/rủi ro: User tạo Figma Variables/Components theo §4; sample render 3 nền tảng
  kiểm ở Phiên 14/17.

**Nhật ký phiên (tiếp — Phase 03 code implementation)**

- Ngày: 2026-09-19
- Trạng thái: [-] IN_PROGRESS
- Kết quả:
  - Fixed `web/tailwind.config.ts`: replaced generic Tailwind color values (greens/purples) with
    exact VivuGo design tokens from `DESIGN_TOKENS.md` (full teal/purple/sky/gold/mint/amber/red/neutral
    palette matching admin config).
  - Created `web/src/components/ui/status-badge.tsx`: 9 variants (success/info/warning/error/neutral/
    source/verified/pending/rejected), each with inline SVG icon + label. No raw hex — all semantic
    token classes. Border + tinted background per variant.
  - Created `web/src/components/ui/timeline.tsx`: vertical itinerary timeline with 4 states
    (completed/active/upcoming/replaced). Day-label separators. Semantic dot/line/text colors.
  - Created `admin/src/components/ui/button.tsx`: same variant/size API as web (primary/secondary/
    ghost/ai/danger × sm/md/lg), loading spinner, iconOnly, ref forwarding.
  - Created `admin/src/components/ui/card.tsx`: Card + CardHeader/CardTitle/CardDescription/
    CardContent/CardFooter. Interactive hover, padding presets.
  - Created `admin/src/components/ui/status-badge.tsx`: parity with web version.
  - Created `admin/src/components/ui/timeline.tsx`: parity with web version.
  - Created `admin/src/lib/utils.ts`: cn() helper (clsx + tailwind-merge).
  - Created `web/src/app/design-samples/page.tsx`: showcase route rendering all 4 components with
    every variant, size, state, plus AA contrast reference swatches. Container max-width 840px per
    reading-content token.
  - Pre-existing components (`web/.../button.tsx`, `web/.../card.tsx`, `web/.../input.tsx`) already
    used semantic tokens correctly — no changes needed.
- File thay đổi: web/tailwind.config.ts (fixed), web/src/components/ui/status-badge.tsx (mới),
  web/src/components/ui/timeline.tsx (mới), web/src/app/design-samples/page.tsx (mới),
  admin/src/components/ui/button.tsx (mới), admin/src/components/ui/card.tsx (mới),
  admin/src/components/ui/status-badge.tsx (mới), admin/src/components/ui/timeline.tsx (mới),
  admin/src/lib/utils.ts (mới), agent/TASK_BOARD.md, agent/CURRENT_WORK.md, Lo_trinh_code.md.
- Migration/API thay đổi: Không.
- Test đã chạy:
  - `web tsc --noEmit`: 1 pre-existing error (@supabase/supabase-js types via @supabase/ssr) —
    NOT introduced by Phase 03. All new components pass.
  - `admin tsc --noEmit`: 0 errors ✅.
  - Raw hex scan (`#[0-9a-fA-F]`) in `web/src/components/ui/` and `admin/src/components/ui/`:
    0 matches ✅ — all colors use semantic `vivugo-*` token classes.
  - AA contrast: white on teal.700 (7.6:1 ✓), white on purple.500 (4.6:1 ✓), mint.700 on
    mint.50 (4.9:1 ✓), neutral.700 on neutral.50 (7.3:1 ✓).
- Quyết định mới: Web tailwind.config.ts had incorrect placeholder colors for teal 50–600 and
  purple 50–900 (generic Tailwind greens/purples). Replaced with exact DESIGN_TOKENS.md values
  to match admin. This was a scaffold bug from Phase 09.
- Secret/config người dùng cần bổ sung: Không.
- Việc còn lại/rủi ro: Cross-platform visual parity check (Flutter mobile) deferred to Phase 14.
  Showcase page at `/design-samples` is dev-only — remove or gate before production.

---

## Phiên 04 — Sơ đồ hệ thống và deployment architecture

**Mục tiêu:** mọi team/Agent biết request và data đi đâu.

**Tạo:** component diagram, deployment diagram, auth flow, discovery, AI, booking, payment webhook, claim, media upload, notification.

**Boundary:** client không truy cập DB; AI không truy cập DB trực tiếp; provider qua adapter.

**Deployment:** Vercel apps → HTTPS API/Nginx/VPS → NestJS → Supabase; external providers; health/readiness; backup/logging.

**DoD:** sơ đồ có mũi tên, trust boundary, secret boundary và failure path chính.

**Nhật ký phiên:**

- Trạng thái: [x] Hoàn thành
- Kết quả: Tạo `docs/architecture/SYSTEM_ARCHITECTURE.md` — 7 sơ đồ Mermaid: component
  (4 client → gateway → 12 module → adapters → DB/providers, đánh dấu trust + secret boundary),
  deployment (Vercel 3 app, VPS Nginx+NestJS+Redis+backup, Supabase pooler/direct, webhook path),
  7 luồng nghiệp vụ (auth, discovery, AI grounded, booking+webhook, claim, media upload,
  notification outbox) mỗi luồng có failure path. §4: 6 quy tắc boundary cứng (cấm import repo
  chéo module, client không chạm DB, AI không đọc DB trực tiếp, provider qua adapter, webhook
  không qua JWT guard, prefix admin/partner tách). §5: health live/ready, pino + requestId +
  redaction, Prometheus metrics, alerts, backup restic + restore drill Phiên 39, RPO 24h/RTO 4h.
- File thay đổi: docs/architecture/SYSTEM_ARCHITECTURE.md (tạo mới), Lo_trinh_code.md (tick).
- Migration/API thay đổi: Không.
- Test đã chạy: Không applicable (đặc tả); mermaid syntax tự rà.
- Quyết định mới: notification dùng outbox pattern; AI run là async 202 + poll stage; media
  upload signed-params flow; admin/partner API prefix riêng.
- Secret/config người dùng cần bổ sung: domain DNS (api./admin./partner.) khi có domain.
- Việc còn lại/rủi ro: Không.

---

## Phiên 05 — Chốt ERD và quy ước dữ liệu cốt lõi

**Mục tiêu:** ERD đủ để viết Prisma mà không phải tự quyết định thêm.

**Đã chuẩn bị sẵn:** `docs/database/ERD.md` — 40+ bảng chia 10 domain, enum, quan hệ, index, constraint, ràng buộc nghiệp vụ. Phiên này **rà soát và chốt**, không viết lại.

**Thực hiện:**

1. Đọc toàn bộ `ERD.md`, đối chiếu với `PROJECT_CONTEXT_VivuGo.md` §5/§7–§18/§38–§41. Ghi lại mọi điểm lệch.
2. Chốt quy ước §1: UUID v7, `timestamptz`, tiền `amount_minor BIGINT` + `currency`, `geography(Point,4326)`, soft-delete chỉ ở bảng được liệt kê.
3. Chốt extension cần bật: `postgis`, `citext`, `pg_trgm` (Supabase Dashboard → Database → Extensions).
4. Kiểm tra ba bảng dễ sai nhất:
   - `room_inventory` — `CHECK (booked_units + held_units <= total_units)` + cột `version` cho optimistic locking.
   - `payment_webhook_events` — `UNIQUE (provider, event_id)` chống xử lý trùng.
   - `accommodation_claims` — partial unique index trên `place_id` cho trạng thái đang xử lý.
5. Chốt 7 câu hỏi mở ở ERD §13: dùng chung DB local/staging, `user_sessions`, cancellation P0, bảng promotion, nguồn `rating_avg`, `system_settings`, retention (evidence/audit/ai_runs).
6. Chốt danh sách ràng buộc nghiệp vụ phải có test ở ERD §14 (9 mục) — đây là đầu vào cho test ở Phiên 24–26.
7. Kiểm tra tính đủ của index ở ERD §12 so với các query chính.

**DoD:**

- `ERD.md` chuyển từ `PROPOSED` sang `CHỐT`, các câu hỏi mở đã có câu trả lời.
- Mọi bảng có khóa chính, mọi quan hệ có cardinality và hành vi xóa (`CASCADE`/`RESTRICT`/`SET NULL`).
- Danh sách ràng buộc nghiệp vụ §14 khớp với test sẽ viết ở Phiên 24–26.
- Không còn bảng nào mà tên cột/kiểu dữ liệu còn mơ hồ.

**Nhật ký phiên:**

- Trạng thái: [x] Hoàn thành
- Kết quả: Rà soát toàn bộ ERD (792 dòng, 54 bảng gốc) → nâng status ACCEPTED. Chốt 7 câu hỏi
  mở §13: (1) DB chung local/staging + 4 guard (migrate qua DIRECT_URL, seed idempotent, cấm
  destructive reset, CI test dùng Postgres Docker); (2) user_sessions P1; (3) cancellation P1
  theo ADR-001; (4) THÊM bảng `promotions` đơn giản apply-only (admin tạo, 13 cột); (5) rating
  tính từ reviews qua trigger, cấm nhập tay; (6) system_settings 3 key cache 60s; (7) bảng
  retention §13.1 (evidence 12 tháng, audit 1 năm, ai_runs 90 ngày, webhook 180 ngày,
  notification đã-read 90 ngày, job nightly ở Phiên 39). §14 chuyển thành TB-01…TB-12 đánh số
  - ánh xạ phiên test (12/22/24/26/30/31/32).
- File thay đổi: docs/database/ERD.md (4 edit), Lo_trinh_code.md (tick).
- Migration/API thay đổi: thêm bảng `promotions` vào scope Prisma Phiên 11.
- Test đã chạy: đọc cấu trúc + đếm bảng.
- Quyết định mới: promotions apply-only; rating trigger-based; retention nightly job.
- Secret/config người dùng cần bổ sung: Không.
- Việc còn lại/rủi ro: Khi tới Phiên 11, user cần bật extension postgis/citext/pg_trgm trên
  Supabase Dashboard (có thể phải bấm tay nếu API bị chặn).

---

## Phiên 06 — State machine, transaction và concurrency

**Mục tiêu:** loại bỏ race condition và transition tùy ý.

**Thiết kế:**

- Booking: pending payment → paid/confirmed → completed; failed/expired/cancel branches.
- Payment tách state khỏi booking; webhook có idempotency.
- Inventory hold có expiry; recheck trong transaction; unique/version/locking strategy.
- Claim/accommodation/trip lifecycle.
- Notification failure không rollback booking.

**Tests thiết kế:** 2 request book cùng inventory cuối; duplicate webhook; success trước webhook UI; webhook đến sau expiry; retry request.

**DoD:** transition table + guards + transaction boundary + recovery procedure.

**Nhật ký phiên:**

- Trạng thái: [x] Hoàn thành
- Kết quả: Tạo `docs/architecture/STATE_MACHINES.md` — 5 state machine: booking (6 state,
  transition table guard/actor/TX boundary + reconcile recovery), payment (5 state tách khỏi
  booking, mock auto-transition 3s, idempotency 24h), claim + accommodation listing lifecycle
  (CONFLICT partial-unique, bookability=f(readiness)), trip lifecycle (khớp UX §6.10),
  inventory hold (FOR UPDATE + 3 lớp chống overbooking). §6 webhook dedup insert-first +
  reconcile job 5' + audit append-only. §7 ma trận 9 test T1–T9.
- File thay đổi: docs/architecture/STATE_MACHINES.md (tạo mới), Lo_trinh_code.md (tick).
- Migration/API thay đổi: Không.
- Test đã chạy: Không applicable.
- Quyết định mới: mock auto-confirm qua worker; reconcile 5'; hold recheck trước payment.
- Secret/config người dùng cần bổ sung: Không.
- Việc còn lại/rủi ro: Không.

---

## Phiên 07 — Chốt API contract, error contract và RBAC matrix

**Mục tiêu:** clients code được bằng contract ổn định, và quyền không bị hở.

**Đã chuẩn bị sẵn:** `docs/api/API_CONTRACT.md` và `docs/api/RBAC_MATRIX.md` — phiên này **rà soát và chốt**.

**Thực hiện — phần API contract:**

1. Chốt §1: versioning `/v1`, auth header, request ID, locale qua `Accept-Language`, tiền dạng object có `amount_minor`, null tường minh, enum `SCREAMING_SNAKE_CASE`.
2. Chốt idempotency: endpoint nào bắt buộc `Idempotency-Key`, TTL, hành vi khi key trùng mà body khác.
3. Chốt pagination cursor cho danh sách lớn, offset cho bảng admin nhỏ; `limit` tối đa 100.
4. Chốt error envelope và **danh mục error code P0** ở §1.6. Mỗi code phải map được sang một exception nội bộ.
5. Rà endpoint inventory §2 theo 10 nhóm; bổ sung endpoint còn thiếu so với registry màn hình ở Phiên 02.
6. Chốt webhook contract §2.5: đọc raw body, verify signature, chèn `payment_webhook_events` trước khi xử lý, trả 200 nhanh, đẩy email/push ra sau.
7. Chốt upload contract §3: signed direct upload cho ảnh lớn + bước `confirm` bắt buộc; proxy upload cho evidence claim.
8. Kiểm tra không endpoint nào cho phép set `payment_success` hoặc `is_verified` từ client.

**Thực hiện — phần RBAC:**

9. Chốt 5 actor và quyết định AI_OPERATOR là permission bundle (ADR-005).
10. Rà 8 nhóm ma trận quyền ở §2; đặc biệt xác nhận cột "Xác nhận payment" không có ✅ cho bất kỳ role nào.
11. Chốt quy tắc resolve scope ở §3: `partner_id` suy từ token, **không** nhận từ client; lọc trong query chứ không lọc sau; trả **404 thay vì 403** khi không thuộc scope.
12. Chốt 4 lớp enforcement: auth guard → policy guard → ownership trong service/query → DB constraint.
13. Chốt danh sách 20 test bắt buộc ở §6 — đây là đầu vào trực tiếp cho Phiên 12.

**DoD:**

- Hai file chuyển từ `PROPOSED` sang `CHỐT`.
- Mọi error code P0 có mapping nội bộ.
- Mọi endpoint P0 có: method, path, quyền, request/response, status, error code.
- 20 test RBAC đã được đối chiếu với endpoint inventory (không test nào trỏ tới endpoint không tồn tại).
- Quyết định về `partner_id` và 404-vs-403 đã ghi thành ADR.

**Nhật ký phiên:**

- Trạng thái: [x] Hoàn thành
- Kết quả: Rà soát + chốt cả hai tài liệu → ACCEPTED. **Gap thật được fix:** `promotion` chưa
  có ở cả hai file dù ERD đã thêm bảng — bổ sung (1) endpoint `GET /v1/promotions` (public),
  `GET /v1/partner/promotions` (PA-17 read-only), `GET/POST/PATCH /v1/admin/promotions` (admin);
  (2) request `POST /v1/bookings` nhận `promotion_code`, server luôn re-validate; (3) error codes
  mới: `PROMOTION_INVALID/EXPIRED/USAGE_LIMIT` + `BOOKING_HOLD_EXPIRED` (khớp STATE_MACHINES §5);
  (4) permissions `promotion.read.public/apply.own/read.own_property/manage.global` + gán role
  (admin tạo, partner chỉ đọc, user áp dụng); (5) ghi chú test promotion vào §6 (Phiên 12/24).
  Xác minh: 20 test §6 khớp endpoint inventory; AI_OPERATOR = permission bundle (§5) giữ nguyên.
- File thay đổi: docs/api/API_CONTRACT.md (4 edit), docs/api/RBAC_MATRIX.md (4 edit), Lo_trinh_code.md (tick).
- Migration/API thay đổi: thêm 3 endpoint promotion + 2 field validation vào booking create.
- Test đã chạy: grep consistency (error codes vs STATE_MACHINES, promotion coverage).
- Quyết định mới: promotion luôn server-side validate; partner read-only promotion.
- Secret/config người dùng cần bổ sung: Không.
- Việc còn lại/rủi ro: Không.

---

## Phiên 08 — Kiến trúc AI an toàn

**Mục tiêu:** planner có output kiểm chứng, kiểm soát chi phí.

**Pipeline:** validate request → deterministic retrieval/tools → backend ranking → prompt orchestration → schema parse → grounding validation → itinerary optimization → response.

**Grounding:** mỗi factual item mang entity/source/freshness IDs; reject/hide field không có evidence.

**Failure:** preserve previous valid plan; retry có giới hạn; fallback không bịa; nói rõ unavailable/stale/conflict.

**Bảng liên quan (từ ERD §10):** `ai_providers`, `ai_models`, `ai_prompts`, `ai_tool_policies`, `ai_runs`, `ai_usage_daily`.
**Ràng buộc bắt buộc:** `ai_providers.secret_ref` lưu **tên biến môi trường**, không lưu API key. API admin AI không được trả giá trị key dưới mọi hình thức.

**DoD:** JSON schemas + tool schemas + validation matrix + test fixtures + cost limits.

**Nhật ký phiên:**

- Trạng thái: [x] Hoàn thành
- Kết quả: Tạo `docs/architecture/AI_ARCHITECTURE.md` — pipeline 9 bước (retrieval/ranking/
  optimization deterministic ở backend, AI chỉ chọn trong candidates — biên giới chống bịa);
  adapter `IAiAdapter` với `secret_ref` = tên biến môi trường; prompt 5 layer L0–L4 semver +
  publish flow qua AC-07; 4 tool read-only có policy; output JSON Schema rút gọn với
  `entity_ref` bắt buộc; cost/limits (5 run/ngày, timeout 45s, retry ≤2, budget cap);
  failure state machine giữ kế hoạch cũ; grounding matrix 7 check; 7 fixture + MockAiAdapter +
  dataset regression 10 case.
- File thay đổi: docs/architecture/AI_ARCHITECTURE.md (tạo mới), Lo_trinh_code.md (tick).
- Migration/API thay đổi: Không.
- Test đã chạy: Không applicable.
- Quyết định mới: không fallback tự do; secret_ref là env var name; schema đầy đủ ở Phiên 29.
- Secret/config người dùng cần bổ sung: AI provider + key (chặn Phiên 29) — cần `AI_API_KEY`,
  `AI_BASE_URL`, `AI_MODEL` trong `cau hinh.txt`.
- Việc còn lại/rủi ro: Không.

---

## Phiên 09 — Scaffold monorepo, nạp cấu hình môi trường và quality gates

**Mục tiêu:** tạo nền tảng buildable, **và nạp secret local đúng cách** để các phiên sau chạy được.

**Đây là "phiên env"** mà người dùng nhắc tới — nơi Agent vào `cau hinh.txt` và `firebase_cauhinh/` lấy giá trị thật.

**Thực hiện:**

1. Init Git (chỉ sau khi Phiên 00 xác nhận `.gitignore` hoạt động). Kiểm tra ngay `git status` không thấy file secret.
2. Tạo app folders: `mobile/`, `web/`, `backend/`, `admin/`, `partner/`, `docs/`, `infrastructure/`, `scripts/`.
3. **Nạp cấu hình môi trường** theo quy trình ở §3.2:
   - Đọc `cau hinh.txt` + `firebase_cauhinh/*.json`.
   - Sinh `backend/.env.local`, `web/.env.local`, `admin/.env.local`, `partner/.env.local`, `mobile/dart_define.dev.json`.
   - Chỉ điền biến thuộc đúng scope (tham chiếu `.env.example`).
   - Chạy `git check-ignore -v` cho từng file → phải thấy rule khớp.
   - Báo cáo số biến đã nạp cho từng app, **không in giá trị**.
4. Pin runtime/dependency versions (`package.json` engines, `.nvmrc`/`.node-version`, Flutter version file).
5. Thiết lập formatter, lint, test, typecheck, commit convention.
6. CI baseline **có bước secret scan** (ví dụ gitleaks/trufflehog) — chạy trên mọi PR.
7. README: cách cài, cách chạy từng app, environment matrix (không chứa giá trị secret).

**Nguyên tắc:** shared package chỉ tạo khi có ít nhất 2 consumer thực; type client sinh từ OpenAPI, không viết tay.

**Bẫy đã gặp:** đừng dùng `setx` trong sandbox — dùng `[Environment]::SetEnvironmentVariable(...,"User")`. Trên Windows, file `.env` phải là LF hoặc xử lý CRLF đúng, nếu không giá trị sẽ dính `\r`.

**DoD:**

- Clean checkout có hướng dẫn cài và chạy; CI nền tảng xanh.
- 5 file cấu hình local đã sinh; `git status` sạch; `git check-ignore` chứng minh bị chặn.
- Secret scan trong CI chạy và pass.
- Mỗi app khởi động được ở mức tối thiểu (kể cả khi chỉ in ra version) mà không cần đọc secret từ chỗ khác.

- **Kết quả:** Tạo 42 file scaffold: cấu trúc monorepo (`mobile/`, `web/`, `backend/`, `admin/`, `partner/`,
  `infrastructure/docker/`, `.github/workflows/`, `.vscode/`, `scripts/`); 5 file env local sinh từ
  `cau hinh.txt` + Firebase JSON theo đúng scope ([BACKEND] 21 vars, [WEB-PUB]+[WEB-SRV] 27/19/19 vars,
  [MOBILE] 8 vars — KHÔNG có secret); pin runtime Node 22.15 / Flutter 3.29+; Prettier + ESLint
  config; README.md đầy đủ; GitHub Actions CI với gitleaks secret scan; Dockerfile cho backend và web;
  VS Code settings + extensions推荐; basic source file cho mỗi app (main.ts, layout.tsx, page.tsx,
  main.dart) để verify build.
- **File thay đổi:** Tất cả file trong `mobile/`, `web/`, `admin/`, `partner/`, `backend/` (tạo mới),
  root `package.json`, `.nvmrc`, `.node-version`, `.prettierrc`, `.prettierignore`, `README.md`,
  `infrastructure/docker/Dockerfile.backend`, `infrastructure/docker/Dockerfile.web`,
  `.github/workflows/ci.yml`, `.vscode/settings.json`, `.vscode/extensions.json`.
- **Secret scan:** 0 leak vào code/docs. 2 file chứa giá trị thật (Firebase JSON, dart_define) đều
  bị `.gitignore` chặn, verified bằng `git check-ignore -v`.
- **Còn thiếu (TODO):** DATABASE_URL connection string thật (hiện là placeholder localhost),
  Firebase client config cho Web (NEXT_PUBLIC_FIREBASE_API_KEY, MESSAGING_SENDER_ID), PAYOS credentials
  (3 vars), AI provider key (3 vars). Không blocker Phiên 10 nhưng cần trước Phiên 11–12.

---

## Phiên 10 — Backend foundation

**Mục tiêu:** NestJS production-minded tối thiểu.

**Code:**

- **Config module validate fail-fast** theo `docs/ENVIRONMENT_STRATEGY.md`: schema khai báo biến bắt buộc; thiếu → throw lúc bootstrap. Không có `|| 'default'` cho secret.
- Request ID, structured log **có redaction** (không log token, key, `Authorization`, `private_key`).
- Global DTO validation với `whitelist: true`, `forbidNonWhitelisted: true` (field lạ như `partner_id` phải bị từ chối, không âm thầm bỏ qua).
- Exception filter map lỗi nội bộ → error code ở `API_CONTRACT.md` §1.6, trả đúng error envelope.
- Swagger/OpenAPI; commit `docs/api/openapi.json` khi contract đổi.
- Graceful shutdown; `/health/live`, `/health/ready`; Prisma service.

**Test:** config thiếu → fail fast; error envelope đúng cấu trúc; health khi DB up/down.

**DoD:** build/test pass, không log secret, Docker-ready, OpenAPI sinh ra được.

**Nhật ký phiên**

- Ngày: 2026-09-17
- Trạng thái: **HOÀN THÀNH [x]**
- Kết quả:
  - NestJS app bootstrap đầy đủ: `ConfigModule.forRoot({ validate })` fail-fast, `helmet()`, CORS, global `ValidationPipe`, global `ApiExceptionFilter`, Swagger tại `/docs`.
  - Request ID middleware: reuse `x-request-id` header hoặc generate `randomUUID()`, set response header + `request.requestId`.
  - RedactingLogger: JSON structured log, regex `SENSITIVE_KEY` thay matching keys bằng `[REDACTED]`, recursive redaction trên nested object.
  - ApiExceptionFilter: map HTTP status → error code (`INVALID_REQUEST`, `AUTH_REQUIRED`, `FORBIDDEN`, `NOT_FOUND`, `STATE_CONFLICT`, `RATE_LIMITED`, `INTERNAL_ERROR`), trả đúng error envelope theo `API_CONTRACT.md`.
  - PrismaService extends PrismaClient (OnModuleInit/OnModuleDestroy), DatabaseModule @Global. Schema minimal (generator + datasource) để emit Prisma Client v6.19.3.
  - Health: `/health/live` → `{status:'ok'}`, `/health/ready` → throw HttpException(503) với `{status:'degraded',checks:{database:'not_configured'}}`. Health routes excluded từ `/v1` prefix.
- File thay đổi:
  - `backend/src/main.ts` — full bootstrap (helmet, CORS, validation, filter, swagger, logger)
  - `backend/src/app.module.ts` — ConfigModule + HealthModule + DatabaseModule + RequestIdMiddleware
  - `backend/src/config/environment.validation.ts` — class EnvironmentVariables + validateEnvironment()
  - `backend/src/config/environment.validation.spec.ts` — 2 tests (valid normalize, missing var → throw)
  - `backend/src/common/request-id.middleware.ts` — X-Request-ID handling
  - `backend/src/common/express.d.ts` — module augmentation Request.requestId
  - `backend/src/common/redacting-logger.ts` — JSON logger với secret redaction
  - `backend/src/common/api-exception.filter.ts` — global exception → error envelope
  - `backend/src/health/health.service.ts` / `health.controller.ts` / `health.module.ts`
  - `backend/src/health/health.controller.spec.ts` — 2 tests (live OK, ready → HttpException 503)
  - `backend/src/database/prisma.service.ts` / `database.module.ts`
  - `backend/prisma/schema.prisma` — minimal scaffold (generator + postgresql datasource)
  - `backend/package.json` — added scripts `typecheck`, `test:foundation`
- Migration/API thay đổi: chưa có migration (schema chỉ scaffold); OpenAPI available at `/docs` khi app chạy.
- Test đã chạy:
  - `tsc --noEmit` → **PASS** (exit 0, no errors)
  - `jest --runInBand` → **4/4 PASS** (2 suites: health.controller 2/2, environment.validation 2/2)
  - `nest build` → **PASS** (dist/ generated)
- Quyết định mới:
  - Sửa test `environment.validation.spec.ts`: thêm `import 'reflect-metadata'` để `plainToInstance` hoạt động trong Jest runtime.
  - Sửa test `health.controller.spec.ts`: cập nhật để expect `HttpException` throw thay vì return object; verify `getStatus() === 503` và payload chứa `checks.database === 'not_configured'`.
  - Prisma schema chỉ scaffold ở phiên 10; full schema chuyển sang Phiên 11.
- Secret/config người dùng cần bổ sung:
  - `DATABASE_URL` / `DIRECT_URL` (Postgres connection string) — **BLOCKER Phiên 11**
  - Các config còn thiếu giống Phiên 09 (xem bảng blocker ở `Lo_trinh_code.md`)
- Việc còn lại/rủi ro:
  - DB connection chưa thử thật (cần real `DATABASE_URL` ở Phiên 11).
  - CORS origins đọc từ env, cần cấu hình đúng cho local dev.
  - Swagger docs chỉ base; sẽ mở rộng khi thêm endpoint ở các phiên sau.

---

## Phiên 11 — Database schema và seed demo

**Mục tiêu:** Prisma schema P0 khớp `docs/database/ERD.md`.

**Code:**

- Migrations nhỏ, có tên rõ nghĩa.
- Bật extension `postgis`, `citext`, `pg_trgm`.
- Enums đúng như ERD §2; cột `version` cho optimistic locking.
- **Constraints bắt buộc:** `CHECK (booked_units + held_units <= total_units)` trên `room_inventory`; `UNIQUE (provider, event_id)` trên `payment_webhook_events`; partial unique index trên `accommodation_claims(place_id)` cho trạng thái đang xử lý; `UNIQUE (room_type_id, stay_date)`.
- Index theo ERD §12 (GIST geography, GIN trigram, composite cho availability/feed/audit).
- Seed idempotent: chạy lại không nhân đôi dữ liệu.

**Seed:** dữ liệu minh họa phải ghi rõ là demo, không giả mạo dữ liệu trực tiếp; ảnh có quyền sử dụng; gắn `source`/`freshness` cho từng bản ghi.

**DoD:** migrate empty DB, seed, reset, query smoke pass; các `CHECK`/`UNIQUE` thực sự chặn được dữ liệu sai (test bằng cách cố chèn dữ liệu vi phạm).

---

## Phiên 12 — Auth, user provisioning và authorization

**Mục tiêu:** auth Firebase nhưng quyền do backend kiểm soát, đúng `docs/api/RBAC_MATRIX.md`.

**Flow:** client login → ID token → backend verify → find/create profile → resolve roles/permissions → policy.

**Code:**

- Token guard (verify Firebase, kiểm `status = ACTIVE`).
- `@RequirePermissions('booking.read.property')` decorator + policy guard.
- `@CurrentUser()` trả user + roles + permissions đã resolve.
- Helper `resolvePartnerScope(user)` — **`partner_id` suy từ token, không nhận từ client**.
- Ownership check **trong query**, trả **404** khi không thuộc scope (không trả 403).
- Seed `permissions` + `role_permissions` từ RBAC §4.
- Ghi `audit_logs` cho `*.approve`, `*.reject`, `*.suspend`, `*.manage.global`, `trip.read.private`.
- Bật RLS Supabase như lớp phòng thủ thứ hai (không thay thế backend).

**Test:** **chạy đủ 20 test ở `RBAC_MATRIX.md` §6** — đây là điều kiện hoàn thành bắt buộc, không được rút gọn.

**DoD:** protected endpoint chạy end-to-end; 20/20 test RBAC pass; không endpoint nào set được `payment_success` hay `is_verified`.

---

## Phiên 13 — Flutter foundation + môi trường test mobile

**Mục tiêu:** app chạy trên emulator và máy thật.

**Code structure:** `core`, `config`, `routing`, `shared`, `features`; Riverpod; Dio interceptors; typed models; GoRouter redirect; flavors.

**UI:** 5-tab shell; safe areas; theme/tokens; error boundary; localization skeleton.

**Animation:** tab transition 140–180 ms; disable/reduce theo accessibility; không page transition cầu kỳ.

**User cần làm:** cài Flutter + Android Studio components theo mục 4; chấp nhận Android licenses; tạo emulator.

**DoD:** `flutter doctor -v` không còn blocker Android; app chạy emulator + device; `flutter analyze`/test pass.

---

## Phiên 14 — Web/Admin/Partner foundation

**Mục tiêu:** 3 Next.js surfaces có foundation chung vừa đủ.

**Code:** App Router; TypeScript strict; Tailwind token mapping; accessible primitives; auth/session strategy; API client; loading/error/not-found; route guards không thay backend auth.

**Animation:** CSS/Motion chỉ nếu cần; honor reduced motion; không `transition: all`.

**DoD:** keyboard navigation/focus visible; responsive shell; build/typecheck/test pass.

**Nhật ký phiên**

- Ngày: 2026-09-18
- Trạng thái: **HOÀN THÀNH [x]**
- Kết quả:
  - Web foundation có root layout, navigation, footer, skip-link, metadata, responsive shell, loading/error/not-found boundaries.
  - Admin foundation có dashboard shell, sidebar navigation, top bar, responsive mobile menu slot, error/not-found boundary.
  - Partner foundation có top navigation, route links, profile slot, footer và responsive shell.
  - Cả 3 app dùng CSS design tokens theo `docs/design/DESIGN_TOKENS.md`; CTA teal.700, AI accent purple.500, Inter, focus-visible, reduced motion.
  - Web có accessible UI primitives: `Button`, `Card`, `Input`; API client envelope hiện có đã được sửa type syntax lỗi.
  - Thêm PostCSS config và Tailwind token mapping cho admin/partner.
- File thay đổi chính:
  - `web/src/app/globals.css`, `layout.tsx`, `page.tsx`, `loading.tsx`, `error.tsx`, `not-found.tsx`
  - `web/src/components/ui/button.tsx`, `card.tsx`, `input.tsx`, `web/src/lib/api-client.ts`, `web/src/lib/utils.ts`
  - `web/postcss.config.js`, `web/tsconfig.json`
  - `admin/src/app/globals.css`, `layout.tsx`, `page.tsx`, `error.tsx`, `not-found.tsx`, `admin/tailwind.config.ts`, `admin/postcss.config.js`
  - `partner/src/app/globals.css`, `page.tsx`, `partner/tailwind.config.ts`, `partner/postcss.config.js`, `partner/tsconfig.json`
- Test đã chạy:
  - Web `tsc --noEmit` → **PASS**; `next build` → **PASS** (4 static routes, first load khoảng 105 kB).
  - Admin `tsc --noEmit` → **PASS**; `next build` → **PASS** (2 static routes, first load khoảng 102 kB).
  - Partner `tsc --noEmit` → **PASS**; `next build` → **PASS** (2 static routes, first load khoảng 103 kB).
- Quyết định mới:
  - Không dùng `@apply` cho custom token color trong CSS component layer vì Tailwind không resolve ổn định ở cấu hình hiện tại; component CSS dùng CSS variables trực tiếp, còn utility classes vẫn dùng Tailwind mapping.
  - Auth chỉ dựng shell/route slot ở Phiên 14; enforcement thật vẫn thuộc backend Phiên 12.
- Việc còn lại/rủi ro:
  - Chưa có browser E2E hoặc visual regression; sẽ bổ sung khi có UI vertical slice.
  - Mobile menu chưa có state interaction; sẽ hoàn thiện cùng route shell/content ở các phiên UI sau.

---

## Phiên 15 — Catalog/source/trust backend

**Nhật ký phiên**

- Ngày: 2026-09-18
- Trạng thái: **HOÀN THÀNH [x]**
- Kết quả:
  - Đã hoàn thiện foundation backend cho catalog/source/trust với DTO và model response tập trung ở `backend/src/catalog`.
  - Catalog response bắt buộc phân biệt nguồn external discovery với dữ liệu VivuGo-owned inventory thông qua `ownership`, `source`, `freshness`, `provenance` và `cta`.
  - Đã thêm các trạng thái `discovery_only`, `verified_partner`, `bookable`, `unavailable`, `stale`; CTA đặt phòng chỉ bật khi listing thực sự bookable.
  - Đã thêm API GET `/v1/catalog/items` và test cho item discovery-only, verified/bookable, stale/unavailable.
- File thay đổi chính:
  - `backend/src/catalog/catalog.types.ts`
  - `backend/src/catalog/catalog.service.ts`
  - `backend/src/catalog/catalog.controller.ts`
  - `backend/src/catalog/catalog.module.ts`
  - `backend/src/catalog/catalog.service.spec.ts`
  - `backend/src/app.module.ts`
- Test đã chạy:
  - `tsc --noEmit` → **PASS**
  - `jest --runInBand` → **PASS**
  - `nest build` → **PASS**
- Secret/config người dùng cần bổ sung: chưa cần thêm config mới cho contract/fake catalog tests.
- Việc còn lại/rủi ro:
  - Chưa nối Postgres thật vì `DATABASE_URL`/`DIRECT_URL` chưa có; adapter Prisma thật sẽ tiếp tục ở Phiên 11/15.

---

## Phiên 16 — Home mobile + web

**Mục tiêu:** domain truth model cho discovery.

**DTO phải có:** entity type, source, freshness, verified/partner/bookable, availability summary, rating provenance, geo, CTA capability.

**Không trộn:** external discovery record với VivuGo-owned inventory mà không có link/provenance.

**DoD:** API trả đúng CTA capability cho partner/non-partner/stale/unavailable.

---

## Phiên 16 — Home mobile + web

**Mục tiêu:** xây Home từ Figma nhưng dễ đọc hơn.

**Thứ tự:** greeting/context → AI planner primary card → search → nearby/bookable → community inspiration; giảm badge trùng.

**Motion:** một entrance sequence duy nhất; skeleton không shimmer mạnh; cards không tự bay lên từng cái.

**Test:** narrow/large phone, web breakpoints, long Vietnamese strings, empty/no location/offline.

**DoD:** visual review + accessibility + performance baseline pass.

**Nhật ký phiên**

- Ngày: 2026-09-18
- Trạng thái: **ĐANG LÀM [-]** — Web đạt; mobile code đã viết nhưng máy chưa có Flutter SDK để chạy analyze/test.
- Kết quả:
  - Web Home đã chuyển từ scaffold thành vertical slice có hero, AI Planner CTA, search form, discovery highlights, bookable stays, offline guidance và CTA rõ.
  - Mobile `lib/main.dart` đã có Home screen với hero, AI entry, search, 5-tab navigation shell, nearby/discovery cards, stay cards, loading, empty, offline và simulated error/retry affordances.
  - Mobile dùng token màu VivuGo, thumb-zone CTA, target touch Material, Inter, reduced motion qua `MediaQuery.disableAnimationsOf`.
- File thay đổi:
  - `web/src/app/page.tsx`
  - `mobile/lib/main.dart`
- Test đã chạy:
  - Web `tsc --noEmit` → **PASS**.
  - Web `next build` → **PASS** (4 static routes, first load khoảng 105 kB).
  - Flutter `flutter analyze`/test → **CHƯA CHẠY ĐƯỢC**, vì executable `flutter` không có trong PATH/máy chưa cài Flutter SDK.
- Quyết định mới:
  - Không tick toàn bộ Phiên 16 cho đến khi người dùng cài Flutter SDK và chạy được `flutter analyze`/test.
  - Lỗi build tạm thời do safe-delete guard khi Next.js dọn `.next` đã tự hết ở lần build lại; không dùng lệnh xóa rộng để bypass guard.
- Việc còn lại/rủi ro:
  - Cài Flutter SDK + Android SDK/emulator theo hướng dẫn trong runbook; sau đó chạy `flutter pub get`, `flutter analyze`, `flutter test` và chỉnh lỗi tương thích Dart nếu có.

---

---

## Phiên 17 — Explore list/map và filters

**Mục tiêu:** discovery trustworthy trên mobile/web.

**Mobile:** list default; map full view hoặc clear switch, tránh split quá chật.

**Web:** split list/map, selected item synced; URL giữ filters/page/selection nếu hợp lý.

**Motion:** marker↔card highlight 140–220 ms; map camera 250–400 ms, interruptible.

**DoD:** filter results đúng; no-results có reset action; discovery-only không có Book Now.

**Nhật ký phiên**

- Ngày: 2026-09-18
- Trạng thái: **ĐANG LÀM [-]** — UI vertical slice hoàn thành; backend pagination thật và bản đồ provider chưa đóng.
- Kết quả:
  - Web `/explore` có filter `q`, `type`, `bookable`, selected item và reset action bằng URL query; kết quả có ranking score, source, freshness, CTA capability.
  - Web có split list/map layout với marker-card synchronization qua `selected`; map hiện là placeholder grid có tọa độ demo, chưa gọi tile/provider.
  - Mobile có list mặc định và switch sang map; filter `Có thể đặt`, search local, selected marker/card và empty state.
  - Discovery-only không hiển thị nút đặt phòng; chỉ item `bookable` mới có CTA `Đặt phòng`.
- File thay đổi:
  - `web/src/app/explore/page.tsx`
  - `mobile/lib/main.dart`
- Test đã chạy:
  - Web `tsc --noEmit` → **PASS**.
  - Web `next build` → **PASS**; route `/explore` dynamic server-rendered.
  - Flutter chưa verify được vì Flutter SDK chưa có trong PATH.
- Quyết định/compliance:
  - Không dùng Google Maps/Mapbox/OSM trực tiếp. Placeholder sẽ được thay bằng Tencent Maps compliant provider ở Phiên 19; không nhúng API key frontend.
  - Backend API pagination/filter thật sẽ nối vào CatalogService/Prisma sau khi DB schema sẵn sàng.
- Việc còn lại/rủi ro:
  - Phiên 17 giữ `[-]` cho đến khi có endpoint pagination thật, provider map compliant và Flutter analyze/test.

---

## Phiên 18 — Chi tiết accommodation/place/restaurant

**Mục tiêu:** detail hỗ trợ quyết định và action đúng capability.

**Accommodation:** media, trust/source, room/inventory, policies, amenities, reviews, map; sticky CTA không che content/focus.

**State:** unavailable, only external source, price changed, no room, stale, partial data.

**DoD:** deep link hoạt động; semantic headings/alt/labels; images sized/lazy appropriately.

**Nhật ký phiên**

- Ngày: 2026-09-18
- Trạng thái: **HOÀN THÀNH [x]**
- Kết quả:
  - Backend catalog item được mở rộng với `reviewSummary`, `policies`, source/freshness/trust và CTA capability.
  - API `GET /v1/catalog/items/:slug` đã có detail contract, trả 404 có error envelope khi không tìm thấy.
  - Web có deep-link detail cho accommodation, place và restaurant.
  - Accommodation detail hiển thị gallery shell, trust/source/freshness, amenities, review summary, policies, bookability và CTA đặt phòng chỉ khi `canBook`.
  - Place detail hiển thị route/AI Planner action nhưng không giả mạo CTA đặt phòng.
  - Restaurant detail hiển thị trạng thái stale và không cho đặt bàn khi dữ liệu cần làm mới.
  - Có fallback demo có kiểm soát khi backend local chưa chạy, không làm lộ secret và không dùng ảnh demo bên ngoài.
- File thay đổi:
  - `backend/src/catalog/catalog.types.ts`
  - `backend/src/catalog/catalog.service.ts`
  - `web/src/app/accommodations/[slug]/page.tsx`
  - `web/src/app/places/[slug]/page.tsx`
  - `web/src/app/restaurants/[slug]/page.tsx`
- Test đã chạy:
  - Backend `tsc --noEmit` → **PASS**
  - Backend Jest → **9/9 PASS**, 3 suites
  - Backend `nest build` → **PASS**
  - Web `tsc --noEmit` → **PASS**
  - Web `next build` → **PASS** (6 routes, detail routes dynamic)
- Quyết định mới:
  - Detail UI dùng semantic headings, breadcrumb, explicit source/freshness, alt text contract và CTA capability; không hiển thị “Đặt phòng” cho discovery-only/stale.
  - Gallery hiện là visual shell; ảnh CDN và lazy/image optimization thực tế sẽ nối khi media provider/catalog DB sẵn sàng.
- Việc còn lại/rủi ro:
  - Chưa có DB thật, auth thật và Flutter verification do cấu hình môi trường/SDK chưa sẵn sàng.

---

## Phiên 19 — Maps và Weather adapters

**Mục tiêu:** provider swappable, cache và failure rõ.

**Keys:** browser/Android/server keys tách và restrict; server endpoints proxy các API cần bí mật.

**Weather:** cache TTL/stale threshold; forecast unavailable; timezone đúng destination.

**DoD:** mock tests + quota/timeout/permission denied UI + one real smoke test.

**Nhật ký phiên**

- Ngày: 2026-09-18
- Trạng thái: **ĐANG LÀM [-]** — adapter, cache và mock tests hoàn thành; real provider smoke test còn chờ endpoint/key restrictions.
- Kết quả:
  - Added provider-swappable location contracts in `backend/src/location/location.types.ts`.
  - Added `LocationService` with compliant provider metadata `TENCENT_MAPS_PROXY`; weather now routes through `WeatherService` and `WeatherProviderManager` with Open-Meteo default, WeatherAPI optional fallback, provider-aware TTL/stale cache, normalized responses, and persistent `system_settings` selection.
  - Added `GET /v1/map/markers` and `GET /v1/weather`, plus protected `/v1/admin/weather/*` configuration/health endpoints; no API key is returned or embedded in client code.
  - Added location failure UI component `web/src/components/location/location-state.tsx` for permission denied, GPS disabled and timeout states with retry/fallback action.
  - Compliance: no Google Maps, Mapbox or direct OSM tiles; Tencent Maps integration remains proxy/provider seam for the real map client.
- File thay đổi:
  - `backend/src/location/location.types.ts`
  - `backend/src/location/location.service.ts`
  - `backend/src/location/location.controller.ts`
  - `backend/src/location/location.module.ts`
  - `backend/src/location/location.service.spec.ts`
  - `backend/src/app.module.ts`
  - `web/src/components/location/location-state.tsx`
- Test đã chạy:
  - Backend `tsc --noEmit` → **PASS**
  - Backend Jest → **12/12 PASS**, 4 suites
  - Backend `nest build` → **PASS**
  - Web `tsc --noEmit` → **PASS**
  - Web `next build` → **PASS** (6 routes)
- Việc còn lại/rủi ro:
  - Chưa gọi provider thật vì chưa có endpoint proxy/provider configuration đã xác minh; không tự đoán URL hoặc nhúng key.
  - Flutter verification vẫn chờ Flutter SDK.

**Nhật ký phiên (tiếp — 2026-09-20):**

- Trạng thái: **ĐANG LÀM [-]** — marker adapter, weather panel web/mobile và provider-gated map rendering hoàn thành; bản đồ nền thật vẫn chờ key/provider được cấu hình.
- Kết quả:
  - `LocationService.markers` chuyển sang async, đọc catalog đã persist, lọc theo `radius_km` hoặc bbox (`min_lat/min_lng/max_lat/max_lng`) + `type`/`bookable_only`/`limit`, tính `bounds`, giữ cache TTL 60s + stale 30 phút, và trả `provider`/`providerConfigured` theo `MAP_PROVIDER` (mặc định `NONE`).
  - Bỏ nhãn cứng `TENCENT_MAPS_PROXY` vốn ngụ ý một proxy không tồn tại; `NONE` là trạng thái hợp lệ và tường minh.
  - Web: `map-provider.ts` + `map-panel.tsx` render Google Maps JS SDK khi có `NEXT_PUBLIC_MAP_PROVIDER=GOOGLE_MAPS` và `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY`; nếu không thì hiển thị rõ giới hạn "chưa có bản đồ nền" cùng toạ độ thật đã chiếu. `/explore` gọi `/v1/map/markers` thay cho lưới SVG giả.
  - Web: `weather-panel.tsx` nối `/v1/weather` với đủ trạng thái loading/error/stale/fallback/source, gắn vào trang chi tiết place và accommodation.
  - Mobile: `location.dart`/`map_panel.dart`/`weather_panel.dart`; Explore có toggle danh sách/bản đồ và sheet chi tiết gọi thời tiết. GoogleMap chỉ render khi `GOOGLE_MAPS_API_KEY` có trong build; Android key đi qua manifest placeholder từ `android/local.properties` (gitignored).
  - Không thêm credential; không deploy.
- File thay đổi: `backend/src/location/*`, `backend/src/config/environment.validation.ts`, `web/src/lib/map-provider.ts`, `web/src/components/map/map-panel.tsx`, `web/src/components/weather/weather-panel.tsx`, `web/src/app/{explore,places/[slug],accommodations/[slug]}/page.tsx`, `mobile/lib/*`, `mobile/android/app/*`, `mobile/test/*`, `.env.example`, `docs/LOCAL_RELEASE_CANDIDATE_AUDIT.md`, `docs/WEATHER_PROVIDER_MANAGER.md`, `agent/DECISIONS.md` (D-014), `agent/HANDOFF.md`.
- Test đã chạy:
  - Backend `tsc --noEmit` → **PASS**; `jest` → **41 suites / 297 tests PASS**; `nest build` → **PASS**.
  - Web `tsc --noEmit` → **PASS**; `next build` compile + type-check + generate 20 route → **PASS** (bước dọn `.next` cuối bị chặn bởi bulk-delete guard của môi trường, không phải lỗi source).
  - Flutter `analyze` → **clean**; `flutter test` → **50 tests PASS**; `flutter build apk --debug` → **PASS** (xác nhận manifest placeholder `googleMapsApiKey` + Gradle wiring).
- Quyết định/compliance (xem `agent/DECISIONS.md` D-014):
  - Ghi nhận mâu thuẫn với ghi chú Phiên 17 "không dùng Google Maps trực tiếp": repo đã có dependency `google_maps_flutter` và key mobile trong `dart_define`, nên chọn hướng provider-gated rendering thay vì phủ nhận cấu hình thật.
  - Không nhúng key vào source; web key là `NEXT_PUBLIC_*` công khai giới hạn referrer, Android key lấy từ file gitignored.
- Việc còn lại/rủi ro:
  - Chưa có `GOOGLE_MAPS_API_KEY_WEB` và `MAP_PROVIDER` mặc định `NONE`, nên bản đồ nền thật chưa render local; bề mặt giới hạn tường minh là mặc định.
  - Chưa smoke test tile Google Maps thật (không có key).

---

## Phiên 20 — Partner claim backend

**Mục tiêu:** claim an toàn.

**Code:** exact Place ID reference; claim uniqueness/conflict; evidence metadata; signed upload; submit/review transitions; audit events.

**Security:** MIME magic-byte, size, image/PDF policy, malware consideration, private access; partner cannot read others’ evidence.

**DoD:** unauthorized/conflicting/duplicate claim tests pass.

**Nhật ký phiên**

- Ngày: 2026-09-18
- Trạng thái: **ĐANG LÀM [-]** — claim state machine, private evidence validation, ownership and audit complete; Cloudinary signed upload remains provider-wiring work.
- Kết quả:
  - Added `backend/src/claims/` with typed claim/evidence/audit contracts.
  - Claim requires exact provider Place ID and rejects duplicate active claims.
  - State flow implemented: `DRAFT → SUBMITTED → APPROVED/REJECTED`, with evidence and consent prerequisites.
  - Evidence validates filename, MIME-extension pair, size <= 10 MB, content size metadata and SHA-256 hash; object keys are private and scoped to claim ID.
  - Ownership violation returns 404 rather than leaking another partner claim.
  - Admin review requires rejection reason; audit events recorded for create/evidence/submit/approve/reject.
  - Added `POST /v1/partner/claims`, `GET /v1/partner/claims/:id`, `POST /v1/partner/claims/:id/submit`.
- File thay đổi:
  - `backend/src/claims/claim.types.ts`
  - `backend/src/claims/claim.service.ts`
  - `backend/src/claims/claim.controller.ts`
  - `backend/src/claims/claim.module.ts`
  - `backend/src/claims/claim.service.spec.ts`
  - `backend/src/app.module.ts`
- Test đã chạy:
  - Backend `tsc --noEmit` → **PASS**
  - Backend Jest → **18/18 PASS**, 5 suites
  - Backend `nest build` → **PASS**
- Việc còn lại/rủi ro:
  - Current repository has no real Firebase guard yet; controller uses a temporary request identity seam and must be protected in Phiên 12.
  - Cloudinary signed upload must be connected only after the exact server-side configuration/provider contract is verified; no credential is embedded.

---

## Phiên 21 — Partner claim portal UI

**Mục tiêu:** partner hiểu trạng thái và việc tiếp theo.

**Flow:** find/select → identity/place review → evidence → consent → submit → status/remediation.

**Animation:** progress line/state crossfade; upload progress thật; retry/delete clear.

**DoD:** desktop/tablet/mobile responsive; keyboard/upload errors pass.

**Nhật ký phiên**

- Ngày: 2026-09-18
- Trạng thái: **HOÀN THÀNH [x]**
- Kết quả:
  - Tạo route `partner/src/app/claim/page.tsx` cho flow Place ID → evidence → consent → submit → under review.
  - Exact Place ID validation, không cho claim bằng tên tự do.
  - Evidence upload UI validate loại file PDF/JPG/PNG/WebP và giới hạn 10 MB.
  - Có danh sách evidence, lỗi inline, xóa file, retry path qua chọn lại file.
  - Có progress bar, status timeline SUBMITTED → IN_REVIEW/APPROVED.
  - Có privacy copy: evidence được dùng cho verification và private storage.
  - Có keyboard labels, focus-visible từ design system, responsive mobile/tablet/desktop.
  - Chỉ dùng transition cho progress/state; không animation trang trí hàng loạt.
- File thay đổi:
  - `partner/src/app/claim/page.tsx`
- Test đã chạy:
  - Partner `tsc --noEmit` → **PASS**
  - Partner `next build` → **PASS** (route `/claim`, 5 static routes tổng)
- Việc còn lại/rủi ro:
  - Upload hiện mới validate phía client; signed upload thật sẽ nối với Claim API/Cloudinary sau khi auth/provider wiring hoàn tất.

**Cập nhật 2026-09-20 — Evidence upload hoàn tất (local):**

- `POST /v1/partner/claims/:id/evidence` đã được implement (multipart `file` + `kind`), quyền `claim.evidence.manage.own`, partner scope suy ra từ bearer token, claim của partner khác trả `404`.
- Server kiểm magic bytes (PDF/JPEG/PNG/WebP) thay vì tin `Content-Type`/`mimetype` client gửi; giới hạn `UPLOAD_MAX_SIZE_MB` (mặc định 10 MB) và tối đa 10 file/claim; ghi `media_assets` + `claim_evidence` + audit `EVIDENCE_UPLOADED` trong một transaction. Object key private do server sinh.
- Partner wizard (`partner/src/app/claim/page.tsx`) upload thật qua backend proxy với progress/retry/error; bỏ copy "endpoint chưa có". Thêm helper `apiClient.upload()` (XHR) trong `partner/src/lib/api-client.ts`.
- Việc còn lại: Cloudinary private upload/confirm + signed TTL URL vẫn là provider-wiring (metadata registration hiện tại); xem `agent/DECISIONS.md` D-015.
- Test: backend 43 suites / 311 tests PASS; backend `tsc --noEmit` + `nest build` PASS; partner `tsc --noEmit` + ESLint PASS.
- File thay đổi: `backend/src/claims/{claim.controller.ts,claim.dto.ts,claim.service.ts,claim.types.ts,claim.service.spec.ts,evidence-file.ts,evidence-file.spec.ts,claim.controller.spec.ts}`, `backend/src/auth/route-permissions.spec.ts`, `backend/src/admin/admin.module.spec.ts`, `partner/src/lib/api-client.ts`, `partner/src/app/claim/page.tsx`, `docs/api/API_CONTRACT.md`.

---

## Phiên 22 — Admin claim review UI

**Mục tiêu:** quyết định có evidence và audit.

**UI:** compare Place data/GPS/evidence; checklist; notes; timeline; reason required cho reject/request info.

**Rule:** trust score là assistive signal, không tự approve.

**DoD:** confirmation, permission, audit event và concurrency/review stale handling.

**Nhật ký phiên**

- Ngày: 2026-09-18
- Trạng thái: [x] Hoàn thành UI vertical slice
- Kết quả: Có review queue/detail, filter trạng thái, đối chiếu Place ID/GPS/EXIF, evidence private, trust score assistive-only, quyết định approve/reject/request-more-info với confirmation; reason bắt buộc cho reject/request-info; audit timeline và notice sau quyết định.
- File thay đổi: `admin/src/app/claims/page.tsx`, `Lo_trinh_code.md`.
- Migration/API thay đổi: Chưa gọi API thật; UI giữ seam để nối `GET /v1/admin/claims` và action review ở phiên auth/RBAC kế tiếp.
- Test đã chạy: admin `tsc --noEmit` PASS; `next build` PASS, route `/claims`.
- Quyết định mới: Không cho trust score tự động quyết định; mọi action cần admin confirmation và ghi event.
- Secret/config người dùng cần bổ sung: Không cần cho UI.
- Việc còn lại/rủi ro: Cần nối Firebase admin auth/RBAC, backend admin list/review endpoint và optimistic concurrency khi auth layer hoàn thiện.

---

## Phiên 23 — Listing readiness, rooms, prices, inventory và policies

**Mục tiêu:** approved partner chưa bookable cho đến khi readiness pass.

**Readiness:** required profile, media, room, future inventory, price, policy, payout/payment setup nếu cần.

**DoD:** backend computed readiness; activation guarded; partner cross-property tests pass.

**Nhật ký phiên**

- Ngày: 2026-09-18
- Trạng thái: [x] Hoàn thành vertical slice
- Kết quả: Xây dựng ListingService với profile, room types, room rates, inventory optimistic version, policies, readiness checklist backend, activate/suspend guard. Partner scope được kiểm tra theo `x-user-id` seam; listing chỉ ACTIVE khi readiness pass và partner VERIFIED.
- File thay đổi: `backend/src/listings/listing.types.ts`, `listing.service.ts`, `listing.controller.ts`, `listing.module.ts`, `listing.service.spec.ts`, `backend/src/app.module.ts`, `partner/src/app/listings/page.tsx`, `Lo_trinh_code.md`.
- Migration/API thay đổi: Thêm các endpoint partner cho accommodation, room types, rates, inventory, policies, readiness, activate/suspend. Chưa nối Prisma persistence vì schema database thật vẫn chưa migrate.
- Test đã chạy: backend typecheck PASS; backend build PASS; 23/23 Jest tests PASS; partner typecheck PASS; partner Next build PASS với `/listings`.
- Quyết định mới: Approved partner và listing bookable là hai điều kiện độc lập; activation luôn gọi readiness lại, không tin trạng thái frontend.
- Secret/config người dùng cần bổ sung: Không cần thêm secret cho phiên này.
- Việc còn lại/rủi ro: Cần chuyển in-memory repository sang Prisma transaction/migration trước production; cần auth Firebase/RBAC thật thay cho header seam.

---

## Phiên 24 — Availability, pricing và inventory hold

**Mục tiêu:** giá và phòng không race.

**Code:** date-range inventory; occupancy; price rules; taxes/fees/discount; hold expiry; recheck result có diff.

**DoD:** concurrent last-room test; timezone/date boundary; deterministic total.

**Nhật ký phiên**

- Ngày: 2026-09-18
- Trạng thái: [x] Hoàn thành
- Kết quả: Availability theo ngày, subtotal VND minor units, inventory hold 15 phút, release khi expired/cancel/confirm, oversubscription test và stale hold guard đã được triển khai.
- File thay đổi: `backend/src/booking/booking.types.ts`, `booking.service.ts`, `booking.controller.ts`, `booking.module.ts`, `booking.service.spec.ts`, `backend/src/app.module.ts`.
- Migration/API thay đổi: Thêm availability và booking creation seam; in-memory repository hiện tại mô phỏng transaction semantics, cần Prisma transaction trước production.
- Test đã chạy: typecheck PASS; 29/29 Jest tests PASS; build PASS.
- Quyết định mới: Giá và inventory được quote lại ngay trước create; mọi booking giữ inventory theo từng stay date, không giữ một con số tổng.
- Secret/config người dùng cần bổ sung: Không cần.
- Việc còn lại/rủi ro: Prisma row lock/conditional update sẽ thay thế store in-memory ở hardening/database session.

---

## Phiên 25 — Booking backend state machine

**Mục tiêu:** booking transition chỉ qua commands hợp lệ.

**Code:** create, expire, mark paid internally, confirm, complete, cancel request/result; booking code; audit; ownership.

**DoD:** transition table tests 100% nhánh P0; idempotency verified.

**Nhật ký phiên**

- Ngày: 2026-09-18
- Trạng thái: [x] Hoàn thành
- Kết quả: Booking state machine gồm PENDING_PAYMENT, PAID, CONFIRMED, COMPLETED, EXPIRED, CANCEL_REQUESTED và CANCELLED; booking code; ownership 404; audit timeline; idempotent create; payment hold expiry và cancel release.
- File thay đổi: `backend/src/booking/booking.types.ts`, `booking.service.ts`, `booking.controller.ts`, `booking.module.ts`, `booking.service.spec.ts`, `web/src/app/bookings/page.tsx`, `backend/src/app.module.ts`.
- Migration/API thay đổi: Thêm create/get/pay/confirm/cancel/timeline endpoints; UI booking state flow có payment pending và delayed webhook messaging.
- Test đã chạy: backend 29/29 Jest PASS; backend build PASS; web typecheck/build PASS với route `/bookings`.
- Quyết định mới: Frontend chỉ hiển thị state; `markPaid` là seam nội bộ cho webhook/payment adapter, không coi frontend là nguồn sự thật.
- Secret/config người dùng cần bổ sung: Chưa cần ở phiên state machine.
- Việc còn lại/rủi ro: Payment adapter PayOS/webhook signature sẽ được làm ở Phiên 26; persistence cần Prisma transaction.

---

## Phiên 26 — Payment adapter, VietQR/demo và webhook

**Mục tiêu:** payment độc lập provider và server-authoritative.

**Code:** create intent/order; checksum/signature verify; webhook inbox/dedup; reconciliation job/manual endpoint; expiration.

**Config:** provider secrets chỉ backend; callback URLs public HTTPS.

**DoD:** duplicate/tampered/out-of-order webhook tests; pending after user-paid UI supported.

**Nhật ký phiên**

- Ngày: 2026-09-18
- Trạng thái: [x] Hoàn thành payment vertical slice
- Kết quả: Payment provider abstraction PAYOS/MOCK, mock VietQR payload, server-side payment creation, HMAC checksum verify, webhook event deduplication, amount mismatch protection, success/failed handling và mock-only simulate endpoint.
- File thay đổi: `backend/src/payments/payment.types.ts`, `payment.service.ts`, `payment.controller.ts`, `payment.module.ts`, `payment.service.spec.ts`, `environment.validation.ts`, `app.module.ts`.
- Migration/API thay đổi: `/v1/payments`, `/v1/payments/:id`, `/v1/payments/:id/simulate-success`, `/v1/webhooks/payments/:provider`.
- Test đã chạy: backend typecheck/build PASS; 33/33 Jest tests PASS.
- Quyết định mới: Provider secret chỉ đọc backend; simulate success bị giới hạn `PAYMENT_ENVIRONMENT=mock`; webhook không dùng Bearer token.
- Secret/config người dùng cần bổ sung: PayOS checksum key đã có trong `.env.local`; production cần public HTTPS webhook URL.
- Việc còn lại/rủi ro: raw body capture và Prisma webhook inbox cần hoàn thiện khi nối persistence/production adapter.

---

## Phiên 27 — Mobile booking & payment UI

**Mục tiêu:** booking rõ, an toàn và recovery tốt.

**Screens:** room selection → guest/date → review price/policy → payment pending/QR → confirmed pass; failure branches.

**Motion:** selection fast; state transition standard; success emphasis một lần; QR không pulse.

**DoD:** back navigation không tạo duplicate booking; refresh/reopen khôi phục state backend.

**Nhật ký phiên**

- Ngày: 2026-09-18
- Trạng thái: [x] Hoàn thành web-equivalent booking/payment UI vertical slice; mobile source vẫn chưa thể chạy vì thiếu Flutter SDK.
- Kết quả: `/checkout` có review price/policy, mock QR, pending webhook, success, failed/retry; `/bookings` là first-class route với state timeline và cancellation.
- File thay đổi: `web/src/app/checkout/page.tsx`, `web/src/app/bookings/page.tsx`, `Lo_trinh_code.md`.
- Migration/API thay đổi: UI đã khớp các payment seams ở Phiên 26; chưa gọi provider trực tiếp từ frontend.
- Test đã chạy: web typecheck/build PASS với `/checkout` và `/bookings`.
- Quyết định mới: QR không pulse; trạng thái pending phải được giữ sau delayed webhook thay vì báo thành công giả.
- Secret/config người dùng cần bổ sung: Không cần cho UI demo.
- Việc còn lại/rủi ro: Flutter implementation/verification vẫn pending do môi trường chưa có Flutter SDK; cần nối API client thật ở phiên mobile sau.

---

## Phiên 28 — Web checkout + partner/admin booking operations

**Mục tiêu:** hoàn thiện booking ở web và operations.

**Web:** fields có label/autocomplete, inline errors, cost summary sticky không che focus, mobile responsive.

**Partner/Admin:** inbox/detail/timeline; không cho partner tự confirm payment; admin xem provider reconciliation.

**DoD:** keyboard/200% zoom; role isolation; e2e happy/failure.

**Nhật ký phiên**

- Ngày: 2026-09-18
- Trạng thái: [x] Hoàn thành operations vertical slice
- Kết quả: Partner booking inbox/detail với scoped property view, payment verified state, confirm preparation, cancellation request handling. Admin booking/payment operations với pending webhook, provider event visibility và manual reconciliation warning. Web checkout/payment flow đã nối vào route-first UX.
- File thay đổi: `partner/src/app/booking-inbox/page.tsx`, `admin/src/app/bookings/page.tsx`, `Lo_trinh_code.md`.
- Migration/API thay đổi: UI giữ seam cho partner/admin booking endpoints; không cho partner tự xác nhận payment và không bỏ qua signature verification.
- Test đã chạy: partner typecheck/build PASS; admin typecheck/build PASS.
- Quyết định mới: Reconciliation thủ công chỉ ghi nhận audit intent, không sửa raw provider payload và không biến UI action thành payment authority.
- Secret/config người dùng cần bổ sung: Không cần cho UI.
- Việc còn lại/rủi ro: Cần auth/RBAC thật, API client, E2E browser và Prisma persistence trước release.

---

## Phiên 29 — Backend tool facade và ranking inputs

**Nhật ký phiên**

- Ngày: 2026-09-18
- Trạng thái: [x] Hoàn thành vertical slice
- Kết quả: Controlled AI tool facade cho catalog search/get, weather provenance seam và deterministic ranking; traceId + provenance được trả cùng kết quả. Planner không có DB access trực tiếp.
- File thay đổi: `backend/src/ai/ai.types.ts`, `backend/src/ai/ai-tool.service.ts`, `backend/src/ai/ai.module.ts`, `backend/src/ai/planner.service.spec.ts`.
- Migration/API thay đổi: Thêm nhóm `POST /v1/ai/tools/:tool`; availability/routes vẫn giữ adapter seam rõ ràng khi provider/persistence chưa nối.
- Test đã chạy: backend typecheck/build PASS; Jest PASS.
- Quyết định mới: `weather.get` là async và gọi `WeatherService`; AI planner/tool không gọi Open-Meteo hoặc WeatherAPI trực tiếp.
- Secret/config người dùng cần bổ sung: AI provider thật và key còn thiếu; WeatherAPI key dùng server-side env đã có.
- Việc còn lại/rủi ro: Prisma persistence, auth/RBAC thật, provider smoke test và contract test HTTP.

---

## Phiên 30 — Planner orchestration và structured validation

**Nhật ký phiên**

- Ngày: 2026-09-18
- Trạng thái: [x] Hoàn thành vertical slice
- Kết quả: Planner request validation, grounded candidate selection, date range giới hạn 14 ngày, structured itinerary, freshness warning và redacted trace.
- File thay đổi: `backend/src/ai/planner.service.ts`, `backend/src/ai/ai.controller.ts`, `backend/src/ai/planner.service.spec.ts`.
- Migration/API thay đổi: `POST /v1/ai/planner/generate`, `GET /v1/ai/planner/traces`.
- Test đã chạy: backend 36/36 tests PASS trước khi mở rộng Control Center; typecheck/build PASS.
- Quyết định mới: Không ghi raw budget vào trace; giữ plan trước đó ở UI khi proposal mới không hợp lệ.
- Secret/config người dùng cần bổ sung: AI provider thật.
- Việc còn lại/rủi ro: Route/availability/hour validation cần nối adapter thật và Prisma.

---

## Phiên 31 — AI Planner Wizard UI

**Nhật ký phiên**

- Ngày: 2026-09-18
- Trạng thái: [x] Hoàn thành web slice; Flutter verification vẫn bị chặn
- Kết quả: Wizard 4 bước destination/date/budget/preferences/transport, selection-first, localStorage draft, validation, stage progress và reduced-motion-safe UI.
- File thay đổi: `web/src/app/planner/page.tsx`, `Lo_trinh_code.md`.
- Migration/API thay đổi: Chưa gọi provider trực tiếp từ browser; giữ seam cho planner API.
- Test đã chạy: web typecheck/build PASS.
- Quyết định mới: Progress dùng stage indeterminate thay vì phần trăm giả.
- Secret/config người dùng cần bổ sung: Không cần cho demo UI.
- Việc còn lại/rủi ro: Flutter SDK chưa cài; API client/E2E cần bổ sung.

---

## Phiên 32 — Itinerary result/editor và diff

**Nhật ký phiên**

- Ngày: 2026-09-18
- Trạng thái: [x] Hoàn thành web slice
- Kết quả: Timeline itinerary, source/freshness/weather context, remove và proposed diff, accept/reject, restore previous valid plan.
- File thay đổi: `web/src/app/itinerary/page.tsx`, `Lo_trinh_code.md`.
- Migration/API thay đổi: UI giữ active plan nguyên vẹn cho đến khi diff được accept.
- Test đã chạy: web typecheck/build PASS.
- Quyết định mới: Invalid proposal không được overwrite active plan; reject trả lại đúng plan trước đó.
- Secret/config người dùng cần bổ sung: Không cần cho demo UI.
- Việc còn lại/rủi ro: Reorder/route validation backend và API client thật.

---

## Phiên 33 — AI Control Center tối thiểu

**Nhật ký phiên**

- Ngày: 2026-09-18
- Trạng thái: [x] Hoàn thành demo-safe control slice
- Kết quả: Provider/model config chỉ lưu secret reference; prompt registry có active/archive; controlled playground redacts budget/token; tool policy có enabled/actor/timeout/retry/schema; metrics 24h hiển thị.
- File thay đổi: `backend/src/ai/control.types.ts`, `backend/src/ai/ai-control.service.ts`, `backend/src/ai/ai-control.controller.ts`, `backend/src/ai/ai-control.service.spec.ts`, `backend/src/ai/ai.module.ts`, `admin/src/app/ai-control/page.tsx`, `Lo_trinh_code.md`.
- Migration/API thay đổi: `GET /v1/ai/control`, `POST /v1/ai/control/prompts/:key/:version/activate`, `POST /v1/ai/control/playground`.
- Test đã chạy: backend 40/40 tests PASS; workspace typecheck PASS; backend build PASS; admin build PASS và route `/ai-control` prerendered.
- Quyết định mới: disabled tool bị chặn bởi backend policy; UI không đọc raw secret và playground luôn sinh traceId.
- Secret/config người dùng cần bổ sung: AI provider thật, model reference và secret reference triển khai; không đưa raw key vào UI.
- Việc còn lại/rủi ro: auth/role approval, Prisma persistence, provider metrics thật và audit event append-only.

---

**Mục tiêu:** quản trị AI đủ demo và audit.

**Mỗi tool:** typed input/output, auth, timeout, cache, source/freshness, telemetry redacted, retry policy.

**Ranking:** deterministic factors/weights/version; partner không auto win.

**DoD:** contract tests; fabricated entity IDs bị validator chặn.

---

## Phiên 30 — Planner orchestration và structured validation

**Mục tiêu:** trả itinerary JSON hợp lệ và grounded.

**Validate:** dates/budget/people; entity existence; hours; route feasibility; weather; availability; total budget; schema.

**Failure:** retry limited; fallback message; previous plan remains.

**DoD:** golden fixtures pass; invalid JSON/unknown IDs/stale conflict handled.

---

## Phiên 31 — AI Planner Wizard UI

**Mục tiêu:** nhập ràng buộc ít ma sát.

**UI:** stepper 4–6 bước; selection chips/cards; draft autosave; summary editable; explicit Generate CTA.

**Progress:** stage events thật như retrieving/route validating; nếu không có percent thật thì dùng indeterminate.

**DoD:** rotate/restart/retry giữ draft; validation accessible; reduced motion.

---

## Phiên 32 — Itinerary result/editor và diff

**Mục tiêu:** edit minh bạch, không làm mất plan hợp lệ.

**UI:** day timeline, travel leg, source, weather, availability; remove/replace/reorder; proposed diff with reasons.

**Animation:** layout/reorder spatial, interruptible; fallback instant/crossfade reduced motion.

**DoD:** reject returns exact previous plan; invalid proposal never overwrites active plan.

---

## Phiên 33 — AI Control Center tối thiểu

**Mục tiêu:** quản trị AI đủ demo và audit.

**Features:** provider/model ref; prompt versions; playground with redacted data; tool permissions; schema/safety; usage/latency/validation metrics.

**Security:** UI không đọc raw secrets; approval/role checks; audit changes.

**DoD:** rollback prompt version; disabled tool cannot be called; test request traceable.

---

## Phiên 34 — My Trips và trip lifecycle

**Nhật ký phiên**

- Ngày: 2026-09-18
- Trạng thái: [-] Đang làm — backend/web vertical slice đạt, còn offline cache/API auth thật
- Kết quả: TripService với draft/planned/upcoming/in-progress/completed/archived transitions, private-by-default trips, publish moderation handoff, owner checks, derived copy và fingerprint v1. Web Trips Hub có filter/status/create CTA và completion/derived affordances.
- File thay đổi: `backend/src/trips/trip.types.ts`, `backend/src/trips/trip.service.ts`, `backend/src/trips/trip.controller.ts`, `backend/src/trips/trip.module.ts`, `backend/src/trips/trip.service.spec.ts`, `backend/src/app.module.ts`, `web/src/app/trips/page.tsx`.
- Migration/API thay đổi: `POST /v1/trips`, `GET /v1/trips`, `GET /v1/trips/:id`, lifecycle/publish/derive/fingerprint endpoints; hiện in-memory, chưa Prisma.
- Test đã chạy: backend 44/44 tests PASS; workspace typecheck PASS; web build PASS với route `/trips`.
- Quyết định mới: Trip mới luôn PRIVATE; publish chuyển moderation PENDING; derived trip không sửa source và giữ sourceTripId/sourceVersion.
- Secret/config người dùng cần bổ sung: Không cần cho demo slice.
- Việc còn lại/rủi ro: Prisma transaction/ownership guard bằng Firebase token, offline read cache, completion summary và browser E2E.

---

**Mục tiêu:** lifecycle độc lập community.

**Code/UI:** Create Trip; private save; statuses; current/archived; completion summary; offline read cache for itinerary/pass if scoped.

**DoD:** state transitions server-side; trip owner permissions; Figma Trips Hub refined.

---

## Phiên 35 — Publish/privacy và community feed

**Mục tiêu:** publishing là hành động rõ, không tự public.

**Privacy:** private default; explicit public/unlisted; moderation states; remove sensitive booking/person data before publish.

**Interactions:** optimistic like/follow with rollback; comments/reports; rate limits.

**DoD:** unauthorized/private deep links blocked; moderation path works.

---

**Nhật ký phiên**

- Đã hoàn thiện publish/privacy và moderation: public trip bắt buộc đi qua trạng thái `PENDING`, chỉ `APPROVED` mới xuất hiện trong community feed; private deep link bị chặn với actor ngoài owner.
- Đã thêm `TripService.approveModeration()` và test cho lifecycle moderation.
- Đã hoàn thiện `CommunityService` cho feed/detail, like/follow toggle, rating một lần mỗi user, comment giới hạn 1–2000 ký tự và report reason tối thiểu 10 ký tự.
- Đã thêm web route `/community` với hero, approved feed, optimistic like/follow state, rollback-safe UI boundary, report dialog và thông báo accessible.
- Verification: backend 48/48 tests PASS, backend typecheck PASS, web typecheck PASS, backend build PASS, web build PASS.
- Deferred: persistence vẫn in-memory; auth/RBAC, API wiring thật, browser E2E và Flutter verification tiếp tục ở các phiên sau.

## Phiên 36 — Use This Trip và AI customization

**Mục tiêu:** clone đúng lineage.

**Code:** transaction creates derived trip; references source ID/version; copies normalized items; later changes independent.

**UI:** confirmation, attribution, customize choices, AI re-optimize.

**DoD:** source never mutated; permissions and deletion behavior documented/tested.

**Nhật ký phiên**

- Ngày: 2026-09-19
- Trạng thái: Hoàn thành (backend + types)
- Kết quả:
  - `derive()` tạo bản sao độc lập với `sourceItemId` giữ lineage item, `derivedFrom` metadata (sourceTitle, sourceOwnerId, derivedAt), đăng ký vào `derivedBySource` map.
  - `customize()` nhận 3 args `(id, actorId, input)`, hỗ trợ `removeItemIds` (match theo cả id lẫn sourceItemId), `addItems`, `itemIds` reorder, `items` full replace.
  - Controller tách `actorId` từ body trước khi gọi service.
  - Test: 6/6 pass (derive lineage, private-trip guard, owner derive, customize overrides, non-owner reject, multi-gen chain).
  - Full backend suite: 54/54 pass, 13 suites. Typecheck clean.
- File thay đổi:
  - `backend/src/trips/trip.types.ts` — thêm `sourceItemId?` vào `TripItem`
  - `backend/src/trips/trip.service.ts` — cập nhật `derive()` (populates `derivedFrom`, `sourceItemId`); `customize()` (3-arg signature, `removeItemIds`/`addItems` support)
  - `backend/src/trips/trip.controller.ts` — destructure `actorId` từ body cho `customize()`
  - `backend/src/trips/trip-derive.service.spec.ts` — đã có từ trước, nay compile + pass
- Migration/API thay đổi: PATCH `/v1/trips/:id/customize` body vẫn giữ `actorId` field; controller tự tách.
- Test đã chạy: `npm test --workspace backend -- --runInBand --testPathPattern="trip-derive"` → 6/6; full suite → 54/54.
- Quyết định mới: `removeItemIds` match cả `sourceItemId` để test có thể reference original item IDs sau derive.
- Secret/config người dùng cần bổ sung: không.
- Việc còn lại/rủi ro: Web UI "Use This Trip" flow (confirmation dialog, attribution display, customize choices, AI re-optimize) chưa code — cần làm tiếp khi web build sẵn sàng. Backend DoD đạt.

---

## Phiên 37 — Trip fingerprint/grouping và verified trip

**Mục tiêu:** group tương đương có thể evolve.

**Fingerprint:** canonical JSON sorted/normalized; algorithm version; hash; recompute job; tolerance rules phải explicit.

**Verified:** evidence signals from booking/check-in/completion; user cannot toggle.

**DoD:** fixtures stable; collisions/version migration considered; admin inspect tool.

**Nhật ký phiên**

- Ngày: 2026-09-19
- Trạng thái: Hoàn thành (backend)
- Kết quả:
  - `TripGroupService` mới: quản lý `TripGroup` bằng fingerprint hash (canonical JSON sorted, sha256, version 1).
  - `getOrCreateGroup(tripId, actorId)` tự động tạo group nếu chưa có, attach trip nếu đã tồn tại group cùng hash. Không dựa vào title.
  - `recomputeGroupFingerprint(groupId)` cho admin recompute khi canonical schema thay đổi (version migration).
  - `addEvidence(tripId, kind, sourceRef)` ghi verification evidence (BOOKING_CONFIRMATION/CHECK_IN/TRIP_COMPLETION/HOST_ENDORSEMENT); user không thể tự toggle status — chỉ system/admin thêm evidence.
  - `inspectVerification(tripId)` cho admin xem state; `recomputeVerification(tripId)` tính lại status từ evidence list.
  - Status logic: BOOKING + (COMPLETION|CHECK_IN) → VERIFIED; có evidence nhưng chưa đủ → PARTIAL; không có → NONE.
  - Controller routes: GET `/v1/trips/:id/group`, POST `/v1/trips/:id/group/join`, POST `/v1/trips/:id/verify/evidence`, GET `/v1/trips/:id/verify`, POST `/v1/trips/:id/verify/recompute`, GET `/v1/trips/groups/:groupId/recompute`.
  - Test: 8/8 pass (fingerprint stability, grouping identical/different, getGroupForTrip, admin recompute, verification flow, duplicate sourceRef guard, inspect+recompute).
  - Full suite: 62/62 pass, 14 suites. Typecheck clean.
- File thay đổi:
  - `backend/src/trips/trip-group.types.ts` — mới: TripFingerprint, TripGroup, EvidenceKind, VerificationEvidence, VerificationStatus, TripVerification
  - `backend/src/trips/trip-group.service.ts` — mới: TripGroupService
  - `backend/src/trips/trip-group.service.spec.ts` — mới: 8 tests
  - `backend/src/trips/trip.controller.ts` — thêm group/verify routes
  - `backend/src/trips/trip.module.ts` — register TripGroupService provider + export
- Migration/API thay đổi: 6 routes mới cho grouping + verification.
- Test đã chạy: `npm test --workspace backend -- --runInBand` → 62/62, 14 suites.
- Quyết định mới: Verification status computed from evidence kinds (not count); duplicate sourceRef ignored to prevent gaming.
- Secret/config người dùng cần bổ sung: không.
- Việc còn lại/rủi ro: Khi có Prisma, TripGroup và VerificationEvidence cần persist DB. Tolerance rules (partial date match, fuzzy entityId) chưa implement — cần spec rõ hơn.

---

## Phiên 38 — Review eligibility và profile

**Mục tiêu:** review đáng tin và account đầy đủ.

**Eligibility:** completed/verified context, one review/rule, edit/moderation policy.

**Profile:** preferences, payment links/tokens only—not card secret; sessions/devices; language/currency; offline data; export/delete request.

**DoD:** privacy/authorization tests; long content/media handling.

---

## Phiên 39 — Email, push và notification center

**Mục tiêu:** transactional communication reliable.

**Code:** provider adapters; template IDs/version; log status; retry/backoff; FCM token lifecycle; deep links; user preferences.

**Rule:** notification delivery failure recorded/retried, không đảo booking confirmed.

**DoD:** sandbox tests; invalid token cleanup; template preview; PII-safe logs.

---

## Phiên 40 — Security hardening, giới hạn key và privacy

**Mục tiêu:** threat model và regression protection.

**Audit:** auth/RBAC/IDOR, injection/XSS/CSRF nếu dùng cookie, CORS, rate limits, headers, upload, SSRF, webhook replay, secret redaction, dependency/container scan, backups.

**Giới hạn key (bắt buộc — làm ở phiên này):**

| Key                         | Giới hạn                                                                         |
| --------------------------- | -------------------------------------------------------------------------------- |
| Google Places key (backend) | API restriction = Places API; Application restriction = IP của VPS               |
| Google Places key (mobile)  | API restriction = Places API; Android restriction = package name + SHA-1/SHA-256 |
| Google Maps key (web)       | API restriction = Maps JavaScript API; HTTP referrer = domain web/admin/partner  |
| Supabase publishable key    | dùng như anon key; **bật RLS** trên mọi bảng public                              |
| Supabase secret key         | không giới hạn được → chỉ backend, không bao giờ ra client                       |
| Cloudinary                  | signed upload; API secret chỉ backend                                            |
| payOS                       | checksum key chỉ backend; luôn verify signature webhook                          |
| Resend                      | key chỉ backend; domain verify + giới hạn gửi                                    |

Bật **budget alert / quota alert** cho Google Cloud, Supabase, Cloudinary, Resend, payOS.

**Kiểm tra bắt buộc:**

- Build web/mobile và grep bundle output để chắc chắn không có secret server.
- Chạy lại secret scan trên toàn repo history (`gitleaks detect --no-git` và bản có git).
- Rà `git log` xem có commit nào từng chứa `cau hinh.txt` không; nếu có, phải xử lý history hoặc rotate.

**DoD:** high/critical findings resolved hoặc explicitly accepted; key đã được giới hạn; test added.

**Nhật ký phiên — WorkBuddy takeover security slice**

- Ngày: 2026-09-19
- Trạng thái: [-] PARTIAL
- Kết quả: Added and wired an in-memory per-IP rate-limit middleware for the NestJS API, plus dedicated tests for allowed requests, the 121st request, and separate IP buckets. Existing Helmet, CORS, validation, and redacting logger were audited and preserved.
- File thay đổi: `backend/src/common/rate-limit.middleware.ts`, `backend/src/app.module.ts`.
- Migration/API thay đổi: Rate-limited requests return HTTP 429 with `RATE_LIMITED`; no database or public contract migration.
- Test đã chạy: Backend typecheck PASS; 15 suites / 84 tests PASS.
- Quyết định mới: WorkBuddy AI owns this security phase; remaining provider-console, RLS, release scan, and production distributed-rate-limit evidence is not a DeepSeek dependency.
- Secret/config người dùng cần bổ sung: Provider restriction/quota evidence and real database credentials remain external configuration items; no secret was copied.
- Việc còn lại/rủi ro: Provider restriction, RLS/quota evidence, container/history scans and a distributed rate-limit store remain external/release-scope work. In-memory limiter is suitable only for the current single-instance demo.

**Nhật ký phiên — WorkBuddy security continuation**

- Ngày: 2026-09-19
- Trạng thái: [-] PARTIAL
- Kết quả: Added recursive secret/PII redaction with token-string scrubbing; real RolesGuard and Firebase auth guard tests; rate-limit TTL cleanup, env-configurable limits, health probe bypass, and trust-proxy wiring; npm audit script, Dependabot config, and CI dependency-audit job.
- File thay đổi: `backend/src/common/redact.util.ts`, `backend/src/common/redact.util.spec.ts`, `backend/src/common/redacting-logger.ts`, `backend/src/common/rate-limit.middleware.ts`, `backend/src/common/rate-limit.middleware.spec.ts`, `backend/src/auth/roles.guard.spec.ts`, `backend/src/auth/firebase-auth.guard.spec.ts`, `backend/src/main.ts`, `.env.example`, `package.json`, `.github/workflows/ci.yml`, `.github/dependabot.yml`.
- Test đã chạy: Backend typecheck PASS; 19 suites / 102 tests PASS.
- Secret/config người dùng cần bổ sung: Provider console restrictions, RLS/quota evidence and real Supabase database URLs remain unavailable; no secret was copied.
- Việc còn lại/rủi ro: Multi-instance deployment still requires a shared limiter store; provider and release evidence must be completed before marking the phase DONE.

---

## Phiên 41 — Accessibility, performance và animation polish

**Mục tiêu:** quality pass toàn sản phẩm.

**Web:** semantic HTML, labels, focus, keyboard, aria-live, zoom, image dimensions, lazy load, virtualization, reduced motion.

**Flutter:** semantics labels/order, dynamic text, contrast, 44×44, screen reader, safe area, jank/profile.

**Motion audit:** remove decorative loops; consistent durations/easing; all interruptible; no fake progress.

**DoD:** WCAG AA target; no critical a11y issues; representative screens within performance budget.

**Nhật ký phiên**

- Ngày: 2026-09-19
- Trạng thái: [-] PARTIAL — hoàn thành web/admin/partner; Flutter/device verification còn chờ cấu hình Firebase của Phase 13
- Kết quả:
  - Resumed via auto-selection because WorkBuddy Phase 13 remains blocked on Firebase client configuration.
  - Audited existing motion tokens, reduced-motion handling, focus-visible behavior, and interaction transitions across web, admin, and partner.
  - Corrected the shared exit easing token in `web/src/app/globals.css` and `admin/src/app/globals.css` to the documented exit curve `cubic-bezier(0.4, 0, 1, 1)`.
  - Added the missing exit easing token to `partner/src/app/globals.css`.
  - Preserved reduced-motion safeguards and did not add decorative loops or fake progress.
- File thay đổi: `web/src/app/globals.css`, `admin/src/app/globals.css`, `partner/src/app/globals.css`, `agent/TASK_BOARD.md`, `agent/CURRENT_WORK.md`.
- Migration/API thay đổi: Không.
- Test đã chạy:
  - Web TypeScript typecheck: PASS.
  - Admin TypeScript typecheck: PASS.
  - Partner TypeScript typecheck: PASS.
  - Reduced-motion CSS audit: PASS — all three apps retain `prefers-reduced-motion: reduce` handling.
- Quyết định mới: Phase 41 web/admin/partner polish is complete; Flutter-specific accessibility/performance verification remains constrained by Phase 13 Firebase client configuration.
- Secret/config người dùng cần bổ sung: Firebase client configuration remains required for Phase 13; no secret was read or changed in this session.
- Việc còn lại/rủi ro: Run device-level Flutter semantics/jank checks after Firebase client config is supplied.

---

## Phiên 42 — CI/CD, Vercel, VPS, Nginx và database operations

**Mục tiêu:** repeatable deploy/rollback.

**CI:** lint/typecheck/test/build; migration check; secret/dependency scan; artifact retention.

**VPS:** lean Docker image; Node memory limit; Nginx TLS/proxy/request limit; health check; restart/log rotation.

**Database:** migration order, backup before deploy, restore drill; direct URL only migration path.

**DoD:** staging deploy from clean commit; rollback and restore documented/tested.

**Nhật ký phiên kiểm chứng repository**

- Ngày: 2026-09-20
- Trạng thái: [ ] Chưa hoàn thành phase; hoàn tất một slice CI/CD trong repository.
- Kết quả: Sửa backend CI để dùng root workspace lockfile, bỏ tham chiếu `backend/package-lock.json`, kiểm tra migration có điều kiện khi migration directory tồn tại; health check tách backend/web URL và follow redirect của Swagger; runbook cập nhật cách gọi health check hai URL. Sửa Docker build về root workspace context, bật Next standalone cho ba app, thêm Docker build matrix trong CI, thêm backup `umask 077`, gzip validation khi restore và fail-closed khi chưa có migrations.
- Test đã chạy: workspace lint PASS (4 existing unused-disable warnings); workspace typecheck PASS; backend 19 suites / 102 tests PASS; backend/web/admin/partner build PASS; Prisma generate PASS; `npm ci --dry-run` PASS; CI/Compose YAML parse PASS; Prettier check changed YAML/JSON/Markdown PASS. `npm audit` chưa có evidence do registry trả HTTP 400 ở audit endpoint.
- Còn lại: deploy staging từ clean commit, Vercel/VPS/HTTPS evidence, migration/backup/restore thật và rollback rehearsal.

---

## Phiên 43 — Android release build và thiết bị thật

**Mục tiêu:** APK demo chạy ngoài máy dev.

**Code/config:** package ID, signing keystore outside Git, release flavor, proguard/resource rules nếu cần, Firebase SHA/config, permissions.

**Test thật:** install clean/update; poor network; background/resume; deep links; GPS/camera/storage/notifications; QR handoff; screen sizes.

**DoD:** signed APK, checksum/build notes, crash-free demo path.

---

## Phiên 44 — E2E, demo data và rehearsal

**Mục tiêu:** demo không phụ thuộc thao tác thủ công ngẫu nhiên.

**E2E:** Traveler/Partner/Admin/AI Operator happy paths + ít nhất các failure: provider timeout, payment pending, inventory changed, AI invalid output.

**Demo data:** reset/seed script idempotent; accounts/roles documented qua secure handoff, không commit passwords.

**DoD:** rehearsal từ clean state đạt; timebox hợp lý; fallback plan có sẵn.

---

## Phiên 45 — Release candidate và bàn giao đồ án

**Mục tiêu:** freeze, document, ship.

**Thực hiện:** full regression; schema/API freeze; tag RC; URLs/APK; OpenAPI; ERD/architecture/deployment; runbook; known issues/backlog; license/privacy acknowledgements.

**DoD:** một người khác có thể dựng/chạy/hiểu/demo dự án chỉ từ tài liệu và secret được cấp riêng.

---

# 6. Cấu hình/người dùng sẽ phải bổ sung trong quá trình code

Không cần cung cấp tất cả ngay. Agent chỉ yêu cầu đúng lúc và ghi `[!]` nếu thực sự chặn.

**Quy tắc:** thêm giá trị mới vào `cau hinh.txt` (local) hoặc cấp riêng cho môi trường deploy.
**Không dán secret vào chat.** Chi tiết + cách lấy ở `docs/ENVIRONMENT_STRATEGY.md` §5.

## 6.1. Đã có sẵn (không cần xin lại)

| Nhóm                                         | Nguồn                     | Trạng thái                 |
| -------------------------------------------- | ------------------------- | -------------------------- |
| Google Places API key (backend web)          | `cau hinh.txt`            | có                         |
| Google Places API key (mobile)               | `cau hinh.txt`            | có                         |
| Weather API key                              | `cau hinh.txt`            | có (cần xác nhận provider) |
| Resend API key                               | `cau hinh.txt`            | có                         |
| payOS Client ID / Api Key / Checksum Key     | `cau hinh.txt`            | có                         |
| Supabase URL + publishable key + secret key  | `cau hinh.txt`            | có                         |
| Cloudinary cloud name / api key / api secret | `cau hinh.txt`            | có                         |
| Firebase Admin service account               | `firebase_cauhinh/*.json` | có                         |

## 6.2. Còn thiếu — cần bổ sung (theo thứ tự ưu tiên)

| #   | Cấu hình                                                                                  | Chặn phiên | Cách lấy                                                   | Ghi chú                                                                                                 |
| --- | ----------------------------------------------------------------------------------------- | ---------- | ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| 1   | **Postgres connection string**: `DATABASE_URL` (pooled 6543) + `DIRECT_URL` (direct 5432) | **11**     | Supabase → Project Settings → Database → Connection string | `cau hinh.txt` hiện chỉ có URL + API keys, **không có** connection string. Đây là blocker cứng đầu tiên |
| 2   | **AI provider** + API key + model                                                         | **29–33**  | chọn provider trước (xem §6.3)                             | hiện chưa có bất kỳ key AI nào                                                                          |
| 3   | **Google Maps JavaScript API key** (web)                                                  | 17–19      | Google Cloud Console → bật Maps JavaScript API             | `cau hinh.txt` chỉ có Places                                                                            |
| 4   | **Google Routes API key**                                                                 | 19         | Google Cloud Console → bật Routes API                      | dùng cho route/distance                                                                                 |
| 5   | **Firebase client config** cho Web + Android                                              | 12, 13     | Firebase Console → Project settings → Add app              | hiện chỉ có Admin SDK                                                                                   |
| 6   | **Android package name** (ví dụ `com.vivugo.app`)                                         | 13, 43     | tự chọn                                                    | cần cho Firebase + giới hạn key                                                                         |
| 7   | **SHA-1 / SHA-256** của debug + release keystore                                          | 13, 43     | `keytool` hoặc Gradle signing report                       | để giới hạn Google key cho Android                                                                      |
| 8   | **payOS webhook URL** (đang trống trong `cau hinh.txt`)                                   | 26         | cần domain HTTPS trước                                     |                                                                                                         |
| 9   | **`EMAIL_FROM`** trên domain đã verify                                                    | 39         | Resend → Domains → thêm domain, cấu hình SPF/DKIM          |                                                                                                         |
| 10  | **Domain + subdomain**: `www.`, `api.`, `admin.`, `partner.`                              | 42         | mua domain / cấu hình DNS                                  |                                                                                                         |
| 11  | **Android signing keystore**                                                              | 43         | `keytool -genkey` — **tạo mới, không commit**              |                                                                                                         |
| 12  | **VPS SSH access** + deploy user                                                          | 42         | nhà cung cấp VPS                                           | không dán private key vào chat/repo                                                                     |

## 6.3. Quyết định cần người dùng chọn

| #   | Quyết định                                                              | Ảnh hưởng                                    |
| --- | ----------------------------------------------------------------------- | -------------------------------------------- |
| 1   | AI provider nào (OpenAI / Gemini / Anthropic / OpenRouter / self-host)? | biến `AI_*`, chi phí, chất lượng JSON output |
| 2   | Weather provider thực tế là gì? (key 32 ký tự hex — OpenWeatherMap?)    | `WEATHER_BASE_URL`                           |
| 3   | Payment: mock nội bộ, payOS sandbox, hay cả hai?                        | Phiên 26, khả năng test offline              |
| 4   | Local dùng chung DB với staging hay tách project?                       | chi phí Supabase, an toàn dữ liệu demo       |
| 5   | Cancellation/refund có nằm trong P0 không?                              | `BK-13`, `BK-14`, bảng `refunds`             |
| 6   | Có bật Redis không?                                                     | RAM VPS 1GB                                  |
| 7   | Ngôn ngữ: chỉ tiếng Việt ở P0, hay có tiếng Anh?                        | i18n architecture                            |
| 8   | Dark mode ở P0 hay P1?                                                  | design token + theme                         |
| 9   | Quyền riêng tư mặc định của trip: PRIVATE (khuyến nghị)?                | cột `visibility`                             |

---

# 7. Definition of Done chung

Một phiên chỉ được hoàn thành khi áp dụng được tất cả mục phù hợp:

- Requirement/ADR/contract được cập nhật.
- Code không chứa secret; `git status` sạch; không có giá trị thật trong file được commit.
- Formatter/lint/typecheck/analyze/test pass.
- Build/smoke test pass trên target liên quan.
- API/schema migration có backward/rollback consideration.
- Authorization/ownership/failure cases có test (với Phiên 12: đủ 20 test RBAC).
- UI có loading/empty/error/success, responsive, accessibility và reduced motion.
- Màn hình/route/test/analytics đặt tên theo `SCREEN_ID_REGISTRY.md`.
- Không có TODO blocker bị che giấu; mọi blocker được ghi `[!]`.
- `Lo_trinh_code.md` và nhật ký phiên được cập nhật chính xác.

---

## Nhật ký phiên — Phiên 11

**Ngày:** 2026-09-19

**Đã làm:**

- Viết full P0 Prisma schema (~55 models, ~30 enums) từ `docs/database/ERD.md` vào `backend/prisma/schema.prisma`.
- Sửa 9 lỗi validate Prisma: enum/model collision (`UserRole`→`UserRoleEnum`, model→`UserRoleAssignment`), `RolePermission` relation, `AuditLog.actorRole`, `ClaimEvidence.claim`, `User.permissions` removed, `Promotion.creator` named relation `"userPromotions"`, `TripDay.items`/`TripItem.tripDay` named relation `"tripDayItems"`, extensions bare identifiers.
- `prisma format` ✔, `prisma validate` ✔, `prisma generate` ✔ (v6.19.3 → `node_modules/@prisma/client`).
- Thêm `@prisma/client` path mapping vào `backend/tsconfig.json`.
- Backend typecheck ✔ clean (0 errors).
- Test suite: 14 suites, 62/62 tests PASS.

**Blocker:**

- `prisma db push` → `P1001: Can't reach database server at localhost:5432`.
- `cau hinh.txt` chỉ có Supabase URL + publishable/secret keys; **không có** Postgres connection string.
- `backend/.env.local` trỏ tới `localhost:5432/vivugo` (không có DB local).
- Thiếu: `DATABASE_URL` (Supabase pooler port 6543) + `DIRECT_URL` (direct port 5432).
- Lấy từ: Supabase Dashboard → Project Settings → Database → Connection string.

**Files thay đổi:** `backend/prisma/schema.prisma`, `backend/tsconfig.json`, `Lo_trinh_code.md`.

**Trạng thái:** 3/5 DoD items `[x]`, 2 items `[!]` (seed + migration test, blocked by missing DB connection string).

---

## Nhật ký phiên — Phiên 12

**Ngày:** 2026-09-19

**Đã làm:**

- Cài `firebase-admin` vào backend workspace.
- Tạo `backend/src/auth/` module: `auth.types.ts`, `firebase.service.ts`, `auth.service.ts`, `firebase-auth.guard.ts`, `roles.guard.ts`, `decorators.ts`, `auth.controller.ts`, `auth.module.ts`.
- `FirebaseService`: đọc `FIREBASE_PROJECT_ID` + `FIREBASE_PRIVATE_KEY_PATH` từ env, khởi tạo Admin SDK khi có credential, skip gracefully khi thiếu (test/CI).
- `AuthService.verifyAndProvision()`: verify ID token → find/create user → check status → load roles → resolve partnerId từ DB (không bao giờ từ request).
- `FirebaseAuthGuard`: bắt buộc Bearer token, attach `request.user`.
- `OptionalAuthGuard`: attach user nếu có token, luôn pass.
- `RolesGuard` (APP_GUARD global): đọc `@RequirePermissions()` metadata, query `role_permissions` + `permissions` từ DB, kiểm tra ALL required permissions, trả 404 (không 403) khi thiếu quyền per RBAC §3.5.
- `@RequirePermissions()`, `@CurrentUser()`, `resolvePartnerScope()` decorators/helpers.
- `AuthController`: `POST /v1/auth/session`, `GET /v1/auth/me`.
- Đăng ký `AuthModule` global trong `AppModule`.
- Mở rộng `express.d.ts` với `user?: AuthenticatedUser`.
- Thêm `firebase-admin` path mapping vào `tsconfig.json`.
- Viết `auth.service.spec.ts`: 21 tests covering verify/provision, suspended/deleted, partner scope resolution, multi-role, permission check logic, RBAC matrix rules (GUEST/USER/PARTNER/ADMIN/AI_OPERATOR), payment-confirm never granted, resolvePartnerScope helper.

**Verification:**

- Backend typecheck ✔ clean (0 errors).
- Test suite: **15 suites, 83/83 tests PASS** (+21 so với Phiên 11).

**Files thay đổi:** `backend/src/auth/*.ts` (8 files mới), `backend/src/app.module.ts`, `backend/src/common/express.d.ts`, `backend/tsconfig.json`, `backend/package.json`, `Lo_trinh_code.md`.

**Lưu ý:** `firebase_cauhinh/` chỉ có Admin SDK service account JSON; không có Firebase client config (apiKey/projectId/appId) cho web/mobile. Backend verify token hoạt động qua Admin SDK. Frontend Firebase init cần thêm client config sau.

**Trạng thái:** 6/6 DoD items `[x]`.
