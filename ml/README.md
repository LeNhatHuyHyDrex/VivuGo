# VivuGo Ranker — pipeline ML

Mô hình xếp hạng cá nhân hoá (Logistic Regression pointwise) cho "Dành cho bạn", Explore và AI Planner.
Đặc tả đầy đủ: [`SPEC.md`](SPEC.md). Thư mục này chứa thu thập dữ liệu và pipeline offline hoàn chỉnh: đặc trưng, chia tập, huấn luyện, đánh giá, báo cáo, xuất JSON phục vụ.

## Nguồn dữ liệu

| Mã | Nguồn | Ghi chú |
|---|---|---|
| R1 | Google Maps qua SerpApi (`google_maps`, `google_maps_reviews`, `google_maps_contributor_reviews`), `hl=vi`, `gl=vn` | Đà Nẵng, Hội An, Huế. Dữ liệu thật. |
| R2 / R2b | `user_interactions` trong app, khảo sát sở thích | Thu sau (SPEC 3.3, 3.1b). |
| S1 | Người dùng mô phỏng | Chỉ cold-start / kiểm thử pipeline, luôn báo cáo riêng. |

### Ba pha thu thập R1 (gói Free ~246 lượt)
- **Pha A (≤30 lượt)**: tìm địa điểm theo 8 nhóm truy vấn × 3 thành phố + 6 truy vấn đặc thù (Sơn Trà, Ngũ Hành Sơn, Bà Nà, Cù Lao Chàm...).
- **Pha B (≤50 lượt)**: lấy đánh giá mới nhất của các địa điểm đông đánh giá nhất (trải đều thành phố × nhóm) để thu `contributor_id`.
- **Pha C (≤140 lượt)**: với từng người đánh giá, lấy lịch sử đánh giá của họ (mỗi lượt ~10 đánh giá), chỉ giữ đánh giá nằm trong 3 vùng phục vụ.
- Trước mỗi pha script đọc quota (`account.json`, không tốn lượt) và **dừng khi còn < 20**.
- Mọi phản hồi cache ở `ml/data/raw/serpapi/*.json` (khoá theo tham số); chạy lại tốn 0 lượt. Nhật ký lượt dùng: `_usage_log.jsonl`.

## R2 retraining recipe

1. In `backend/`, load `DATABASE_URL` into the caller's environment, then run `npm run ml:export`. The script reads `SALT` from `ml/.env` and exports anonymized interactions and preferences, excluding QA accounts.
2. In `ml/`, run `python -m vivugo_ml.pipeline all`. Optionally add `--r2-weight 1.0` (the default). The pipeline also works without the R2 CSV files.
3. Restart the backend to load the exported model files.

R2 uses leave-last-labelled-out evaluation when at least ten users have three labelled interactions, with user bootstrap confidence intervals. Impression and view-detail events are ignored. Budget is exported but is not a model feature. The serving graph uses R1 only to avoid app-user self-leakage.

## Cách chạy

### Huấn luyện / đánh giá / xuất offline (không cần mạng hoặc secret)

Các gói trong `requirements.txt` phải có sẵn. Chạy từ `ml/`, dùng dữ liệu CSV đã thu thập:

```powershell
cd ml
$env:PYTHONIOENCODING = 'utf-8'
python -m vivugo_ml.pipeline all
python -m pytest tests -q
# Nếu không có pytest:
python -m unittest tests.test_features tests.test_split_no_leak
```

Pipeline seed cố định 42, giới hạn native thread pool 1 để chạy ổn định trên CPU.
Thời gian pipeline cuối (gồm thực thi notebook): **90.5 giây**, dưới 5 phút.
Không import collector, không đọc các file env, không truy cập mạng, không nạp S1 vào R1.
Chạy lại thay thế các artifact ML và ba JSON model. Notebook chỉ cần `reports/metrics.json`
và `reports/figures/`; khi đăng Kaggle chỉ tải các artifact tổng hợp này, không tải `data/`.

