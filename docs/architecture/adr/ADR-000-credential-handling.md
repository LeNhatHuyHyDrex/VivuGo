# ADR-000 — Dùng credential hiện có, không commit, không rotate ở giai đoạn thiết kế

- **Trạng thái:** Accepted
- **Ngày:** 2026-09-17
- **Quyết định bởi:** Project owner
- **Liên quan:** `.gitignore`, `.env.example`, `docs/ENVIRONMENT_STRATEGY.md`

## Bối cảnh

Project owner đã đặt credential cần cho đồ án trong hai nguồn local:

- `cau hinh.txt`
- `firebase_cauhinh/`

Project owner quyết định giữ các credential hiện có để tiếp tục làm đồ án, thay vì rotate ngay trong giai đoạn này. Đồng thời, `PROJECT_CONTEXT_VivuGo.md` yêu cầu không lưu API secret trong Git.

## Quyết định

1. **Dùng credential hiện có** từ hai nguồn local nói trên khi đến Phiên 09 (nạp môi trường), không rotate trong giai đoạn thiết kế hiện tại.
2. **Không commit** hai nguồn local, mọi `.env`, Firebase client config, Android signing file, SSH/deploy key hoặc backup cấu hình. Root `.gitignore` là lớp chặn bắt buộc.
3. **Không sao chép giá trị secret** vào source code, tài liệu, test fixture, log, screenshot, analytics hoặc chat. Chỉ ghi tên biến và scope.
4. **Tách scope theo ứng dụng:**
   - Backend-only: database URL, Firebase Admin, Supabase secret key, Cloudinary secret, Resend key, payOS signing/checksum key, AI key.
   - Public client: chỉ Firebase client config, Supabase publishable key và Google key đã bị giới hạn theo platform.
   - Flutter: nhận public config qua `--dart-define-from-file`; không đọc `NEXT_PUBLIC_*` của Node.
5. **Giới hạn key** theo API và nền tảng ở Phiên 40; bật quota/budget alerts cho provider.
6. **Rotate bắt buộc** ngay nếu repository từng public, nếu `cau hinh.txt`/service account từng bị chia sẻ bên ngoài, hoặc nếu có dấu hiệu sử dụng trái phép.

## Hệ quả

### Tích cực

- Không làm gián đoạn tiến độ đồ án.
- Có thể phát triển với provider đã cấu hình.
- Tách secret khỏi code và khỏi client bundle từ đầu.

### Rủi ro được chấp nhận

- Credential plaintext trên máy dev vẫn có nguy cơ lộ nếu máy hoặc thư mục bị truy cập trái phép.
- Key public của Google/Flutter có thể bị trích xuất từ app; restriction là bắt buộc.

### Biện pháp giảm thiểu

- Kiểm chứng `.gitignore` bằng `git check-ignore -v` ở Phiên 00 và sau khi tạo env ở Phiên 09.
- CI có secret scan từ Phiên 09.
- Backend fail fast nếu thiếu config; log redaction ở Phiên 10.
- Kiểm tra restrictions, quota alerts và Git history ở Phiên 40.

## Tiêu chí xem lại quyết định

Đánh giá lại ADR này khi có bất kỳ điều nào sau đây:

- Chuẩn bị public GitHub repository hoặc gửi source code cho người ngoài.
- Chuyển từ demo sang production.
- Có contributor ngoài project owner.
- Có một secret bị lộ hoặc một provider báo cảnh báo bất thường.
