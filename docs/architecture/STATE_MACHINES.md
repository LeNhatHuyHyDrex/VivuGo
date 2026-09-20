# VivuGo — State Machines, Transactions & Concurrency

> Trạng thái: **ACCEPTED — chốt ở Phiên 06 (2026-09-17)**
> Tham chiếu: `docs/database/ERD.md` (cột status), `docs/api/API_CONTRACT.md` (error code),
> `docs/architecture/SYSTEM_ARCHITECTURE.md` §3.4 (luồng booking), ADR-001 Decision 6/7.
> Quy tắc chung: **mọi transition đều đi qua một bảng transition (guards)** được implement ở
> service layer + cột `status_events` append-only; client không bao giờ là nguồn của transition.

---

## 1. Booking state machine

```mermaid
stateDiagram-v2
    [*] --> PENDING: POST /bookings (hold units, TTL 15')
    PENDING --> CONFIRMED: webhook paid (verify sig + dedup)
    PENDING --> EXPIRED: job expire (hold quá hạn)
    PENDING --> CANCELLED_BY_USER: user cancel (P1) / admin manual (P0, audit)
    CONFIRMED --> COMPLETED: job/check-out (check_out_date < now)
    CONFIRMED --> REFUNDED: refund flow (P1)
    EXPIRED --> [*]
    CANCELLED_BY_USER --> [*]
    COMPLETED --> [*]
```

| From | To | Guard | Actor | Transaction boundary |
|---|---|---|---|---|
| `*` | PENDING | inventory khả dụng (TB-02), `bookability=VIVUGO_BOOKABLE` (TB-01) | user | TX1: tạo booking + hold + `idempotency_keys` |
| PENDING | CONFIRMED | **chỉ webhook đã verify** (TB-03); payment `PAID` tồn tại | webhook/admin reconcile | TX2: payment=paid → booking=confirmed → hold→booked units |
| PENDING | EXPIRED | `expires_at < now()` **và** chưa có payment paid | system job | TX: release hold, booking=expired |
| PENDING | CANCELLED_BY_USER | P0: chỉ admin, ghi `audit_logs` | admin | TX: release hold |
| CONFIRMED | COMPLETED | `check_out_date < now()` | system job | TX đơn giản, append event |
| CONFIRMED | REFUNDED | P1 — refund flow + provider refund API | admin | TX: payment=refunded → booking=refunded → booked→free units |

Recovery: nếu TX2 crash giữa chừng → payment webhook event còn trong `payment_webhook_events`
→ reconcile job (mỗi 5') đọc lại event chưa xử lý và replay TX2 (idempotent vì guard
`booking.status=PENDING`).

## 2. Payment state machine (tách khỏi booking)

```mermaid
stateDiagram-v2
    [*] --> REQUIRES_PAYMENT: POST /payments
    REQUIRES_PAYMENT --> PROCESSING: provider redirect (PayOS)
    REQUIRES_PAYMENT --> PAID: webhook paid (mock: auto sau 3s)
    PROCESSING --> PAID: webhook paid
    PROCESSING --> FAILED: webhook failed
    REQUIRES_PAYMENT --> EXPIRED: 15' không thanh toán
    PAID --> REFUNDED: P1
    FAILED --> [*]
    EXPIRED --> [*]
```

Quy tắc:
- **Không endpoint nào set `PAID` từ client** — RBAC chốt: không role nào có quyền; chỉ webhook
  signature-verified hoặc admin `payments.reconcile`.
- `payment_webhook_events` có `UNIQUE(provider, event_id)` — dedup trước TX (TB-04).
- Idempotency: `POST /payments` và `POST /bookings` bắt buộc `Idempotency-Key` header; key sống 24h trong `idempotency_keys` (store response snapshot để replay).
- Mock mode (ADR-001): `PAYMENT_PROVIDER=mock` → sau khi tạo payment, worker auto-transition `REQUIRES_PAYMENT → PAID` sau 3s, emit event y hệt webhook để đường code giống thật 100%.

## 3. Claim & accommodation listing lifecycle

```mermaid
stateDiagram-v2
    state claim {
        [*] --> SUBMITTED: PA-05..07 (evidence)
        SUBMITTED --> UNDER_REVIEW: admin nhận (AD-07)
        SUBMITTED --> CONFLICT: trùng place_id (TB-06)
        UNDER_REVIEW --> APPROVED: admin approve (audit)
        UNDER_REVIEW --> REJECTED: admin reject (lý do)
        REJECTED --> SUBMITTED: partner nộp lại evidence (PA-08)
    }
    state accommodation {
        [*] --> DRAFT: claim approved → owner=partner
        DRAFT --> PENDING_REVIEW: submit readiness (PA-09)
        PENDING_REVIEW --> ACTIVE: admin activate + readiness đủ (TB-07)
        PENDING_REVIEW --> DRAFT: thiếu điều kiện
        ACTIVE --> SUSPENDED: admin suspend (vi phạm)
        SUSPENDED --> ACTIVE: admin khôi phục
    }
```