Thứ tự module: `dataset.py` → `features.py` → `train.py` → `evaluate.py` → `export.py`;
`pipeline.py` điều phối, `leakage.py` chẩn đoán leakage; `reporting.py` dựng bảng/hình/notebook, `simulate.py` chỉ trả tóm tắt phụ lục S1.
Test parity cần các JSON đã xuất: chạy pipeline trước khi chạy toàn bộ test.

### Thu thập dữ liệu (lịch sử; có mạng, không thuộc pipeline offline)

```bash
cd ml
pip install -r requirements.txt
# khoá SerpApi đọc từ backend/.env.local (SERPAPI_API_KEY); SALT ẩn danh trong ml/.env
python -m vivugo_ml.collect_serpapi quota   # kiểm tra quota (không tốn lượt)
python -m vivugo_ml.collect_serpapi A       # pha A
python -m vivugo_ml.collect_serpapi B       # pha B
python -m vivugo_ml.collect_serpapi C       # pha C (tuỳ chọn: C 20 để giới hạn 20 lượt)
python -m vivugo_ml.collect_serpapi build   # dựng data/processed/{items,interactions} + reports/data_summary.json
```

Nhập địa điểm (không phải khách sạn) vào catalog (idempotent theo `external_id = place_id`):

```bash
cd backend
npm run ml:import           # đọc ml/data/processed/items.csv, nạp env từ .env.local
```

## Đầu ra
- `data/processed/items.parquet|csv`: place_id, tên, thành phố, nhóm, loại Google, toạ độ, rating, số đánh giá, price_level, giờ mở cửa (JSON), địa chỉ, thumbnail.
- `data/processed/interactions.csv`: `user_key, place_id, rating, date, is_vi, review_len, is_local_guide`.
- `reports/data_summary.json`: số item theo thành phố/nhóm, số người dùng, người có ≥3 đánh giá trong vùng, % tiếng Việt, phân bố rating, tỉ lệ thiếu price/giờ, lượt SerpApi đã dùng theo pha.
- `reports/metrics.json`: 3 giao thức (Tier A, Tier B, leave-items-out), slice toàn bộ/tiếng Việt,
  2 bộ ứng viên, 9 mô hình/ablation, chỉ số phân loại/xếp hạng, CI bootstrap theo người,
  số người/cặp/truy vấn, grid C và ngưỡng validation, phiên bản thư viện, thời gian chạy.
- `reports/metrics.md`: bảng tiếng Việt và diễn giải trung thực; `reports/figures/*.png`: 12 hình;
  `reports/error_analysis.csv`: 20 dương bị bỏ lỡ nặng nhất của Tier A/B, không chứa user key;
  `reports/run.log`: các bước chạy và số lượng tổng hợp.
- `notebooks/VivuGo_Ranker_Report.ipynb`: notebook tiếng Việt chỉ đọc artifact tổng hợp.
- `../backend/src/personalization/models/{ranker-v1,item-neighbors-v1,parity-fixtures}.json`:
  LR/scaler 29 đặc trưng, graph top-20 và 45 fixture serving có lịch sử **tự tạo**.

## Quyết định thiết kế

### Sửa sau lead review (2026-11-10) — thay thế kết quả cũ

Kết quả trước review có self-leakage và trộn nguồn item, đã bị rút khỏi headline.
`reports/review_reference.json` chỉ giữ số tổng hợp cũ với nhãn superseded/leaky để truy vết.
`reports/metrics.json`/`.md`, hình, notebook và ba JSON export đều từ giao thức đã sửa.

