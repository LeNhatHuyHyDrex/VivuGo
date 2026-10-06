# VivuGo — Environment & Configuration Strategy

> Trạng thái: **CHỐT CHÍNH SÁCH Ở PHIÊN 00 — nạp file env thật ở Phiên 09**
> Phạm vi: quy ước cấu hình cho `backend/`, `web/`, `admin/`, `partner/`, `mobile/` và CI/CD.
> Liên quan: `.gitignore` (root), `.env.example` (root), `docs/ENVIRONMENT_STRATEGY.md` (file này).

---

## 1. Nguyên tắc

1. **Một biến chỉ có một tên duy nhất** trên mọi app và mọi môi trường. Đổi tên biến = sửa file này + `.env.example` + schema validate của backend.
2. **Secret không bao giờ nằm trong Git.** Nguồn secret local là `cau hinh.txt` và `firebase_cauhinh/`; cả hai đã bị `.gitignore`.
3. **Tách theo scope, không tách theo tiện lợi.** Một biến hoặc là public (an toàn khi lộ), hoặc là server-only. Không có vùng xám.
4. **Backend validate config lúc khởi động và fail fast.** Thiếu biến bắt buộc → process không start, không chạy với giá trị mặc định ngầm.
5. **Không có secret mặc định trong code.** Không `process.env.X || 'dev-secret'`.
6. **Frontend không bao giờ giữ secret của provider.** Web/mobile gọi backend; backend gọi provider.

---

## 2. Ba môi trường

| Môi trường | Mục đích | Backend | Web/Admin/Partner | Database | Mobile |
|---|---|---|---|---|---|
| `local` | dev hằng ngày, emulator | NestJS `localhost:3000` | Localgo Vite `localhost:3010`; Next.js admin/partner `localhost:3002–3003` | Supabase (dùng chung) hoặc Postgres local | Flutter debug build |
| `staging` | test trước demo, rehearsal | Docker trên VPS | Vercel Preview | Supabase nhánh riêng nếu có | Flutter profile build |
| `production` | demo đồ án | Docker trên VPS + Nginx + HTTPS | Vercel Production | Supabase production | APK release |

Quy tắc:

- **Local dùng chung database với staging là chấp nhận được** ở giai đoạn đồ án, nhưng phải biết: seed/reset local sẽ ảnh hưởng staging. Nếu cần tách, tạo Supabase project thứ hai cho staging.
- **Không dùng chung Firebase project cho prod và local** nếu test có tạo user rác. Tối thiểu phải phân biệt bằng cách đặt tên rõ ràng.
- Mobile **không có** môi trường "local" theo nghĩa `localhost` — xem §7.

---

## 3. Nguồn secret local (đã có sẵn)

Hai nguồn này **tồn tại trên máy dev** và **không được commit**:

| Nguồn | Nội dung | Dùng cho |
|---|---|---|
| `cau hinh.txt` (root) | Google Places API key (backend web + mobile), Weather API key, Resend API key, payOS (Client ID / Api Key / Checksum Key / Webhook URL), Supabase URL + publishable key + secret key, Cloudinary (cloud name / api key / api secret) | điền `.env` của backend, web, mobile |
| `firebase_cauhinh/*firebase-adminsdk*.json` | Firebase Admin service account | backend verify ID token, gửi FCM |

### 3.1. Quy trình nạp secret (dùng ở Phiên 09)

Đây là quy trình Agent phải làm khi tới phiên cấu hình môi trường:

```text
1. Đọc `.env.example` để biết danh sách biến và scope.
2. Đọc `cau hinh.txt` + `firebase_cauhinh/` để lấy giá trị thật.
3. Sinh các file sau (tất cả đã bị .gitignore):
      backend/.env.local
      web/.env.local
      admin/.env.local
      partner/.env.local
      mobile/dart_define.dev.json
4. Chỉ điền biến thuộc đúng scope của app đó.
5. Xác nhận `git status` không thấy file secret nào.
6. Không in giá trị secret ra chat/log; chỉ báo "đã nạp N biến cho app X".
```

**Bắt buộc:** sau bước 3, chạy `git check-ignore -v` lên từng file vừa tạo để chứng minh chúng bị ignore.

### 3.2. Vì sao không rotate ngay

Người dùng quyết định **giữ và dùng** các key hiện có để không gián đoạn đồ án. Rủi ro được chấp nhận có ý thức, bù lại bằng các biện pháp:

- Không commit (`.gitignore` đã chặn).
- Giới hạn key theo API + nền tảng (§6).
- Key nhạy cảm chỉ nằm ở backend.
- Bật cảnh báo quota/billing để phát hiện dùng sai.
- Khi demo xong hoặc khi repo được chia sẻ ra ngoài → rotate toàn bộ.

> Nếu repo từng được push công khai hoặc chia sẻ file `cau hinh.txt`, phải rotate ngay — không có ngoại lệ.

---

## 4. Ma trận biến theo scope

### 4.1. Backend (`backend/.env.local`)

Nhóm bắt buộc để chạy được: `NODE_ENV`, `PORT`, `DATABASE_URL`, `DIRECT_URL`, `GOOGLE_APPLICATION_CREDENTIALS`, `FIREBASE_PROJECT_ID`.

| Nhóm | Biến | Nguồn | Ghi chú |
|---|---|---|---|
| Runtime | `NODE_ENV`, `PORT`, `API_BASE_URL`, `CORS_ALLOWED_ORIGINS`, `LOG_LEVEL`, `APP_TIMEZONE`, `DEFAULT_CURRENCY` | tự đặt | |
| Database | `DATABASE_URL`, `DIRECT_URL`, `DATABASE_SCHEMA` | **(M) chưa có** | Xem §5 |
| Supabase | `SUPABASE_SECRET_KEY` | `cau hinh.txt` | bypass RLS, chỉ backend |
| Firebase | `GOOGLE_APPLICATION_CREDENTIALS`, `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY` | `firebase_cauhinh/` | ưu tiên trỏ file JSON |
| Google | `GOOGLE_PLACES_API_KEY_SERVER`, `GOOGLE_ROUTES_API_KEY` | `cau hinh.txt` (Places) | Routes **(M)** |
| Weather | `WEATHER_*` | `cau hinh.txt` | |
| AI | `AI_*` | **(M)** | Chưa có key |
| Cloudinary | `CLOUDINARY_*` | `cau hinh.txt` | |
| Email | `RESEND_API_KEY`, `EMAIL_FROM` | `cau hinh.txt` (key) | `EMAIL_FROM` **(M)** |
| Payment | `PAYMENT_CLIENT_ID`, `PAYMENT_API_KEY`, `PAYMENT_CHECKSUM_KEY` | `cau hinh.txt` | |
| Payment URL | `PAYMENT_WEBHOOK_URL`, `PAYMENT_RETURN_URL`, `PAYMENT_CANCEL_URL` | **(M)** | Webhook URL đang trống trong `cau hinh.txt` |
| Security | `RATE_LIMIT_*`, `UPLOAD_MAX_SIZE_MB`, `WEBHOOK_TOLERANCE_SECONDS` | tự đặt | |
| Cache | `REDIS_ENABLED=false` | tự đặt | Tắt ở MVP |

### 4.2. Web công khai (`web/.env.local`)

The canonical public client is the Localgo Vite application. Its browser-visible configuration uses `VITE_*` names:

| Loại | Biến | Ghi chú |
|---|---|---|
| Public | `VITE_API_BASE_URL`, `VITE_FIREBASE_*`, `VITE_GOOGLE_CLIENT_ID`, `VITE_FACEBOOK_APP_ID` | an toàn khi lộ; restrict provider settings |
| Server-only | Không có | Public Vite web không có server route; secrets chỉ ở backend |

**Quy tắc cứng:** mọi biến `VITE_*` đều được nhúng vào browser bundle. Không đặt `CLOUDINARY_API_SECRET`, `RESEND_API_KEY`, `PAYMENT_*`, Firebase Admin credentials hoặc database keys vào web dưới bất kỳ hình thức nào. `web-reference-next/` là bản Next.js lưu để rollback/reference, không phải public client hiện tại.

### 4.3. Admin / Partner (`admin/.env.local`, `partner/.env.local`)

Giống web công khai, cộng thêm:

- `NEXT_PUBLIC_APP_ROLE=admin` hoặc `partner` để phân biệt build.
- Không có quyền truy cập DB trực tiếp. Mọi thao tác đi qua backend.

### 4.4. Mobile (`mobile/dart_define.dev.json`)

Flutter không đọc `.env` của Node. Dùng `--dart-define-from-file`:

```bash
flutter run --dart-define-from-file=dart_define.dev.json
flutter build apk --release --dart-define-from-file=dart_define.prod.json
```

Các biến:

| Biến | Scope | Ghi chú |
|---|---|---|
| `API_BASE_URL` | public | `http://10.0.2.2:3000` (emulator) / LAN IP (máy thật) / `https://api.<domain>` (prod) |
| `SUPABASE_URL`, `SUPABASE_ANON_KEY` | public | anon/publishable key |
| `FIREBASE_*` | public | đọc từ `google-services.json`, không cần dart-define |
| `GOOGLE_PLACES_API_KEY_MOBILE` | public | **phải** giới hạn theo package + SHA |

**Không bao giờ** đưa vào mobile: `SUPABASE_SECRET_KEY`, `CLOUDINARY_API_SECRET`, `RESEND_API_KEY`, `PAYMENT_CHECKSUM_KEY`, Firebase Admin JSON.

### 4.5. CI/CD

- Secret khai báo ở **GitHub Actions Secrets** (không dùng biến repo dạng plaintext).
- Vercel: khai báo theo từng môi trường (Production / Preview / Development) trong Project Settings → Environment Variables.
- VPS: file `/opt/vivugo/.env` với `chmod 600`, owner là deploy user.
- CI **không** chạy integration test cần secret thật ở PR từ fork.

### 4.6. Quy ước secret scan

- Công cụ chuẩn của repository là **Gitleaks**. Phiên 09 phải thêm workflow CI chạy `gitleaks git --redact --verbose` trên mọi pull request và push.
- Khi kiểm tra local, không đưa nội dung secret ra console, log hoặc ảnh chụp. Chỉ lưu trạng thái pass/fail và đường dẫn file có vấn đề.
- Gitleaks là lớp phát hiện; `.gitignore`, review scope biến, restriction của provider và không đặt secret vào client vẫn là các lớp phòng thủ bắt buộc.
- Nếu scan báo secret trong file đã bị commit hoặc Git history, dừng release, đánh giá phạm vi và rotate/revoke credential liên quan theo ADR-000.

### 4.7. Owner & nơi lưu theo nhóm cấu hình

| Nhóm | Owner chính | Local development | Staging / production | Không được đặt ở |
|---|---|---|---|---|
| Runtime không nhạy cảm | Developer | `backend/.env.local` hoặc app `.env.local` | Vercel env / VPS `.env` | code hard-code nếu có thể cấu hình |
| Database connection strings | Project owner / Supabase owner | `backend/.env.local` | VPS `.env` + GitHub Actions Secrets cho migration | web, admin, partner, mobile |
| Firebase Admin | Project owner | `firebase_cauhinh/` qua `GOOGLE_APPLICATION_CREDENTIALS` | secret manager hoặc file quyền `600` trên VPS | tất cả client bundle, Git |
| Firebase client config | Project owner | app local config | Vercel env / Firebase config file theo app | server secret fields |
| Google backend key | Project owner | `backend/.env.local` | VPS `.env` | client bundle |
| Google web/mobile key | Project owner | `web/.env.local` / `mobile/dart_define.dev.json` | Vercel env / release dart define | phải giới hạn theo domain/package; không dùng key unrestricted |
| Cloudinary / Resend / payOS signing | Project owner | `backend/.env.local` | VPS `.env` | web, mobile, Git |
| AI provider key | Project owner | `backend/.env.local` khi được cung cấp | VPS `.env` | Admin UI, `ai_providers` database table, client |
| Deploy credentials | Project owner | không lưu trong repo | GitHub Actions Secrets / SSH agent | `.env.example`, chat, Git |

---

## 5. Cấu hình còn thiếu — cần người dùng bổ sung

Đây là danh sách **blocker thực tế**, phải có trước phiên tương ứng:

| # | Cấu hình | Chặn phiên | Cách lấy |
|---|---|---|---|
| 1 | **Postgres connection string** (`DATABASE_URL` + `DIRECT_URL`) | Phiên 11 (Prisma) | Supabase → Project Settings → Database → Connection string. Cần cả pooled (6543) và direct (5432) |
| 2 | **AI provider key** + chọn provider/model | Phiên 29–33 | Chọn provider trước (xem §8) |
| 3 | **Google Maps JS key** (web) + **Routes key** | Phiên 17–19 | Google Cloud Console, bật Maps JavaScript API + Routes API |
| 4 | **Firebase client config** cho Web + Android | Phiên 12, 13 | Firebase Console → Project settings → Add app |
| 5 | **Android package name** + SHA-1/SHA-256 | Phiên 13, 43 | `keytool` hoặc Gradle signing report |
| 6 | **Domain + subdomain** (`api.`, `www.`, `admin.`, `partner.`) | Phiên 42 | Mua domain / DNS |
| 7 | **payOS webhook URL** | Phiên 26 | Cần domain HTTPS trước |
| 8 | **`EMAIL_FROM`** trên domain đã verify | Phiên 39 | Thêm domain vào Resend, cấu hình SPF/DKIM |
| 9 | **Android signing keystore** | Phiên 43 | `keytool -genkey` — tạo mới, không commit |
| 10 | **VPS SSH access** + deploy user | Phiên 42 | Nhà cung cấp VPS |

