# VivuGo: Ứng dụng hướng dẫn du lịch tích hợp AI

VivuGo là ứng dụng du lịch đa nền tảng, gồm ứng dụng di động viết bằng Flutter, website cho du khách, cổng đối tác, cổng quản trị và một backend NestJS dùng chung với cơ sở dữ liệu PostgreSQL. Người dùng có thể khám phá địa điểm, nhận gợi ý theo sở thích, lập lịch trình bằng AI, đặt phòng, đặt bàn và chia sẻ chuyến đi.

**Nhóm thực hiện**

| MSSV | Họ tên |
|---|---|
| 23IT102 | Lê Nhật Huy (nhóm trưởng) |
| 23IT182 | Lê Hữu Nguyên |
| 23IT273 | Nguyễn Thị Thùy Tiến |

**Bản chạy thử**

| Thành phần | Địa chỉ |
|---|---|
| Website du khách | https://vivugo.vercel.app |
| Cổng đối tác | https://vivugo-partner.vercel.app |
| Cổng quản trị | https://vivugo-admin.vercel.app |
| API (Swagger) | https://api.103-130-219-114.sslip.io/docs |

**Giao diện ứng dụng di động**

<p>
  <img src="docs/images/mobile-home.png" width="200" alt="Trang chủ trên di động">
  <img src="docs/images/mobile-explore.png" width="200" alt="Khám phá trên di động">
  <img src="docs/images/mobile-detail.png" width="200" alt="Chi tiết địa điểm trên di động">
</p>

**Giao diện trên máy tính**

| | |
|:---:|:---:|
| ![Trang chủ](docs/images/web-home.jpg)<br>Trang chủ | ![Khám phá địa điểm](docs/images/web-explore.jpg)<br>Khám phá địa điểm |
| ![Tìm và đặt chỗ lưu trú](docs/images/web-stays.jpg)<br>Tìm và đặt chỗ lưu trú | ![Lập lịch trình bằng AI](docs/images/web-planner.jpg)<br>Lập lịch trình bằng AI |
| ![Cộng đồng](docs/images/web-community.jpg)<br>Cộng đồng | ![Cổng quản trị: Trung tâm AI](docs/images/web-admin.jpg)<br>Cổng quản trị: Trung tâm AI |

## Features

### 1. Khách du lịch (ứng dụng di động và website)

- Đăng ký, đăng nhập bằng email hoặc Google, quên mật khẩu.
- Khám phá, tìm kiếm, lọc địa điểm, xem trên bản đồ, xem chi tiết và đánh giá.
- Mục "Dành cho bạn" xếp hạng địa điểm theo sở thích, thời tiết, giờ mở cửa và khoảng cách; khảo sát sở thích; danh sách yêu thích.
- Lập lịch trình bằng AI, chỉnh sửa lịch trình, trợ lý AI trả lời câu hỏi.
- Đặt phòng có giữ chỗ 15 phút, thanh toán qua PayOS hoặc chế độ demo; đặt bàn nhà hàng theo khung giờ.
- Quản lý chuyến đi, lịch trình mẫu, cộng đồng chia sẻ chuyến đi, tin tức.
- Thông báo đẩy trên di động, chế độ sáng và tối.

### 2. Đối tác

- Đăng ký đối tác, xác nhận quyền sở hữu cơ sở.
- Quản lý cơ sở lưu trú: loại phòng, giá, lịch trống, chính sách hủy, ảnh.
- Quản lý nhà hàng, khung giờ và đơn đặt bàn; xem đơn đặt phòng.
- Viết bài quảng bá, xem doanh thu và gửi yêu cầu rút tiền.

### 3. Quản trị

- Duyệt địa điểm, nhà hàng, cơ sở lưu trú, ảnh, đối tác và yêu cầu sở hữu.
- Quản lý đơn đặt phòng, thanh toán, chi trả đối tác, người dùng và vai trò.
- Quản lý tin tức, cộng đồng, nội dung nổi bật, lịch trình mẫu.
- Cấu hình nhà cung cấp AI, prompt, mô hình gợi ý, thời tiết và thông tin website.

## Technology Stack

### Mobile

- Flutter, Dart
- Riverpod (quản lý trạng thái), go_router (điều hướng)
- Firebase Auth, Google Sign-In, Firebase Cloud Messaging
- flutter_map (OpenStreetMap), geolocator
- http, shared_preferences, connectivity_plus, cached_network_image

### Web