1. **Leave-user-out thật cho x_cooc:** với ma trận dương nhị phân B và hàng b của u,
   dùng `co_counts - b.T@b`, `item_counts - b`; sau đó tính lại cosine và top-20.
   Không chỉ bỏ self-edge item, không chỉ trừ tử số, không tái dùng top-20 cũ.
   Mỗi cặp train, validation, test và training release đều dùng graph bỏ toàn bộ u.
   ItemKNN lấy đúng cùng x_cooc chưa scale, không dùng một implementation riêng.
   Chỉ tính/cache hàng candidate cần dùng; test so với dựng lại graph từ đầu, cả khi vượt cutoff 20.
2. **Serving:** graph JSON cố định được tính từ contributor Google R1 ẩn danh, không cập nhật
   từ lịch sử app-user đang chấm. Với người app độc lập/chưa liên kết contributor train, bỏ hàng
   người đó không đổi graph vì không có hàng tương ứng. Đây là **giả định population**, không phải
   bảo đảm rằng không có cùng một người thật: overlap ẩn danh không xác minh được từ export.
   Nếu app liên kết user với contributor R1 hoặc sau này train graph trên R2/app-users,
   phải phục vụ graph đã bỏ người đó (hoặc graph cross-fit); JSON tĩnh full không đủ để bảo đảm LOU.
   Fixture dùng lịch sử tự tạo của người độc lập, không mô phỏng người train đã liên kết.
3. **Nguồn item đồng nhất ở giao thức CHÍNH:** chỉ 428 item không lưu trú có place_id,
   rating Google không thiếu và reviews_count>0. Bỏ 9 item có place_id nhưng thiếu snapshot
   (trên toàn catalog có 438 place_id, 402 contributor-only). Contributor-only không sinh nhãn
   supervised, positive ranking hoặc negative candidate trong giao thức chính; vẫn đóng góp
   lịch sử dương trước điểm cắt và graph train. Không thêm `i_stats_known` hay feature source.
   Bảng PHỤ fit riêng cặp trộn nguồn với LOU đã sửa, không dùng chọn model release.
4. **Chẩn đoán bắt buộc:** lưu phân bố tất cả feature theo nguồn × nhãn × observed/sampled,
   trước/sau source control; permutation importance RF cũ (fold 1 test người, 5 lần, giảm ROC-AUC,
   không phải giảm NDCG), và độ phủ x_cooc test. Đây là chẩn đoán, không dùng chọn tham số.
   Lưu thêm RF sensitivity có/không trừ review và mức trùng item train/test. Snapshot không trừ
   review vẫn chứa nhãn test, nên chỉ là sensitivity, tuyệt đối không thay thế bảng chính.
5. **Giới hạn còn lại:** GroupKFold người không giấu item. Item được chọn để thu review có thể
   xuất hiện dương ở nhiều người; metadata thống kê có thể là dấu vân tay item. Phép trừ review
   riêng cặp cũng có thể tạo dấu vết observed-vs-sampled. Source control không loại mọi selection
   bias. Không gọi điểm RF cao là chất lượng production; đối chiếu leave-items-out, lấy nhãn R2b/online.

### Các quyết định giữ nguyên và chi tiết giao thức

- Join duy nhất qua `place_id`, `data_id`, `key`: 991/991 review ghép được. Bỏ stay (43 review,
  44 item); rating≥4 dương, ≤2 âm tường minh, 3 bỏ nhãn nhưng chặn khỏi âm lấy mẫu.
  Toàn lịch sử còn 871 dương/39 âm/38 trung tính/458 người; đây không phải số nhãn supervised chính.
- Giá thiếu 100%: bỏ mọi biến giá/known/gap, budget chỉ luật serving. Không học ngữ cảnh từ R1.
- `u_style`: Laplace alpha=1 trên 10 nhóm, chỉ lịch sử train trước cặp; log1p(n).
  Có declared mới blend `(n*hist+3*declared)/(n+3)`, không declared thì hist; cả hai rỗng thì đều.
  Style không phân biệt hoa/thường, bỏ trùng/không biết, mỗi style chia đều mass cho các nhóm map config.