> Cách bổ sung: thêm vào `cau hinh.txt` (local) hoặc cấp riêng cho môi trường deploy. **Không dán secret vào chat.**

---

## 6. Giới hạn key (bắt buộc, làm ở Phiên 40)

| Key | Giới hạn |
|---|---|
| Google Places key (backend) | API restriction = Places API (+ Routes/Geocoding nếu dùng); Application restriction = IP của VPS |
| Google Places key (mobile) | API restriction = Places API; Android restriction = package name + SHA-1/SHA-256 |
| Google Maps key (web) | API restriction = Maps JavaScript API; HTTP referrer restriction = domain web/admin/partner |
| Supabase publishable key | Dùng như anon key; RLS phải bật trên mọi bảng public |
| Supabase secret key | Không giới hạn được → bảo vệ bằng "chỉ backend, không bao giờ ra client" |
| Cloudinary | Signed upload; API secret chỉ backend; bật restricted media type nếu cần |
| payOS | Checksum key chỉ backend; luôn verify signature webhook |
| Resend | Key chỉ backend; domain verify + giới hạn gửi |

Ngoài ra bật **budget alert / quota alert** cho Google Cloud, Supabase, Cloudinary, Resend, payOS.

---

## 7. Cấu hình mạng cho mobile

| Tình huống | Base URL |
|---|---|
| Android Emulator → backend trên máy dev | `http://10.0.2.2:3000` |
| Máy thật cùng LAN → backend máy dev | `http://<LAN-IP>:3000` (ví dụ `192.168.1.20`) |
| Máy thật ở mạng khác | HTTPS tunnel (Cloudflare Tunnel / ngrok) hoặc deploy staging |
| Staging / Production | `https://api.<domain>` — bắt buộc HTTPS |

Bẫy thường gặp:

- `localhost` trong app mobile là **chính điện thoại**, không phải máy dev.
- Android 9+ chặn HTTP cleartext. Dev cần `network_security_config.xml` cho phép cleartext với `10.0.2.2` / LAN IP **chỉ ở debug build**. Release build không bật cleartext.
- Windows Firewall có thể chặn port 3000 từ LAN → phải mở rule cho private network.
- Firebase Auth cần domain/IP được authorize; đổi LAN IP liên tục sẽ gây lỗi đăng nhập.

---

## 8. Quyết định còn mở

| # | Quyết định | Ảnh hưởng |
|---|---|---|
| 1 | AI provider nào (OpenAI / Gemini / Anthropic / OpenRouter / self-host)? | biến `AI_*`, chi phí, chất lượng JSON output |
| 2 | Weather provider nào? (`cau hinh.txt` có key 32 hex, cần xác nhận là OpenWeatherMap hay dịch vụ khác) | `WEATHER_BASE_URL` |
| 3 | Local dùng chung DB với staging hay tách? | chi phí Supabase, an toàn dữ liệu demo |
| 4 | Payment chạy sandbox payOS hay có thêm chế độ mock nội bộ? | Phiên 26, khả năng test offline |
| 5 | Có dùng Redis không? | RAM VPS 1GB |
| 6 | Có bật RLS của Supabase hay chỉ dùng backend làm cổng duy nhất? | thiết kế bảo mật — khuyến nghị: **backend là cổng duy nhất**, RLS bật như lớp phòng thủ thứ hai |

---

## 9. Kiểm tra trước khi commit (checklist)

- [ ] `git status` không hiển thị `cau hinh.txt`, `firebase_cauhinh/`, bất kỳ `.env` nào, `google-services.json`, `*.jks`.
- [ ] `.env.example` chỉ chứa placeholder, không có giá trị thật.
- [ ] Không có secret hard-code trong `src/`, `lib/`, `app/`.
- [ ] `NEXT_PUBLIC_*` không chứa secret server.
- [ ] Backend fail fast khi thiếu biến bắt buộc.
- [ ] Log không in token/secret (kể cả ở mức debug).
- [ ] CI có bước secret scan.
