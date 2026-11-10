# VivuGo Ranker — Đặc tả mô hình AI tự huấn luyện (v1)

> Nguồn yêu cầu: đề cương "Đồ án chuyên ngành 2 — VivuGo" (mục *Huấn luyện mô hình AI cá nhân hoá/xếp hạng*, *Logic trí tuệ nhân tạo*, *Đánh giá mô hình*).
> Trạng thái: v1 — 2026-11-10. Chủ sở hữu: Claude Code (lead). Mọi thay đổi đặc trưng phải cập nhật file này **và** `ml/vivugo_ml/features.py` **và** `backend/src/personalization/feature-builder.ts` (có test đối chiếu).

## 1. Bài toán

Cho một người dùng `u`, một địa điểm ứng viên `i` (PLACE / RESTAURANT / ACCOMMODATION có thật trong catalog) và ngữ cảnh `c` (thành phố, thời tiết, thời điểm), dự đoán

`p(u, i, c) = P(người dùng có tương tác tích cực với i | u, i, c)`

— đây là **PersonalizationScore**. Mô hình: **Logistic Regression pointwise** (scikit-learn), đúng như đề cương. So sánh offline với: Popularity, Distance, Random, Random Forest, Gradient Boosting.

Mô hình **không sinh địa điểm**: backend luôn lấy ứng viên thật từ catalog rồi mới chấm điểm (grounding). AI API (LLM) chỉ viết lịch trình từ danh sách đã xếp hạng.

## 2. Vai trò trong app (tích hợp)

`FinalScore = PersonalizationScore × ContextMultiplier` (sắp xếp; hoà điểm → DiscoveryScore làm tie-break)

- **PersonalizationScore**: xác suất từ mô hình đã học (chỉ đặc trưng người dùng × địa điểm, **không** có đặc trưng thời tiết/giờ — dữ liệu train không chứa ngữ cảnh đó nên không được tuyên bố mô hình "học" thời tiết).
- **ContextMultiplier** ∈ [0.5, 1] — **luật minh bạch**, không học: đóng cửa vào giờ dự kiến → 0.5 (hoặc lọc bỏ trong Planner); mưa × ngoài trời → 0.8; quá xa (> 25 km so với tâm chuyến đi) → 0.85; thiếu dữ liệu → 1.0 (không phạt điều không biết).
- **DiscoveryScore**: điểm xếp hạng hiện có của catalog, chỉ để phá hoà (tránh đếm trùng rating vốn đã nằm trong mô hình).
- Báo cáo ablation: LR thuần / LR × context / baseline catalog.

Điểm dùng ở:
1. **"Dành cho bạn"** (Home + Explore, web & mobile) — `GET /v1/recommendations?city=&type=&limit=&weather=`.
2. **Sắp xếp "Phù hợp với bạn"** ở Explore/Stays — `sort=for_you` trên `/v1/catalog/items`.
3. **AI Planner** — xếp hạng ứng viên trước khi gửi top-N cho LLM (thay sort theo ownership tại `backend/src/ai/planner.service.ts`).
4. **`plan.suggest_replacements`** — xếp hạng địa điểm thay thế bằng FinalScore.
5. **Admin AI hub** — feature key `personalization.ranker`: bật/tắt, xem `model_version`, chỉ số, ngày train; tắt → quay về DiscoveryScore (baseline).

Mỗi kết quả trả về `score` (0–1), `matchPercent` (làm tròn), `reasons[]` (mã + nhãn tiếng Việt), `modelVersion`.

## 3. Dữ liệu

| Mã | Nguồn | Thật/mô phỏng | Dùng để |
|---|---|---|---|
| **R1** | Đánh giá Google Maps (SerpApi `google_maps_reviews`) của các địa điểm trong vùng phục vụ (Đà Nẵng, Hội An, Huế) | Thật | Train + **đánh giá chính** |
| **R2** | Log tương tác trong app (`user_interactions`) từ người dùng thử nghiệm | Thật | Đánh giá trên chính sản phẩm; train khi đủ lớn |
| **S1** | Người dùng mô phỏng (persona), hành vi sinh từ thuộc tính thật của địa điểm | Mô phỏng | Chỉ bổ sung cold-start; luôn báo cáo tách riêng |