- Snapshot: m=20, C=mean rating có nhãn trong train của vòng. Cặp quan sát trừ 1 review và rating
  của nó cả train/val/test; âm lấy mẫu không trừ. v=0 dùng prior; tổng sau trừ clamp [v,5v] vì rounding.
  Không thể khôi phục toàn bộ future reviews; dữ liệu vẫn không phải snapshot lịch sử thật.
- Mỗi dương supervised có 4 âm đều cùng thành phố, không thay thế, chặn mọi item user từng
  tương tác (kể cả neutral/held-out). Item nguồn ngoài pool vẫn dùng cho hồ sơ/graph nếu thuộc train.
- Tier A: GroupKFold 5 theo người trên cả 458 người. Inner validation GroupShuffleSplit 20%,
  seed 42+fold, chọn C rồi refit outer train. User test có hồ sơ rỗng; n bảng là số còn query có nhãn.
- Tier B: ≥3 dương không lưu trú → 77 người đủ điều kiện chia thời gian; áp chót val, cuối test.
  Phá hòa ngày tương đối bằng permutation seed 42, không coi đó là thời gian thật trong ngày.
  Hồ sơ test chỉ dùng train (không thêm val), graph train trừ toàn bộ người đang xét. Khi lọc
  candidate phase A, chỉ còn 25 test ranking queries; không chuyển test sang một positive phase A khác.
- Test ranking: 1 dương +99 âm đều (chính), +99 âm theo (review_count+1) (hard), cùng thành phố,
  không thay thế; score ties ngẫu nhiên seed chung giữa model. Phân loại dùng 4 âm/dương + âm tường minh.
  Ranking macro theo người, classification micro cặp; CI cluster bootstrap người 1.000 resamples, percentile95%.
  Slice tiếng Việt >50% review không lưu trú có is_vi, không phải quốc tịch; chưa có R2b.
- Leave-items-out giấu 20% non-stay item (160) khỏi train, gồm cả negatives/graph. Với giao thức chính,
  label/negative chỉ nằm trong phase A chưa bị giấu. Inner validation có 4 query chỉ còn 98 âm hợp lệ,
  dùng hết 98, không lấy trùng và không đưa item test vào validation; 74 query còn lại đủ99.
  Số candidate ghi trong `selection`; mọi query test chính vẫn đủ99. Metadata item mới được cung cấp.
- LR C={.01,.1,1,10}, balanced, max_iter2000; từng ablation chọn riêng NDCG@10 validation,
  ties chọn C nhỏ, threshold maxF1 validation. RF300 cây/leaf2, HGB100 vòng/15 lá/l2=1 cố định.
  Không đổi hyperparameter sau xem test. Popularity=Bayes rating×log reviews; ItemKNN=x_cooc thuần.
  Ablation bỏ hồ sơ bỏ `u_*`, style_match/same_city, giữ cooc. Release lấy C/threshold từ Tier B
  validation phase A rồi fit mọi nhãn phase A trong toàn R1; toàn R1 làm graph/lịch sử. Không dùng S1.
- StandardScaler chỉ cho numeric, one-hot mean0/scale1. Giữ29 feature. Graph top20 dùng nhất quán;
  alias `gm-<place_id>` và key gốc, feature bỏ prefix cho cả candidate và history.
- Export luật `{closed:.5,rain_outdoor:.8,far_km:25,far:.85}`, outdoor beach/nature/attraction là heuristic,
  không có context labels để bịa ablation ngữ cảnh. Probability balanced/sampled chưa phải CTR hiệu chỉnh.
- S1:400 persona,15–40 phiên, utility/noise thay đổi theo người, một phần exposure theo popularity;
  chỉ phụ lục sanity, bỏ budget/context không có dữ liệu, không vào R1/release/scaler/graph.