- Website du khách: React 19, Vite, TypeScript, Redux Toolkit, SCSS, Leaflet
- Cổng đối tác và quản trị: Next.js 15, Tailwind CSS

### Backend

- Node.js 22, NestJS 11, TypeScript
- Prisma 6, PostgreSQL và PostGIS (Supabase)
- Firebase Admin (xác thực token, gửi thông báo)
- Cloudinary (ảnh), PayOS (thanh toán), Open-Meteo và WeatherAPI (thời tiết), SerpApi (dữ liệu địa điểm)
- Swagger (tài liệu API)

### Mô hình gợi ý

- Python, pandas, scikit-learn (Logistic Regression). Mô hình huấn luyện xong được xuất ra JSON và chạy trực tiếp trong backend.

## Project Structure

```
VivuGo/
├── mobile/          Ứng dụng di động Flutter
│   └── lib/
│       ├── app/        Điều hướng, khung màn hình
│       ├── core/       API, đăng nhập, thông báo, giao diện dùng chung
│       └── features/   Mỗi chức năng một thư mục
├── web/             Website du khách
├── partner/         Cổng đối tác
├── admin/           Cổng quản trị
├── backend/         API NestJS và Prisma
├── ml/              Thu thập dữ liệu, huấn luyện, đánh giá mô hình gợi ý
├── database/        File SQL tạo cơ sở dữ liệu
├── infrastructure/  Cấu hình Docker, Nginx
└── scripts/         Script kiểm tra và sao lưu
```

![Kiến trúc tổng thể](docs/images/architecture.png)

## Testing Instructions

### Android

1. Tải file APK trong thư mục Google Drive nộp kèm bài.
2. Mở file trên điện thoại Android và cho phép cài ứng dụng từ nguồn này.
3. Mở VivuGo, đăng ký tài khoản bằng email hoặc đăng nhập bằng Google.

Bản APK kết nối sẵn tới backend đang chạy trên máy chủ, không cần cài thêm gì.

### iOS

Mã nguồn Flutter có thư mục `ios/` nhưng nhóm chưa phát hành bản iOS. Trên iPhone có thể dùng website https://vivugo.vercel.app.

### Kiểm thử tự động

```bash
cd backend && npx jest                 # 637 kiểm thử
cd mobile && flutter test              # 156 kiểm thử
cd ml && python -m pytest              # 23 kiểm thử, cần dữ liệu trong ml/data
```

## Backend Setup

### Yêu cầu

- Node.js 22.15 trở lên (dưới 23), npm 10.9 trở lên
- PostgreSQL có PostGIS, hoặc một project Supabase
- Một project Firebase đã bật đăng nhập Email/Password và Google

### Environment Variables

Tạo file `backend/.env` từ `.env.example`:

| Biến | Bắt buộc | Ý nghĩa |
|---|---|---|
| `NODE_ENV` | Có | `development` hoặc `production` |
| `APP_PORT` | Có | Cổng của backend, ví dụ `3000` |
| `DATABASE_URL` | Có | Chuỗi kết nối PostgreSQL |
| `DIRECT_URL` | Có | Chuỗi kết nối trực tiếp, dùng khi thay đổi cấu trúc bảng |
| `CORS_ORIGINS` | Có | Các địa chỉ web được phép gọi API, cách nhau bằng dấu phẩy |
| `WEB_URL` | Không | Địa chỉ website, dùng khi quay về sau thanh toán |
| `FIREBASE_PROJECT_ID` | Khi đăng nhập | Mã project Firebase |
| `FIREBASE_PRIVATE_KEY_PATH` | Khi đăng nhập | Đường dẫn tới file service account JSON |
| `CLOUDINARY_CLOUD_NAME` | Khi tải ảnh | Tài khoản Cloudinary |
| `CLOUDINARY_API_KEY` | Khi tải ảnh | |
| `CLOUDINARY_API_SECRET` | Khi tải ảnh | |
| `PAYOS_CLIENT_ID` | Khi thanh toán thật | Thông tin PayOS |
| `PAYOS_API_KEY` | Khi thanh toán thật | |
| `PAYOS_CHECKSUM_KEY` | Khi thanh toán thật | |
| `SERPAPI_API_KEY` | Không | Tìm thêm địa điểm từ Google Maps |
| `WEATHER_API_KEY` | Không | Nguồn thời tiết dự phòng; Open-Meteo không cần khóa |

Khóa của nhà cung cấp AI không đặt trong file này mà nhập ở trang **Trung tâm AI** của cổng quản trị.

### Database