### 3.1 R1 — lịch sử đánh giá Google của người đánh giá (thiên người Việt)
Vấn đề: chỉ lấy đánh giá theo từng địa điểm thì hầu hết người đánh giá chỉ xuất hiện 1 lần → không có lịch sử để cá nhân hoá. Giải pháp 3 pha (ngân sách gói Free ~246 lượt; script đọc quota trước mỗi pha và **dừng** khi còn < 20):
1. **Pha A — địa điểm** (≤ 30 lượt `google_maps`, `hl=vi`, `gl=vn`): Đà Nẵng / Hội An / Huế × nhóm loại (bãi biển, nhà hàng địa phương, quán cà phê, di tích/văn hoá, thiên nhiên, chợ/mua sắm, bar/giải trí, khu vui chơi). → ~400–600 địa điểm (place_id, tên, loại, gps, rating, số đánh giá, price, giờ mở cửa, địa chỉ).
2. **Pha B — tìm người đánh giá** (≤ 50 lượt `google_maps_reviews`, `hl=vi`, sort `newestFirst`): trên các địa điểm phổ biến nhất. Thu `contributor_id`, ưu tiên Local Guide, có nhiều đánh giá, văn bản tiếng Việt.
3. **Pha C — lịch sử của từng người** (≤ 140 lượt `google_maps_contributor_reviews`, `hl=vi`): mỗi lượt trả về lịch sử đánh giá của một người. Giữ các đánh giá có địa điểm nằm trong vùng Đà Nẵng/Hội An/Huế (theo gps/địa chỉ); địa điểm mới → thêm vào tập item. Giữ người có ≥ 3 đánh giá trong vùng.
- Cache mọi phản hồi thô vào `ml/data/raw/serpapi/*.json` (gitignored), không gọi lại cùng truy vấn; log số lượt dùng từng pha.
- Ẩn danh: `user_key = sha256(SALT + contributor_id)`; **không** lưu tên, ảnh, link hồ sơ, văn bản đánh giá đầy đủ (chỉ giữ cờ ngôn ngữ, độ dài, ngày). Mã băm vẫn là dữ liệu cá nhân → dữ liệu thô chỉ nằm trên máy nhóm, xoá sau khi bảo vệ; chỉ công bố số liệu tổng hợp. SALT nằm trong `ml/.env` (gitignored).
- Ngày: dùng `iso_date` nếu có; ngày tương đối thô → chỉ dùng để sắp thứ tự, bỏ các bản ghi trùng ngày khi chia theo thời gian.
- Ngôn ngữ: `is_vi = 1` nếu văn bản có dấu tiếng Việt — báo cáo riêng nhóm người Việt.
- Nhãn: rating ≥ 4 → **trải nghiệm tích cực** (dương); ≤ 2 → âm tường minh; 3 → bỏ. Trong báo cáo gọi đúng tên: R1 đo *trải nghiệm tích cực*, là **proxy** cho "quan tâm"; không tuyên bố R1 kiểm chứng tỉ lệ click.

### 3.1b R2b — khảo sát sở thích có kiểm soát (nhãn "quan tâm" thật)
Trang `/khao-sat-so-thich` (web) và màn tương ứng (mobile): người dùng khai báo sở thích + ngân sách, sau đó được hiện 24 địa điểm thật (trộn ngẫu nhiên theo nhóm loại, thứ tự ngẫu nhiên) và chọn **Quan tâm / Không quan tâm / Bỏ qua**. Mỗi lựa chọn ghi `user_interactions` (`survey_like` / `survey_dislike`, `surface='survey'`). Mục tiêu: 15–30 người × 24 nhãn ≈ 400–700 nhãn có lịch sử đầy đủ → tầng đánh giá cá nhân hoá trên chính sản phẩm.

