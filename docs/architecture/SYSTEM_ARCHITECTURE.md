# VivuGo — System & Deployment Architecture

> Trạng thái: **ACCEPTED — chốt ở Phiên 04 (2026-09-17)**
> Kèm theo: ADR-001 (modular monolith, monorepo), `docs/database/ERD.md`,
> `docs/api/API_CONTRACT.md`, `docs/api/RBAC_MATRIX.md`, `docs/ENVIRONMENT_STRATEGY.md`.
> Mọi sơ đồ dùng Mermaid; đọc từ trên xuống: component → deployment → flows → rules.

---

## 1. Component diagram (logical)

```mermaid
graph TB
    subgraph Clients["CLIENTS — không giữ secret server"]
        M["mobile/ Flutter<br/>Riverpod + GoRouter"]
        W["web/ Next.js (public)"]
        A["admin/ Next.js"]
        P["partner/ Next.js"]
    end

    subgraph BE["backend/ NestJS Modular Monolith — VPS, trust boundary"]
        direction TB
        GA["Gateway layer<br/>Guards · Validation · Rate limit<br/>Request ID · Error filter"]
        subgraph Modules["Domain modules"]
            AUTH["auth"]
            CAT["catalog<br/>place·dest·rest"]
            ACC["accommodation<br/>room·inventory·price"]
            BKG["booking"]
            PAY["payment"]
            TRP["trip"]
            COM["community"]
            CLM["claim"]
            AIS["ai"]
            NTF["notification"]
            MED["media"]
            ADM["admin ops"]
        end
        ADP["Provider adapters<br/>maps · weather · ai · email<br/>payment · storage"]
    end

    subgraph DATA["DATA — secret boundary, chỉ backend chạm"]
        PG[("PostgreSQL/PostGIS<br/>Supabase")]
        RED[("Redis<br/>rate limit · hold TTL")]
    end

    subgraph EXT["EXTERNAL PROVIDERS — qua adapter, có timeout/retry"]
        FB["Firebase Auth<br/>(verify ID token)"]
        FCM["Firebase Cloud Messaging"]
        GMP["Google Maps<br/>Places · Routes"]
        WEA["Weather API"]
        AIP["AI provider"]
        RES["Resend email"]
        POS["PayOS payment"]
        CLD["Cloudinary storage"]
    end

    M -->|"HTTPS REST + ID token"| GA
    W -->|"HTTPS REST / SSR fetch"| GA
    A -->|"HTTPS REST + admin token"| GA
    P -->|"HTTPS REST + partner token"| GA

    GA --> Modules
    Modules --> PG
    GA --> RED
    Modules --> ADP
    ADP --> FB & FCM & GMP & WEA & AIP & RES & POS & CLD
    POS -.->|"webhook (verify signature)"| PAY
```

**Đọc sơ đồ:**
- Mũi tên liền: request/response chủ động. Mũi tên đứt: callback/webhook từ provider.
- **Trust boundary** tại Gateway: mọi request từ 4 client phải qua guard (Firebase ID token → role/permission từ `RBAC_MATRIX.md`).
- **Secret boundary** tại DATA + EXT: chỉ backend giữ `DATABASE_URL`, provider API keys. Client chỉ giữ biến public (`NEXT_PUBLIC_*`, `--dart-define`).

---

## 2. Deployment diagram (physical)

```mermaid
graph TB
    U["User / Partner / Admin browser & app"]

    subgraph VERCEL["Vercel"]
        WEB["web/ Next.js<br/>SSR/ISR · env: NEXT_PUBLIC_*"]
        ADM["admin/ Next.js<br/>SPA · env: NEXT_PUBLIC_*"]
        PRT["partner/ Next.js<br/>SPA · env: NEXT_PUBLIC_*"]
    end

    subgraph VPS["Oracle VPS (Ubuntu + Docker)"]
        NGX["Nginx :443<br/>TLS · gzip · rate limit L7"]
        API["backend/ NestJS container :3000<br/>health /health/live · /health/ready"]
        RED["Redis container :6379"]
        BAK["restic/cron backup → local + off-site"]
    end

    subgraph SUPA["Supabase"]
        PGP[("Postgres + PostGIS<br/>pooler :6543 / direct :5432")]
        STG[("Storage (không dùng P0 — ảnh qua Cloudinary)")]
    end

    subgraph EXT2["External services"]
        FB2["Firebase Auth/FCM"]
        GMP2["Google Maps Platform"]
        AIP2["AI provider"]
        POS2["PayOS"]
        CLD2["Cloudinary"]
        RES2["Resend"]
        WEA2["Weather API"]
    end

    U -->|"HTTPS"| VERCEL
    U -->|"HTTPS api.vivugo.example"| NGX
    NGX --> API
    API --> RED
    API -->|"pooled :6543 (app)<br/>direct :5432 (migrations)"| PGP
    API --> FB2 & GMP2 & AIP2 & POS2 & CLD2 & RES2 & WEA2
    POS2 -.->|"webhook POST /webhooks/payos"| NGX
    BAK -.-> PGP
```

