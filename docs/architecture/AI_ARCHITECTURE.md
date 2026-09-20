# VivuGo — AI Architecture (Safe & Grounded)

> Trạng thái: **ACCEPTED — chốt ở Phiên 08 (2026-09-17)**
> Tham chiếu: ADR-001 (Decision 5 — AI Operator bundle), `SYSTEM_ARCHITECTURE.md` §3.3 (AI flow),
> `STATE_MACHINES.md`, ERD §10 (`ai_providers`, `ai_models`, `ai_prompts`, `ai_tool_policies`,
> `ai_runs`, `ai_usage_daily`), `API_CONTRACT.md` §2.7 + error codes `AI_*`.
> Nguyên tắc gốc (UX 1.4): **AI visible, bounded, explainable** — không bịa, không ẩn, có thể audit.

---

## 1. Pipeline tổng thể

```mermaid
graph LR
    A["1. Validate request<br/>(destination/dates/budget/interests)"] --> B["2. Deterministic retrieval<br/>(DB candidates theo constraint)"]
    B --> C["3. Backend ranking<br/>(Discovery Score, KHÔNG qua AI)"]
    C --> D["4. Prompt orchestration<br/>(layers §3, version từ AC-05)"]
    D --> E["5. AI call qua adapter<br/>(timeout/retry §5)"]
    E --> F["6. Schema parse<br/>(JSON strict, fail → retry ≤2)"]
    F --> G["7. Grounding validation<br/>(mọi item phải có evidence)"]
    G --> H["8. Itinerary optimization<br/>(route/distance backend tính)"]
    H --> I["9. Persist ai_runs<br/>(stage/trace/cost) → response"]
    E -.->|error| FB["Failure path §6<br/>giữ kế hoạch cũ"]
    F -.->|schema fail ×2| FB
    G -.->|evidence thiếu| FB
```

Quy tắc cứng: **bước 2–3 và 8 chạy ở backend deterministic** — AI chỉ sắp xếp/chọn trong candidates
có sẵn, không tự sinh địa điểm. Đây là biên giới giữa "AI planner" và "AI bịa".

## 2. Provider adapter & config

```text
IAiAdapter (interface duy nhất AI module gọi)
  ├─ generateJson<T>(prompt, schema, opts) → { data | AiError }
  ├─ config: base_url, model, timeout, max_output_tokens — đọc từ ai_providers/ai_models
  └─ secret: secret_ref = TÊN BIẾN MÔI TRƯỜNG (VD "AI_API_KEY"), KHÔNG BAO GIỜ lưu giá trị key trong DB

Adapter implementation: GeminiAdapter | OpenAICompatAdapter (cùng interface, chọn qua ai_providers.is_active)
```