### 3.2 Bổ sung catalog
Các địa điểm tìm được ở R1 được nhập vào DB (`places` / `restaurants`, `status=ACTIVE`, provenance `SERPAPI`, `DISCOVERY_ONLY`, mô tả lấy đúng từ nguồn hoặc để trống) bằng script idempotent theo `external_id = place_id`. Khách sạn từ R1 chỉ dùng làm dữ liệu train (không tạo `accommodations` vì đó là listing có đặt phòng) — trừ khi đã tồn tại.

### 3.3 R2 — `user_interactions`
Bảng mới (migration additive):
`id, user_id, entity_type (PLACE|RESTAURANT|ACCOMMODATION), entity_id, event, surface, context (jsonb: city, weather, position, query, rec_request_id), model_version, created_at`.
Sự kiện và trọng số nhãn:

| event | ý nghĩa | nhãn |
|---|---|---|
| `impression` | hiện trong danh sách gợi ý | (mẫu âm nếu không có sự kiện dương trong 30 phút) |
| `view_detail` | mở trang chi tiết | dương yếu (0.5) |
| `favorite` / `unfavorite` | thả / bỏ tim | dương / huỷ |
| `add_to_trip` / `remove_from_trip` | thêm / bỏ khỏi lịch trình | dương / âm |
| `book` / `reserve` | giữ phòng / đặt bàn | dương mạnh |
| `review_positive` / `review_negative` | đánh giá ≥4 / ≤2 | dương / âm |
| `dismiss` | bấm "Không quan tâm" trên thẻ gợi ý | âm |
| `survey_like` / `survey_dislike` | lựa chọn trong khảo sát sở thích (3.1b) | dương / âm |

API: `POST /v1/interactions` (batch ≤ 50, cần đăng nhập, idempotent theo `client_event_id`), rate-limit. Backend tự ghi `favorite`, `add_to_trip`, `book`, `reserve`, `review_*` ở server (không tin client); client chỉ gửi `impression`, `view_detail`, `dismiss`.

### 3.4 S1 — mô phỏng (chỉ cold-start)
- 400 persona: `travel_styles` (1–3 trong {beach, food, culture, nature, adventure, relax, nightlife, shopping}), `budget_level` ∈ {BUDGET, MID, LUXURY}, thành phố, kích thước nhóm.
- Tiện ích ẩn: `U = β·style_match + γ·budget_fit + δ·quality + ε·popularity − λ·distance + η·weather_fit + noise(σ)`; **các hệ số và σ được lấy từ phân phối ngẫu nhiên theo từng persona** (không cố định), và một phần tương tác được lấy mẫu theo độ phổ biến thực từ R1 → mô hình không thể "học lại đúng một luật".
- Mỗi persona sinh 15–40 phiên (impression → click/fav/add) trên ứng viên thật của catalog.
- **S1 không bao giờ được trộn vào tập train/test của R1/R2 và không xuất hiện trong bảng kết quả chính.** S1 chỉ dùng để: (a) kiểm tra pipeline end-to-end, (b) khởi tạo model khi chưa có dữ liệu thật (không dùng cho model phát hành nếu R1 đủ). Kết luận dựa trên R1/R2.

## 4. Đặc trưng (feature vector)

Chỉ dùng thông tin **trước** thời điểm tương tác (chống rò rỉ). Tất cả tính bằng cùng một hàm ở Python và TypeScript.

**Hồ sơ người dùng (u)** — một biểu diễn duy nhất cho cả train và serving:
`u_style` (vector 10 chiều theo nhóm loại) = trộn có trọng số giữa (a) tỉ lệ nhóm loại trong lịch sử dương (Laplace) và (b) sở thích khai báo (ánh xạ style → nhóm loại cố định trong `config`): `u_style = (n·hist + k·declared)/(n+k)`, k = 3; không có cả hai → vector đều (cold-start). Ở R1 chỉ có (a) → serving dùng đúng công thức, nên không lệch phân phối.
- `u_hist_n` = log1p(số tương tác dương trước thời điểm đang xét).
- `u_price_pref` = trung bình price level đã ghé (lịch sử) hoặc ánh xạ budget khai báo (BUDGET=1, MID=2, LUXURY=3); thiếu → `u_price_known=0`.