**Domain plan (user bổ sung DNS khi có domain):** `vivugo.example` → Vercel (web),
`admin.` / `partner.` → Vercel, `api.` → VPS Nginx. TLS bằng Let's Encrypt (VPS) + Vercel auto (web).

**Scale path:** dọc trước (VPS upgrade), sau đó tách AI module thành service riêng nếu cần —
ADR-001 đã ghi cách extract.

---

## 3. Luồng nghiệp vụ chính

### 3.1. Auth (Firebase ID token → backend session context)

```mermaid
sequenceDiagram
    participant C as Client (mobile/web)
    participant FB as Firebase Auth
    participant B as Backend /auth
    participant DB as PostgreSQL

    C->>FB: signIn (email/Google — SH-05)
    FB-->>C: ID token (JWT, 1h)
    C->>B: GET /v1/auth/me + Bearer token
    B->>B: verify signature + audience + expiry (admin SDK)
    B->>DB: find user by firebase_uid
    alt chưa có profile
        B->>DB: create user + default role=user
    end
    B-->>C: profile + roles + permissions (không trả token server riêng ở P0)
    Note over C,B: mọi request sau gửi ID token; backend resolve role mỗi request (revocation an toàn)
```

Failure path: token hết hạn → 401 `AUTH_TOKEN_EXPIRED` → client refresh qua Firebase SDK rồi retry 1 lần; token sai audience → 401, không retry.

### 3.2. Discovery / search

```mermaid
sequenceDiagram
    participant C as Client
    participant B as Backend /catalog
    participant PG as PostgreSQL
    participant G as Google Maps adapter

    C->>B: GET /v1/places?near=...&q=...&filters=...
    B->>PG: PostGIS geo query + full-text + facets (index GIST)
    alt thiếu dữ liệu local
        B->>G: place search (server key, timeout 3s)
        G-->>B: candidates
        B->>PG: upsert place (source=google, freshness=now) — không chặn response
    end
    B-->>C: results + facet counts + source chips
```

Failure: Google lỗi → trả kết quả local + badge "dữ liệu local, có thể cũ"; không bao giờ lỗi trắng trang.

### 3.3. AI Planner (grounded, không bịa)

```mermaid
sequenceDiagram
    participant C as Client (TP-01..11)
    participant B as Backend /ai
    participant PG as PostgreSQL
    participant A as AI adapter
    participant G as Tools (Places/Routes/Weather)

    C->>B: POST /v1/ai/runs (constraints, idempotency key)
    B->>PG: insert ai_run(stage=received)
    B-->>C: 202 run_id (poll GET /runs/:id)
    B->>PG: load grounded candidates (places/inventory theo constraints)
    B->>G: khoảng cách/thời tiết nếu thiếu (timeout ngắn)
    B->>A: prompt(version từ AC-05) + candidates JSON schema
    A-->>B: itinerary draft (JSON)
    B->>B: grounding validation — mọi factual item phải có entity/source; bỏ item không evidence
    B->>PG: update run(stage=validated, result) + cost
    C->>B: GET /runs/:id → stage + result (KHÔNG có progress_percent)
```

Failure: A timeout/JSON lỗi → retry ≤2 với backoff → `stage=failed, reason` + **giữ nguyên kế hoạch hợp lệ trước đó** ở client; cost vượt budget ngày → từ chối với `AI_BUDGET_EXCEEDED`, không fallback bịa.

### 3.4. Booking + payment webhook (trái tim P0)

```mermaid
sequenceDiagram
    participant C as Client (BK-01..10)
    participant B as Backend
    participant PG as PostgreSQL
    participant P as PayOS / mock

    C->>B: POST /v1/bookings (room, dates, idempotency key)
    B->>PG: BEGIN; SELECT room_inventory FOR UPDATE (version)
    B->>PG: CHECK held+booked < total → INSERT hold (TTL 15')
    B-->>C: 201 booking(pending) + hold_expiry
    C->>B: POST /v1/payments (booking_id)
    B->>P: create payment link (mock: auto)
    B-->>C: payment_url / mock confirm
    P-->>B: webhook event (signature)
    B->>B: verify sig + dedup UNIQUE(provider,event_id)
    B->>PG: TX: payment=paid → booking=confirmed → hold→booked units
    B-->>C: (poll) booking confirmed → BK-10
    B->>PG: confirm bên ngoài TX: email/FCM (fail không rollback booking)
```