Guards chính:
- Claim `CONFLICT` khi partial-unique `place_id` (chỉ 1 claim pending/approved mỗi place).
- `bookability` của accommodation = f(readiness checks): thiếu ảnh/mô tả/room/inventory/price/policy → `NOT_BOOKABLE` (TB-07). Chỉ `ACTIVE` + readiness đủ mới `VIVUGO_BOOKABLE`.
- Approve claim → TX: claim=APPROVED → accommodation.owner=partner → tạo readiness checks mặc định.

## 4. Trip lifecycle (khớp UX doc §6.10)

| State | Trigger | Guard |
|---|---|---|
| `DRAFT` (Create) | POST /trips hoặc save từ TP-09 | — |
| `COMPLETE` | hệ thống đánh giá: đủ ngày, ≥1 item/ngày, mọi item có entity hợp lệ (TB-10) | tự động sau mỗi save |
| `PUBLISHED` | POST /trips/:id/publish | trip phải COMPLETE + owner + (derived: có ≥1 chỉnh sửa thực) |
| `UNPUBLISHED` | DELETE publish | không ảnh hưởng derived đã tồn tại |
| `DERIVED` | CM-04 Use This Trip | source phải PUBLISHED; tạo lineage `trip_uses` |
| `ARCHIVED` | user archive | — |

`is_verified` chỉ system-issue (TB-08) — từ booking/check-in signals; không API user viết.

## 5. Inventory hold / recheck / expire

```mermaid
sequenceDiagram
    participant C as Client
    participant B as booking service
    participant DB as PostgreSQL

    C->>B: POST /bookings
    B->>DB: BEGIN
    B->>DB: SELECT * FROM room_inventory WHERE room_type_id=? AND stay_date BETWEEN ? FOR UPDATE
    B->>DB: CHECK booked+held < total (mọi ngày trong range)
    alt đủ
        B->>DB: UPDATE held = held + n (nếu n=1: đơn giản) / INSERT inventory_holds
        B->>DB: INSERT booking (PENDING) COMMIT
    else không đủ
        B->>DB: ROLLBACK
    end
    B-->>C: 201 hoặc 409 INVENTORY_UNAVAILABLE
```

Chống overbooking (3 lớp):
1. `SELECT … FOR UPDATE` lock row theo room_type.
2. DB CHECK `booked_units + held_units <= total_units` (chặn cuối cùng nếu bug code).
3. Cột `version` (optimistic) cho path bulk-edit của partner.

Recheck trước payment: khi POST /payments, verify hold còn hiệu lực (`expires_at > now()`,
`released_at IS NULL`) — nếu không → 409 HOLD_EXPIRED → client về BK-09.

Expire: job mỗi phút → hold quá hạn → release units (TX) + booking về EXPIRED nếu chưa paid.

## 6. Webhook reconciliation & audit event

- **Dedup:** `payment_webhook_events` insert-first (ON CONFLICT DO NOTHING) → nếu `inserted=false` → trả 200, không xử lý (TB-04).
- **Reconcile job (5'):** quét webhook events `processed=false` quá 2 phút → gọi provider API verify trạng thái payment thật → replay transition đúng (fix "delayed webhook" ở UX recovery).
- **Audit event:** mọi transition ghi `booking_status_events` / `claim_review_events` (append-only, TB-12 — không route update/delete). Payload: `{from, to, actor_type: user|partner|admin|system|webhook, actor_id, reason, request_id, at}`.

## 7. Test ma trận thiết kế (phiên 24–26 phải cover)

| # | Tình huống | Kết quả kỳ vọng |
|---|---|---|
| T1 | 2 request book cùng inventory cuối | 1 thành công 201, 1 lỗi 409 |
| T2 | Webhook same event_id x2 | lần 2 bị dedup, 200, không double-confirm |
| T3 | User paid xong nhưng webhook chưa đến → user polling | booking vẫn PENDING, UI "đang xác nhận" |
| T4 | Webhook đến sau khi hold expire | reconcile hoàn tiền, booking EXPIRED, units không bị giữ ma |
| T5 | Retry POST /bookings cùng Idempotency-Key | trả response gốc, không tạo booking 2 |
| T6 | Admin cancel booking PENDING | released hold + audit log |
| T7 | Client POST tự set payment PAID | 403 (RBAC) — không role nào |
| T8 | Reconcile job chạy khi webhook processed=false | tự fix trạng thái |
| T9 | Hold còn 1' → payment attempt | thành công (còn hiệu lực); 1' sau expire job không release hold đã convert |