**Địa điểm (i)** — thống kê item tính **chỉ từ dữ liệu train** (snapshot trước điểm cắt), không lấy rating của chính bản ghi test:
- `i_group_*` one-hot 10 nhóm (beach, food, cafe, culture, nature, nightlife, shopping, stay, attraction, other); `i_type_*` (3).
- `i_rating_bayes` = (v·R + m·C)/(v+m), m = 20; `i_log_reviews` = log1p(v) — từ snapshot Google tại thời điểm thu thập trừ đi đóng góp của bản ghi đang xét (hoặc chỉ từ đánh giá train khi đánh giá offline).
- `i_price_level` + `i_price_known` (báo cáo tỉ lệ thiếu).

**Tương tác u×i (lõi cá nhân hoá)**:
- `x_style_match` = cosine(u_style, onehot(i_group)) — chính là mức ưa thích nhóm của u.
- `x_price_gap` = |i_price_level − u_price_pref| (0 nếu thiếu một trong hai) và `x_price_unknown`.
- `x_cooc` = **tín hiệu cộng tác (collaborative)**: trung bình độ tương đồng item–item (cosine trên ma trận đồng xuất hiện người dùng–địa điểm, tính từ train) giữa i và các địa điểm u đã thích; xuất bảng lân cận top-20 mỗi item ra JSON để backend tra cứu.
- `x_same_city_as_hist` = tỉ lệ lịch sử của u ở cùng thành phố với i.

Đã loại (theo phản biện): đặc trưng thời tiết/giờ/khoảng cách tới vị trí người dùng (không có trong dữ liệu train → chuyển sang ContextMultiplier luật), `i_bookable`, `u_is_new`, `u_avg_price_level` trùng lặp.

Tiền xử lý: StandardScaler cho số, passthrough nhị phân/one-hot. Xuất mean/scale ra JSON.

## 5. Huấn luyện

- Mẫu: mỗi tương tác dương (u,i) + **k = 4 mẫu âm ngẫu nhiên đều** từ địa điểm cùng thành phố mà u chưa tương tác + mọi âm tường minh. Train và test dùng **cùng** bộ lấy mẫu.
- Chia tập: **leave-last-out theo thời gian** cho người có ≥ 3 tương tác dương (cuối → test, áp chót → val); người còn lại chỉ vào train. Thêm **GroupKFold theo user (k=5)** và một lần **leave-items-out** (20% địa điểm không xuất hiện khi train) để kiểm tra khả năng tổng quát với địa điểm mới.
- LogisticRegression(`C` grid {0.01, 0.1, 1, 10}, `class_weight='balanced'`, `max_iter=2000`), chọn theo NDCG@10 trên validation.
- So sánh: Random, Popularity (i_rating_bayes·log reviews), **ItemKNN collaborative** (thuần cộng tác, dùng `x_cooc`), RandomForest(300), HistGradientBoosting.
- **Ablation**: LR chỉ đặc trưng phổ biến (rating, reviews) vs LR đầy đủ; bỏ `x_cooc`; bỏ hồ sơ người dùng — để chứng minh lợi ích đến từ cá nhân hoá chứ không chỉ từ rating.
- Chỉ train trên R1 (+ R2 khi có); **không** dùng S1 cho model phát hành.
- Seed cố định 42; mọi lần chạy ghi `ml/reports/metrics.json` + `run.log`.

## 6. Đánh giá