- Phạm vi chỉ ml/** và JSON models: không sửa board/handoff hoặc TypeScript. Python parity45 ca
  kiểm đến1e-12 với sklearn; TypeScript/Jest/serving overlap vẫn cần integration backend.

## Kết quả sau sửa leakage — CHÍNH (99 âm đều)

| Model | Tier A NDCG@10 [CI95%] | Tier B NDCG@10 [CI95%] |
|---|---|---|
| LR | 0.310 [0.283; 0.338] | 0.352 [0.232; 0.483] |
| Popularity | 0.251 [0.223; 0.281] | 0.173 [0.077; 0.278] |
| ItemKNN | 0.048 [0.034; 0.063] | 0.099 [0.025; 0.199] |
| RF | 0.901 [0.884; 0.918] | 0.470 [0.338; 0.604] |
| HGB | 0.698 [0.673; 0.724] | 0.561 [0.422; 0.693] |

Tier_A: 424 người / 519 query; phân loại 444 người / 2615 cặp.

Tier_B: 25 người / 25 query; phân loại 26 người / 126 cặp.

Tier_A: LR vượt Popularity về NDCG@10 (chênh lệch 0.059 [0.028; 0.089]). Khoảng tin cậy chênh lệch không chứa 0 trong giao thức lấy mẫu này.

Tier_B: LR vượt Popularity về NDCG@10 (chênh lệch 0.179 [0.075; 0.295]). Khoảng tin cậy chênh lệch không chứa 0 trong giao thức lấy mẫu này.

Ablation Tier B: full=0.352; chỉ phổ biến=0.304; bỏ x_cooc=0.342; bỏ hồ sơ=0.321. Không suy diễn lợi ích cá nhân hoá chỉ từ một ablation trên tập nhỏ. Chênh lệch bỏ x_cooc chỉ là kết quả ablation, không phải bằng chứng nhân quả.

Tier_A: điểm ước lượng cao nhất thuộc RF; x_cooc>0 ở 0/51900 cặp ứng viên (0.00%), 0.00% query dương. Tier A không có lịch sử của người test; Tier B vẫn bị giới hạn bởi graph thưa sau khi bỏ chính người đó.

Tier_B: điểm ước lượng cao nhất thuộc HGB; x_cooc>0 ở 23/2500 cặp ứng viên (0.92%), 4.00% query dương. Tier A không có lịch sử của người test; Tier B vẫn bị giới hạn bởi graph thưa sau khi bỏ chính người đó.

Dương train x_cooc>0: 49.60% → 2.53%. RF permutation importance cũ cao nhất ở i_log_reviews (ΔAUC khoảng0.248); đây chưa chứng minh nguồn là nguyên nhân duy nhất.

Kết quả đầy đủ gồm hard negatives, tiếng Việt, leave-items-out, ablation/CI, bảng phụ và chẩn đoán: `reports/metrics.md`.

## Đạo đức dữ liệu & quyền riêng tư (SPEC §9)
- `user_key = sha256(SALT + contributor_id)`. Chỉ lưu `user_key`, `place_id`, rating, ngày, cờ tiếng Việt (`is_vi`), độ dài đánh giá, cờ Local Guide. **Không** lưu tên, link hồ sơ, ảnh đại diện hay văn bản đánh giá trong dữ liệu đã xử lý.
- Cache thô (`data/raw/`) có thể chứa tên/link hồ sơ do Google trả về: chỉ ở máy nhóm, đã gitignore (`ml/data/`, `ml/.env`), **xoá sau khi bảo vệ đồ án**. Mã băm vẫn là dữ liệu cá nhân, không công bố.
- Chỉ công bố số liệu tổng hợp; không phát hành dữ liệu thô của Google.
- R1 đo *trải nghiệm tích cực* (rating ≥ 4), là proxy cho "quan tâm", không phải tỉ lệ click.
- Không bịa địa điểm/giá/rating: thiếu thì để trống và dùng cờ `*_known`. Mô tả địa điểm nhập vào catalog lấy đúng từ nguồn hoặc để trống.
- Khoá API và SALT không được in ra, ghi log hay commit.