Tạo một database trống rồi chạy file SQL. File này tạo 66 bảng, các kiểu dữ liệu và trigger.

```bash
psql "<DIRECT_URL>" -f database/vivugo_schema.sql
```

Với Supabase, có thể dán nội dung file vào **SQL Editor** và bấm Run.

### Starting the Backend

```bash
npm ci                      # chạy ở thư mục gốc
cd backend
npm run prisma:generate
SEED_DEMO=true npx prisma db seed    # chỉ chạy một lần: tạo quyền của các vai trò và dữ liệu mẫu
npm run start:dev
```

Trên PowerShell, thay dòng seed bằng `$env:SEED_DEMO="true"; npx prisma db seed`.

- API: `http://localhost:3000/v1`
- Swagger: `http://localhost:3000/docs`

Để cấp quyền quản trị hoặc đối tác cho một tài khoản đã đăng nhập ít nhất một lần:

```bash
node --env-file=.env scripts/grant-role.mjs <email> ADMIN
```

## Starting the Frontend

### Ứng dụng di động

Cần Flutter 3.29 trở lên.

1. Tạo ứng dụng Android trong Firebase với package `com.vivugo.app`, tải `google-services.json` vào `mobile/android/app/`. File này không có trong repo.
2. Nếu dùng project Firebase khác, chạy `flutterfire configure` để tạo lại `lib/firebase_options.dart`.
3. Chạy ứng dụng:

```bash
cd mobile
flutter pub get
flutter run --dart-define=API_BASE_URL=http://10.0.2.2:3000
```

`10.0.2.2` là địa chỉ máy tính khi chạy trên máy ảo Android. Với điện thoại thật, thay bằng địa chỉ IPv4 của máy tính (xem bằng lệnh `ipconfig`), ví dụ `http://192.168.1.10:3000`.

Tạo file cài đặt:

```bash
flutter build apk --release --dart-define=API_BASE_URL=<địa chỉ backend>
```

### Website và các cổng

| Ứng dụng | File cấu hình | Nội dung | Lệnh chạy ở thư mục gốc | Địa chỉ |
|---|---|---|---|---|
| Website du khách | `web/.env.local` | theo `web/.env.example` | `npm run web:dev` | http://localhost:3010 |
| Cổng quản trị | `admin/.env.local` | `NEXT_PUBLIC_API_BASE_URL=http://localhost:3000` | `npm run admin:dev` | http://localhost:3002 |
| Cổng đối tác | `partner/.env.local` | `NEXT_PUBLIC_API_BASE_URL=http://localhost:3000` | `npm run partner:dev` | http://localhost:3003 |

Thêm ba địa chỉ trên vào `CORS_ORIGINS` khi chạy ở chế độ `production`. Ở chế độ `development`, backend tự cho phép `localhost`.

## API Documentation

Tài liệu API được sinh bằng Swagger:

- Bản đang chạy: https://api.103-130-219-114.sslip.io/docs
- Bản JSON để import vào Postman: https://api.103-130-219-114.sslip.io/docs-json

Các API cần đăng nhập dùng header `Authorization: Bearer <Firebase ID token>`.

## User Manual

### Du khách

1. Đăng ký hoặc đăng nhập.
2. Làm khảo sát sở thích trong trang hồ sơ để mục "Dành cho bạn" sát hơn.
3. Vào **Khám phá** để tìm địa điểm, bấm tim để lưu.
4. Vào **AI Planner**, chọn điểm đến, ngày, ngân sách, phong cách rồi tạo lịch trình. Chỉnh sửa và lưu vào **Chuyến đi**.
5. Vào **Lưu trú**, chọn nơi có nhãn đặt được, chọn ngày và loại phòng, giữ phòng rồi thanh toán trong 15 phút.
6. Với nhà hàng nhận đặt bàn, chọn ngày, khung giờ và số người.

### Đối tác

1. Gửi đơn đăng ký đối tác từ website hoặc ứng dụng và chờ quản trị viên duyệt.
2. Đăng nhập cổng đối tác, tạo cơ sở lưu trú hoặc nhà hàng, nhập phòng, giá, lịch trống.
3. Theo dõi đơn đặt phòng, xác nhận đặt bàn, gửi yêu cầu rút doanh thu.

### Quản trị viên

1. Đăng nhập cổng quản trị bằng tài khoản có vai trò quản trị.
2. Duyệt đối tác, cơ sở, ảnh và bài viết.
3. Theo dõi đơn và thanh toán, chuyển giữa chế độ thanh toán demo và thật.