Hai tầng (nêu rõ n ở mọi bảng, kèm **khoảng tin cậy 95% bootstrap theo người dùng**, 1000 lần):
- **Tầng A — phân loại & xếp hạng mức item (mọi người dùng)**: GroupKFold theo user. Phân loại: Accuracy, Precision, Recall, F1 (ngưỡng tối ưu F1 trên val), ROC-AUC. Xếp hạng: với mỗi đánh giá dương bị giữ lại, xếp item đó giữa **99 item âm ngẫu nhiên đều cùng thành phố** (chính) và 99 item âm theo độ phổ biến (biến thể "khó") → HitRate@5/10, Precision@5, Recall@10, NDCG@5/10, MRR.
- **Tầng B — cá nhân hoá (người có ≥ 3 tương tác)**: leave-last-out theo thời gian, cùng bộ chỉ số. Báo cáo tách: R1 toàn bộ, R1 người Việt (`is_vi`), R2b (khảo sát) nếu ≥ 10 người.
- S1 chỉ báo cáo trong phụ lục "kiểm tra pipeline".
- Kiểm thử ngữ cảnh (luật, unit test backend): mưa → địa điểm ngoài trời bị nhân 0.8; đóng cửa → 0.5/lọc; thiếu dữ liệu → không phạt; người dùng mới → thứ tự theo sở thích khai báo + chất lượng.
- Phân tích lỗi: 20 ca dự đoán sai tệ nhất → bảng trong báo cáo.
- Hình: ROC, PR, NDCG@K theo K, hệ số LR (top ±10), so sánh baseline (bar chart). Lưu `ml/reports/figures/*.png`.
- **Tiêu chí chấp nhận v1**: LR vượt Popularity về NDCG@10 trên R1 (nếu không vượt → báo cáo trung thực + phân tích, không chỉnh số).

## 7. Xuất mô hình & phục vụ

- `ml/export.py` → `backend/src/personalization/models/ranker-v1.json`:
  `{ model_version, trained_at, feature_order[], scaler: {mean[], scale[]}, coef[], intercept, threshold, groups/styles vocab, style_to_group map, context_rules, metrics_summary, data_summary }` và `item-neighbors-v1.json` (top-20 lân cận cộng tác mỗi item theo `external_id`/catalog id).
- Ánh xạ item: địa điểm R1 khớp với catalog qua `external_id` (place_id Google); item catalog không có trong R1 vẫn chấm được (x_cooc = 0, thống kê từ catalog).
- `ml/export.py` cũng sinh `backend/src/personalization/models/parity-fixtures.json` (≥ 30 ca: input thô → vector đặc trưng → xác suất). Jest test bắt buộc TypeScript khớp Python tới 1e-6.
- Backend `PersonalizationModule`: `FeatureBuilder`, `RankerService` (sigmoid(w·x+b)), `ReasonService` (top đóng góp dương `coef_j·x_j` → nhãn tiếng Việt: "Hợp sở thích ẩm thực", "Trong ngân sách", "Gần khu bạn hay đến", "Được đánh giá cao", "Trong nhà – hợp trời mưa", "Đang mở cửa"), cache điểm theo (user, city, weather) 60 s, fallback baseline khi tắt/không có model.
- Không cần server Python khi chạy app.

## 8. Cấu trúc thư mục

```
ml/
  SPEC.md            (file này)
  README.md          (cách chạy, nguồn dữ liệu, đạo đức dữ liệu)
  requirements.txt   (pandas, numpy, scikit-learn, matplotlib, requests, python-dotenv)
  vivugo_ml/
    config.py  collect_serpapi.py  import_catalog.py  export_app_data.py
    simulate.py  features.py  dataset.py  train.py  evaluate.py  export.py
  notebooks/VivuGo_Ranker_Report.ipynb   (bản đăng Kaggle: chỉ dùng dữ liệu đã tổng hợp/ẩn danh)
  data/ (gitignored: raw/, interim/, processed/)
  reports/ metrics.json  figures/  error_analysis.csv
  tests/ test_features.py  test_split_no_leak.py
```

## 9. Đạo đức & minh bạch
- Không bịa địa điểm/giá/rating; thiếu → trung tính + cờ `*_known`.
- Ẩn danh người đánh giá; không công bố dữ liệu thô của Google.
- UI hiển thị lý do đề xuất và cho phép "Không quan tâm".
- Ghi rõ phần dữ liệu mô phỏng trong báo cáo và giao diện admin.