Failure paths (bắt buộc test ở Phiên 25–27):
- 2 request cùng inventory cuối → chỉ 1 thắng (FOR UPDATE + constraint DB).
- Webhook trễ > 15' → hold đã expire → reconcile job trả payment, không giữ units ma.
- Webhook duplicate → dedup bỏ qua, trả 200.
- Client tự báo "đã thanh toán" → bị bỏ qua, chỉ tin webhook/reconcile (RBAC: không role nào có quyền set payment success).

### 3.5. Partner claim

```mermaid
sequenceDiagram
    participant P as Partner (PA-01..08)
    participant B as Backend /claims
    participant A as Admin (AD-07/08)
    participant DB as PostgreSQL

    P->>B: POST /claims (place_id + evidence)
    B->>DB: check partial-unique place_id (đang pending/approved?)
    alt trùng claim
        B-->>P: 409 CLAIM_CONFLICT (PA-08 hiện "đang xét")
    else ok
        B-->>P: 201 pending
    end
    A->>B: approve/reject (audit log bắt buộc)
    B->>DB: claim=approved → accommodation.owner=partner, listing ready
    B--)P: email + in-app "approved"
```

### 3.6. Media upload

```mermaid
sequenceDiagram
    participant C as Client (PA-06/PA-10)
    participant B as Backend /media
    participant CL as Cloudinary

    C->>B: POST /v1/media/upload-url (mime, size, purpose)
    B->>B: validate type/size + permission
    B->>CL: sign upload params (server secret)
    B-->>C: signed params + public_id
    C->>CL: upload trực tiếp (signed)
    C->>B: POST /media/complete (public_id)
    B->>CL: verify asset exists + moderation flag
    B-->>C: media record (id, url, meta)
```

Secret boundary: API secret của Cloudinary không bao giờ xuống client; client chỉ nhận signed params one-time.

### 3.7. Notification

```mermaid
graph LR
    EV["Domain event (booking confirmed, claim approved…)"] --> NTF["notification module<br/>outbox table"]
    NTF --> W1["worker: FCM push (mobile)"]
    NTF --> W2["worker: Resend email"]
    NTF --> W3["worker: in-app inbox (SH-10)"]
    W1 -.->|"fail → retry 3, ghi failure"| NTF
```

Quy tắc: notification là **outbox sau commit** — gửi thất bại không bao giờ ảnh hưởng state nghiệp vụ ("không báo booking failed vì email lỗi").

---

## 4. Module & adapter boundary (quy tắc cứng)

1. **Module A không import repository của module B** — chỉ qua service public của B hoặc event. Cấm cycle; CI check (Phiên 10).
2. **Client không bao giờ chạm DB** — mọi query qua REST API.
3. **AI module không truy cập DB trực tiếp** — nhận data qua tools/service được inject (grounding data là explicit input), chống prompt-injection đọc DB tự do.
4. **Provider chỉ qua adapter interface** (`IMapsAdapter`, `IWeatherAdapter`, `IAiAdapter`, `IPaymentAdapter`, `IEmailAdapter`, `IStorageAdapter`) — môk được, swap được, timeout/retry chuẩn chung.
5. **Webhook endpoint không qua guard JWT** — xác bằng signature + dedup; path tách `/webhooks/*` có rate limit riêng.
6. **Admin/partner routes tách prefix** `/v1/admin/*`, `/v1/partner/*` — guard role khác nhau, dễ audit.

---

## 5. Health, logging, observability, backup

| Mảng | Quyết định P0 |
|---|---|
| Health | `GET /health/live` (process) + `GET /health/ready` (DB ping + Redis ping); Nginx dùng ready cho upstream check |
| Logging | pino JSON structured; mọi log có `requestId` (từ gateway); **redaction bắt buộc** cho authorization header, token, email, phone, payment keys |
| Metrics | Prometheus `/metrics` (nội mạng): latency p50/p95/p99 per route, error rate, DB pool, AI cost/run, queue depth outbox |
| Tracing | requestId propagates qua log; P1 mới thêm OpenTelemetry nếu cần |
| Alerts | P0: uptime monitor (UptimeRobot→email) + log-based alert cho: webhook verify fail >3/5', DB pool >80%, AI budget >80% |
| Backup | Supabase daily backup (managed) + `pg_dump` custom nightly restic → off-site; **restore drill** 1 lần ở Phiên 39; RPO 24h / RTO 4h (đủ cho đồ án) |
| Rotation | Log VPS giữ 14 ngày (logrotate); DB retention audit logs 1 năm |
