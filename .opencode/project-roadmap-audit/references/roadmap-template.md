# Roadmap deliverable template

Reproduce this structure. Keep the two files consistent: same session IDs, same numbering, same titles.

---

## File 1 — `<checklist>.md`

```md
# <Project> — Lộ trình code theo phiên

> Tài liệu theo dõi tiến độ chính. Khi bắt đầu một phiên, Agent phải đọc <context file>,
> file này và đúng mục tương ứng trong <detail file>.
>
> Trạng thái: `[ ]` chưa làm · `[-]` đang làm · `[x]` hoàn thành · `[!]` bị chặn.
> Không đánh dấu `[x]` nếu build/test/tiêu chí nghiệm thu chưa đạt.

## Thông tin chung
- Giai đoạn hiện tại:
- Kiến trúc mục tiêu:
- Quy tắc cứng (business rules that must never be broken):
- Bảo mật: rotate credentials đã lộ; không chép secret vào tài liệu này.

# Giai đoạn 0 — <tên giai đoạn>
## Phiên 00 — <tiêu đề phiên>
- [ ] <item>
- [ ] <item>
- [ ] <item>
...
(tiếp tục cho đến phiên cuối)

# Các mốc kiểm soát
- [ ] **Milestone A — <tên>:** hoàn thành Phiên 00–08.
...

# Quy tắc tiếp tục ở các cuộc chat sau
Người dùng có thể yêu cầu: **"Đọc lộ trình và làm phiên tiếp theo."** Agent phải:
1. Đọc <context file>.
2. Đọc file này để tìm phiên đầu tiên chưa `[x]` và không bị `[!]`.
3. Đọc đúng mục phiên đó trong <detail file>.
4. Kiểm tra repository hiện tại và kết quả phiên trước; không tin checklist nếu code/test không khớp.
5. Đổi trạng thái phiên sang `[-]` trước khi làm.
6. Implement, test, sửa lỗi, ghi log kết quả.
7. Chỉ đổi sang `[x]` khi đạt Definition of Done; nếu bị chặn, dùng `[!]` và ghi rõ yêu cầu người dùng bổ sung.
```

---

## File 2 — `<detail>.md`

```md
# <Project> — Lộ trình code chi tiết dành cho Agent

> File này là runbook dài hạn. Nếu mâu thuẫn với context chính, dừng phần liên quan,
> giải thích và cập nhật quyết định trước khi code.

## 0. Giao thức bắt đầu/kết thúc mọi phiên
### Trước khi code
1. Đọc context file.
2. Đọc checklist, tìm phiên đầu tiên chưa hoàn thành.
3. Đọc mục chi tiết của đúng phiên trong file này.
4. Kiểm tra cây thư mục, code, migration, dependency và test hiện có.
5. Đọc quyết định/ADR và design tokens liên quan.
6. Nếu làm UI, đọc đúng skill trong `.workbuddy-ai/skills/` (liệt kê mapping theo stack).
7. Đổi phiên trong checklist từ `[ ]` thành `[-]`.
8. Nêu kế hoạch ngắn, files dự kiến thay đổi và test dự kiến chạy.

### Trong khi code
- Không đưa secret vào code, log, tài liệu, fixture, screenshot hay commit.
- Không thêm dependency nếu chưa có lý do; pin version.
- Vertical slice; tránh tạo module rỗng hàng loạt.
- Backend là nguồn sự thật cho permission/ranking/state/grounded data.
- UI phải có loading/empty/error/success/disabled/offline-stale nếu có ý nghĩa.
- Mọi animation phải trả lời: "Nó giúp người dùng hiểu thay đổi gì?"

### Kết thúc phiên
1. Chạy formatter, lint/analyze, typecheck, test, build/smoke.
2. Rà soát security + accessibility nếu phiên chạm hai phần này.
3. Cập nhật `[x]` chỉ khi DoD đạt; bị chặn dùng `[!]`.
4. Ghi log theo mẫu:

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

---

# 1. Hiểu biết đã xác nhận về dự án
## 1.1. Sản phẩm
## 1.2. Kiến trúc mục tiêu  (kèm sơ đồ ASCII có mũi tên)
## 1.3. Quy tắc nghiệp vụ không được phá

# 2. Đánh giá thiết kế hiện tại và hướng nâng cấp
## 2.1. Inventory đã đọc (bảng: frame | node ID | nhận xét)
## 2.2. Điểm mạnh
## 2.3. Điểm cần cải thiện (P0 / P1)
## 2.4. Motion language
- Bảng token: instant / fast / standard / emphasis
- Easing enter/exit/spring
- Pattern theo feature
- Reduced motion (web + native)

# 3. Môi trường phát triển và cách test
- Bộ cài khuyến nghị
- Extension cần thiết
- Lệnh kiểm tra
- Thiết bị thật
- Lưu ý mạng (emulator/host/LAN/HTTPS)

# 4. Chi tiết từng phiên
## Phiên 00 — <tiêu đề>
**Mục tiêu:**
**Thực hiện:** (đánh số các bước)
**Skill:** 
**User cần bổ sung:**
**DoD:**
**Nhật ký phiên** (khối trống để điền sau)
...

# 5. Cấu hình/người dùng sẽ phải bổ sung trong quá trình code
(đánh số, chỉ ghi tên biến và mục đích, kèm ghi chú "không dán secret vào chat")

# 6. Definition of Done chung
```

---

## Quality bar

- Every session is one coherent deliverable, not a subsystem.
- Session titles identical in both files.
- No secret values anywhere. Grep before delivering.
- Recommendations must trace to something actually read.
- The resume protocol must be executable by an agent with no prior context.
