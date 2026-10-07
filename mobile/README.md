# VivuGo Mobile

Flutter client cho VivuGo: khám phá điểm đến, lập kế hoạch AI, chuyến đi, thông báo và đặt phòng qua backend NestJS.

## Local development

### Prerequisites

- Flutter SDK tương thích với `pubspec.yaml`.
- Firebase project đã bật Email/Password Authentication.
- Backend local chạy tại `http://localhost:3000`.
- Android emulator hoặc thiết bị thật.

Android Emulator truy cập backend trên máy host bằng:

```text
http://10.0.2.2:3000
```

Thiết bị thật cần dùng LAN IP/HTTPS của máy chạy backend.

### Configure local API

Giữ các giá trị local trong `dart_define.dev.json` và không commit credentials. Chạy:

```powershell
flutter pub get
flutter run --dart-define-from-file=dart_define.dev.json
```

`API_BASE_URL` là backend root; client tự thêm `/v1` cho API có authentication. Health check sử dụng root `/health/ready`.

### Verify

```powershell
flutter analyze --no-fatal-infos --no-fatal-warnings
flutter test
flutter build apk --debug --dart-define-from-file=dart_define.dev.json
```

Nếu Flutter trên Windows báo `All pipe instances are busy`, đây là lỗi môi trường khi Dart/Flutter khởi động process analysis; cần khởi động lại Flutter tooling hoặc máy trước khi kết luận source bị lỗi.

## Authentication and security

- Production authentication luôn đi qua Firebase Auth.
- Backend session được tạo qua `POST /v1/auth/session`.
- Mobile không dùng fake token và không bỏ qua RBAC.
- Booking, payment và notifications yêu cầu session thật.
- Mobile chỉ hiển thị dữ liệu bookable khi backend xác nhận inventory, verification và freshness phù hợp.

## Booking flow

Accommodation bookable mở flow:

1. Chọn room type từ `GET /v1/accommodations/:accommodationId/room-types`.
2. Chọn ngày và số phòng.
3. Kiểm tra availability từ backend.
4. Tạo booking có `Idempotency-Key`.
5. Local-only có thể dùng payment sandbox được backend cho phép.
6. Booking chỉ chuyển sang confirmed sau trạng thái payment do backend xác nhận.

Không coi HTTP 200 đơn lẻ là bằng chứng booking hoặc payment thành công.

## Honest provider states

Google Maps, weather, catalog media và payment provider có thể trả về `unavailable`, `stale`, `provider-not-configured` hoặc `credential-missing`. UI phải giữ nguyên trạng thái này, không thay bằng dữ liệu giả.