- Admin (`AC-02/AC-03`) chỉ thao tác metadata + `secret_ref`; API **không trả key** (test RBAC #15).
- Rotate key = user sửa env var trên VPS + restart — không cần đổi DB.
- Config cache in-memory 60s; `ai_enabled=false` (system_settings) → mọi run bị từ chối `AI_DISABLED`.

## 3. Prompt layers & versioning

| Layer | Nội dung | Ai quản | Version |
|---|---|---|---|
| L0 System | vai trò, ngôn ngữ (vi), quy tắc "chỉ dùng data cung cấp", format JSON | AC-06, chỉ AI Operator | semver + `status=draft/published/archived` |
| L1 Task | định nghĩa task planner: chọn từ candidates, phân bổ ngày, pace | AC-06 | semver |
| L2 Constraints | dữ liệu run cụ thể: dates, budget, interests, weather | tự sinh từ request (không edit tay) | theo run |
| L3 Grounding data | JSON candidates (place_id, name, price, hours, source, freshness) | backend chèn | theo run |
| L4 Tool schema | JSON Schema của output (§4) | AC-09 | semver |

Quy tắc publish: prompt mới phải qua AC-07 diff/review rồi `published`; run luôn ghi
`prompt_version` dùng — replay được đúng prompt cũ (audit + regression).

## 4. Tools & JSON schemas

### 4.1. Tool chính (backend thực thi, AI không gọi trực tiếp)

| Tool | Input | Nguồn | Ghi chú |
|---|---|---|---|
| `search_candidates` | geo + dates + interests | DB (places/accommodations) | deterministic, luôn chạy trước |
| `get_weather` | destination, date range | weather adapter + `weather_cache` | timeout 3s, cache 1h |
| `get_route` | order của items | Google Routes adapter | backend tính lại sau khi AI chọn thứ tự |
| `check_price` | accommodation, dates | room_rates/inventory | giá cuối cùng LUÔN từ đây |

Quy tắc: tool có `tool_policies` (ai_tool_policies) — mặc định read-only, không tool nào ghi DB.
AI chỉ được gọi qua wrapper có timeout + budget (§5).

### 4.2. Output JSON Schema (rút gọn — file đầy đủ tạo ở Phiên 29)

```json
{
  "type": "object",
  "required": ["days", "disclosure"],
  "properties": {
    "days": {
      "type": "array",
      "items": {
        "type": "object",
        "required": ["day_index", "items"],
        "properties": {
          "day_index": { "type": "integer" },
          "items": {
            "type": "array",
            "items": {
              "type": "object",
              "required": ["kind", "entity_ref", "slot"],
              "properties": {
                "kind": { "enum": ["PLACE", "RESTAURANT", "ACCOMMODATION", "TRANSIT", "FREE_TIME"] },
                "entity_ref": { "type": "string", "description": "bắt buộc: id từ candidates — AI KHÔNG được đặt tên tự do" },
                "slot": { "type": "string" },
                "reason": { "type": "string", "description": "lý do chọn, hiển thị cho user" }
              }
            }
          }
        }
      }
    },
    "disclosure": { "type": "string", "description": "câu AI disclosure hiển thị trên TP-08/09" }
  },
  "additionalProperties": false
}
```

`entity_ref` là chốt chặn bịa: mọi item phải trỏ về candidate thật. Parse fail hoặc ref lạ → validation fail (§6).

## 5. Cost, rate limits, timeout/retry/fallback

| Kiểm soát | Giá trị P0 | Ghi chú |
|---|---|---|
| Rate limit user | 5 run đang chạy / 10 run/ngày | `429 RATE_LIMITED` |
| Timeout mỗi AI call | 45s | vượt → hủy, tính retry |
| Retry | ≤2 với backoff 2s/8s, chỉ khi error type retryable | schema fail cũng tính |
| Budget | `ai_usage_daily` tổng hợp chi phí; cap ngày qua system_settings `ai_daily_budget_minor`; vượt → `AI_BUDGET_EXCEEDED`, admin thấy alert | từ chối sớm TRƯỚC khi call |
| Fallback | **KHÔNG có fallback "generate tự do"** — fail thì báo fail | tránh bịa là ưu tiên số 1 |
| Max output tokens | 4000 | chặn chi phí biên |
| Concurrency | 2 run song song/provider | bảo vệ quota provider |

## 6. Failure behavior — không mất kế hoạch hợp lệ trước đó

```mermaid
stateDiagram-v2
    [*] --> RECEIVED
    RECEIVED --> RETRIEVING: candidates loaded
    RETRIEVING --> GENERATING
    GENERATING --> VALIDATING
    VALIDATING --> COMPLETED: output_validated=TRUE
    VALIDATING --> FAILED: evidence thiếu / schema fail ×2
    GENERATING --> FAILED: timeout ×3 / provider error
    FAILED --> [*]: run FAILED, reason code
    COMPLETED --> [*]: run COMPLETED, result lưu
```

Quy tắc client (TP-08/TP-09):
- Run FAILED → UI hiện lỗi + nút "Thử lại" + **itinerary cũ đang mở giữ nguyên không đổi** (recovery rule UX §9). Không clear state.
- Run đang chạy mà user rời màn → background poll tiếp; quay lại thấy stage hiện tại.
- Stage hiển thị là **chips theo mũi tên §1** (RETRIEVING → GENERATING → VALIDATING), không progress % (khớp ADR + UX "không fake progress").

## 7. Grounding / freshness / conflict validation matrix

| Check | Điều kiện fail | Hành động |
|---|---|---|
| Entity tồn tại | `entity_ref` không có trong candidates | drop item; nếu day rỗng → run FAILED `AI_GROUNDING_FAILED` |
| Opening hours | item ngoài giờ mở (dữ liệu có) | drop + reason; day không rỗng → chỉ gợi ý thay thế qua TP-10 |
| Freshness | `data_sources.fetched_at` > 30 ngày với price/availability | badge "dữ liệu có thể cũ" trên item, KHÔNG drop |
| Price/availability | room không còn inventory | thay bằng alternative (TP-10) + flag; KHÔNG hiển thị giá ảo |
| Conflict weather | mưa ≥70% ngày outdoor item | chuyển gợi ý indoor + disclosure |
| Budget | tổng vượt budget >15% | optimizer giảm hạng mục, disclosure "đã điều chỉnh theo ngân sách" |
| PII | prompt/output chứa pattern phone/email/Card | redact + log vào ai_runs.trace (mask) |

Mọi check chạy ở backend TRƯỚC khi trả client — client tin `output_validated=TRUE`.

## 8. Test dataset & fixtures (chuẩn bị ở Phiên 29, test 30–33)

| Fixture | Mục đích |
|---|---|
| `fixtures/ai/candidates-hoi-an.json` | 20 place + 5 accommodation thật trong DB seed, freshness đa dạng |
| `fixtures/ai/prompts/*.txt` | prompt version snapshot dùng cho regression |
| `fixtures/ai/outputs/broken-schema.json` | schema parse fail |
| `fixtures/ai/outputs/invented-place.json` | entity_ref lạ → grounding fail |
| `fixtures/ai/outputs/valid.json` | hợp lệ → COMPLETED |
| `fixtures/ai/outputs/stale-price.json` | freshness flag |
| Mock adapter | `MockAiAdapter` trả fixture theo tên — CI không gọi provider thật |
| Dataset đánh giá | 10 case đầu vào chuẩn → chấm: % item có evidence, % ngày đủ item, budget adherence — chạy khi đổi prompt version (AC-11) |

Regression rule: đổi prompt version → chạy dataset → pass-rate không giảm mới được publish.
