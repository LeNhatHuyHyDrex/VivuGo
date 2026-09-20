# Contributing to VivuGo

## Quy tắc trước khi thay đổi code

1. Đọc `PROJECT_CONTEXT_VivuGo.md`.
2. Đọc `Lo_trinh_code.md`, tìm phiên chưa hoàn thành đầu tiên, rồi đọc mục tương ứng trong `Lo_trinh_code_chi_tiet.md`.
3. Đọc các đặc tả liên quan trong `docs/` trước khi thay đổi architecture, data model, API, RBAC, config hoặc UI.
4. Không đổi quyết định kiến trúc lớn mà không ghi ADR trong `docs/architecture/adr/`.

## Quy tắc cấu hình và secret

- Không commit `cau hinh.txt`, `firebase_cauhinh/`, bất kỳ `.env`, Firebase client config, keystore, service account hoặc deploy key.
- Trước khi tạo file cấu hình local, đọc `.env.example` và `docs/ENVIRONMENT_STRATEGY.md`.
- Không đặt secret trong source code, test fixture, log, screenshot hay tài liệu.
- Không dùng default secret trong code. Backend phải fail fast khi config bắt buộc thiếu.
- Không đưa key backend vào `NEXT_PUBLIC_*` hoặc Flutter `--dart-define`.
- Trước commit, chạy tối thiểu:

```bash
git status --short --ignored
git check-ignore -v "cau hinh.txt" "backend/.env.local" "mobile/dart_define.dev.json"
```

## Quy tắc nghiệp vụ cứng

- Backend là nguồn sự thật cho permission, ranking, booking/payment state và factual data.
- Payment chỉ được xác nhận sau webhook/backend verification; client/partner không có API xác nhận payment.
- Partner claim phải có existing Place ID, evidence và admin approval.
- Derived trip không được sửa trip nguồn.
- AI chỉ dùng controlled backend tools; không tự bịa factual data.

## Quy tắc đặt tên và chất lượng

- Màn hình, route test và analytics bám `docs/ux/SCREEN_ID_REGISTRY.md`.
- API bám `docs/api/API_CONTRACT.md`; quyền bám `docs/api/RBAC_MATRIX.md`; schema bám `docs/database/ERD.md`.
- Viết test cho authorization/ownership, state transition, concurrency và recovery path khi thay đổi logic liên quan.
- Chạy formatter, lint, typecheck, test và build/smoke test phù hợp trước khi đánh dấu phiên hoàn thành.
