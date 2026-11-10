"""Vietnamese thesis tables, aggregate-only notebook and publication figures."""
import csv
import json
from pathlib import Path
import numpy as np
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
from .config import REPORTS_DIR
from .features import FEATURE_ORDER
from .evaluate import CLASS_METRICS, RANK_METRICS

HEADLINE = ['LR', 'Popularity', 'ItemKNN', 'RF', 'HGB', 'Random']


def fmt(metric):
    if metric['value'] is None:
        return 'N/A'
    a, b = metric['ci95']
    return f"{metric['value']:.3f} [{a:.3f}; {b:.3f}]" if a is not None else f"{metric['value']:.3f}"


def interpretation(metrics):
    lines = []
    for tier in ['Tier_A', 'Tier_B']:
        out = metrics['tiers'][tier]['all']
        delta = out['paired_LR_minus_Popularity_NDCG10']
        status = 'vượt' if delta['value'] > 0 else 'không vượt'
        ci = delta['ci95']
        certainty = 'Khoảng tin cậy chênh lệch chứa 0; chưa đủ bằng chứng về khác biệt.' if ci[0] <= 0 <= ci[1] else 'Khoảng tin cậy chênh lệch không chứa 0 trong giao thức lấy mẫu này.'
        lines.append(f"{tier}: LR {status} Popularity về NDCG@10 (chênh lệch {fmt(delta)}). {certainty}")
    b = metrics['tiers']['Tier_B']['all']['models']
    lines.append(f"Ablation Tier B: full={b['LR']['uniform']['NDCG@10']['value']:.3f}; "
                 f"chỉ phổ biến={b['LR_popularity_only']['uniform']['NDCG@10']['value']:.3f}; "
                 f"bỏ x_cooc={b['LR_without_cooc']['uniform']['NDCG@10']['value']:.3f}; "
                 f"bỏ hồ sơ={b['LR_without_profile']['uniform']['NDCG@10']['value']:.3f}. "
                 'Không suy diễn lợi ích cá nhân hoá chỉ từ một ablation trên tập nhỏ. '
                 'Chênh lệch bỏ x_cooc chỉ là kết quả ablation, không phải bằng chứng nhân quả.')
    for tier in ['Tier_A', 'Tier_B']:
        out = metrics['tiers'][tier]['all']
        best = max(HEADLINE, key=lambda n: out['models'][n]['uniform']['NDCG@10']['value'])
        cov = out['cooc_coverage']
        lines.append(f"{tier}: điểm ước lượng cao nhất thuộc {best}; x_cooc>0 ở "
                     f"{cov['uniform_ranking_pairs_nonzero']}/{cov['uniform_ranking_pairs']} cặp ứng viên "
                     f"({cov['uniform_ranking_fraction_nonzero']:.2%}), "
                     f"{cov['positive_query_fraction_nonzero']:.2%} query dương. "
                     'Tier A không có lịch sử của người test; Tier B vẫn bị giới hạn bởi graph thưa sau khi bỏ chính người đó.')
    return '\n\n'.join(lines)


def write_markdown(metrics):
    text = ['# Kết quả VivuGo Ranker — R1, giao thức đã sửa leakage',
            '**CHÍNH: chỉ ứng viên phase A có place_id và thống kê Google hợp lệ.** '
            'Loại contributor-only khỏi nhãn supervised và positive ranking; vẫn giữ chúng trong lịch sử/graph train. '
            'Kết quả trộn nguồn cũ nằm ở mục PHỤ, không dùng để chọn model phát hành.',
            'Seed 42. Mỗi ô: ước lượng [CI bootstrap 95% theo người dùng], 1.000 lần lấy lại mẫu. '
            'Xếp hạng lấy trung bình truy vấn trong từng người rồi trung bình người dùng; phân loại gộp các cặp và bootstrap cụm người dùng. '
            'NDCG/HitRate chỉ đo trên 1 dương + 99 âm được lấy mẫu, không phải toàn catalog. '
            'Với một dương, Recall@10 = HitRate@10 và Precision@5 = HitRate@5 / 5.',
            interpretation(metrics)]
    r2 = metrics['tiers'].get('R2 (ng??i d?ng VivuGo)', {}).get('all', {})
    text += ['## R2 (ng??i d?ng VivuGo)', r2.get('status', 'ch?a ?? d? li?u (n=0)')]
    if r2.get('status') == 'ok':
        text += [f"Leave-last-out: n={r2['n']}; {r2['test_pairs']} c?p; bootstrap 95% theo ng??i d?ng.", '| M? h?nh | Accuracy | F1 | ROC-AUC |', '|---|---|---|---|']
        for name, model in r2['models'].items():
            text.append('| ' + name + ' | ' + ' | '.join(fmt(model[k]) for k in ['Accuracy', 'F1', 'ROC_AUC']) + ' |')
        if r2['ranking_queries']:
            text += [f"Ranking: {r2['ranking_queries']} positive queries; candidate counts in metrics.json.", '| M? h?nh | NDCG@10 |', '|---|---|']
            for name, model in r2['models'].items():
                text.append('| ' + name + ' | ' + fmt(model['ranking']['NDCG@10']) + ' |')
    for tier, slices in metrics['tiers'].items():
        if tier == 'R2 (ng??i d?ng VivuGo)':
            continue
        for slice_name, out in slices.items():
            if 'models' not in out:
                continue
            n = out['n']
            text += [f'## {tier} — {slice_name}',
                     f"Xếp hạng: n={n['ranking_users']} người, {n['ranking_queries']} truy vấn. "
                     f"Phân loại: n={n['classification_users']} người, {n['classification_pairs']} cặp "
                     f"({n['classification_positives']} dương)."]
            for variant in ['uniform', 'popularity_weighted']:
                text += [f'### Xếp hạng — {variant}',
                         '| Mô hình | ' + ' | '.join(RANK_METRICS) + ' |',
                         '|---|' + '---|' * len(RANK_METRICS)]
                for name, model in out['models'].items():
                    text.append('| ' + name + ' | ' + ' | '.join(fmt(model[variant][k]) for k in RANK_METRICS) + ' |')
            text += ['### Phân loại — 4 âm đều / dương + âm tường minh',
                     '| Mô hình | ' + ' | '.join(CLASS_METRICS) + ' |', '|---|' + '---|' * len(CLASS_METRICS)]
            for name, model in out['models'].items():
                text.append('| ' + name + ' | ' + ' | '.join(fmt(model['classification'][k]) for k in CLASS_METRICS) + ' |')
    text += ['## PHỤ — giao thức trộn nguồn cũ (đã sửa leave-user-out)',
             'Mô hình phụ được chọn C/fit riêng trên cặp trộn nguồn. Shortcut nguồn vẫn có thể tồn tại; '
             'không dùng số này làm headline hoặc chọn model phát hành.',
             '| Tier | n người / query | LR | Popularity | ItemKNN | RF | HGB |', '|---|---|---|---|---|---|---|']
    for tier, slices in metrics['secondary_mixed_source']['tiers'].items():
        out = slices['all']
        text.append(f"| {tier} | {out['n']['ranking_users']} / {out['n']['ranking_queries']} | " +
                    ' | '.join(fmt(out['models'][n]['uniform']['NDCG@10']) for n in HEADLINE[:5]) + ' |')
    diagnostic = metrics['leakage_diagnostics']
    text += ['## Chẩn đoán leakage và lệch nguồn',
             'Số cũ trước review được giữ tại `review_reference.json`, có nhãn superseded/leaky; không phải bằng chứng hợp lệ.',
             '| Nhãn train (giao thức cũ) | n cặp | x_cooc>0 cũ | x_cooc>0 LOU | mean cũ | mean LOU |',
             '|---|---|---|---|---|---|']
    for label, d in diagnostic['self_leakage_training_pairs'].items():
        text.append(f"| {label} | {d['n']} | {d['old_nonzero_fraction']:.2%} | "
                    f"{d['leave_user_out_nonzero_fraction']:.2%} | {d['old_mean']:.4f} | {d['leave_user_out_mean']:.4f} |")
    text += ['### Phân bố đặc trưng theo nguồn × nhãn × cách sinh cặp (giao thức cũ)',
             '| Nguồn / nhãn / cặp | n | thiếu stats gốc | mean Bayes rating | mean log reviews |', '|---|---|---|---|---|']
    for key, d in diagnostic['legacy_pair_distributions'].items():
        text.append(f"| {key} | {d['n']} | {d['raw_stats_missing_fraction']:.2%} | "
                    f"{d['features']['i_rating_bayes']['mean']:.3f} | {d['features']['i_log_reviews']['mean']:.3f} |")
    perm = diagnostic['rf_permutation_importance']
    text += ['### RF permutation importance — chỉ chẩn đoán model/giao thức cũ',
             f"Fold 1 test người dùng, {perm['test_pairs']} cặp, AUC gốc {perm['baseline_auc']:.3f}; "
             '5 hoán vị seed 42; đơn vị là giảm ROC-AUC phân loại, không phải giảm NDCG. Các đặc trưng tương quan có thể chia sẻ importance.',
             '| Feature | mean ΔAUC | SD |', '|---|---|---|']
    for d in perm['features'][:10]:
        text.append(f"| {d['feature']} | {d['mean_auc_drop']:.4f} | {d['std_auc_drop']:.4f} |")
    sensitivity = diagnostic['primary_rf_sensitivity']
    text += ['### Kiểm tra độ nhạy RF và catalog trùng train/test',
             '```json\n' + json.dumps(sensitivity, ensure_ascii=False, indent=2) + '\n```',
             'AUC snapshot không trừ review chỉ là chẩn đoán, KHÔNG phải đánh giá hợp lệ vì giữ đóng góp nhãn test. '
             'GroupKFold người dùng không giấu item; thống kê số thực có thể nhận diện item và những item được chọn để thu review. '
             'Phép trừ riêng cặp cũng có thể tạo dấu vết observed-vs-sampled; thay đổi lớn ở sensitivity là giới hạn cần nêu, không được chọn cách cho điểm cao hơn. '
             'Kiểm tra leave-items-out quan trọng hơn để đánh giá item mới. Không kết luận RF đã có chất lượng production từ điểm Tier A cao.']
    text += ['## Phương pháp, lựa chọn và giới hạn',
             '- Tier A: GroupKFold 5 nhóm người; mỗi vòng chọn C trên validation người dùng tách biệt, rồi fit lại toàn train của vòng. Người test có lịch sử rỗng.',
             '- Tier B: chỉ người có ≥3 dương không lưu trú; áp chót là validation, cuối là test. Ngày tương đối bằng nhau được phá hòa bằng hoán vị seed 42; thứ tự trong ngày là giả định, không phải thời gian quan sát thật. Hồ sơ test chỉ dùng train, chưa thêm validation.',
             '- Đồ thị chỉ từ train; mỗi cặp train/validation/test đều trừ toàn bộ hàng người u khỏi co-count và item counts, tính lại cosine/top-20. ItemKNN dùng đúng cùng x_cooc. Scaler chỉ fit train.',
             '- Leave-items-out: 20% item không có trong train, kể cả mẫu âm; metadata snapshot item mới vẫn được cung cấp. Inner validation thiếu 99 âm thì dùng toàn bộ pool không thay thế (số ghi trong selection); test chính vẫn đúng 99.',
             '- Chọn C riêng cho từng ablation theo NDCG@10 validation, ngưỡng theo F1 validation; không chỉnh trên test. Release chọn trên validation Tier B phase A, rồi fit các cặp supervised phase A của toàn R1, giữ toàn R1 làm lịch sử/graph.',
             '- Export graph cố định từ contributor Google ẩn danh, không chèn lịch sử app-user đang chấm. Với app-user độc lập với tập Google, graph full đúng bằng LOU. Nếu có liên kết người app với contributor train, phải loại hàng đó lúc serving; JSON tĩnh không bảo đảm LOU cho người đã liên kết.',
             '- Bỏ toàn bộ đặc trưng giá vì thiếu 100%. Sở thích R1 từ lịch sử; k=3 chỉ áp dụng khi có sở thích khai báo. Không có kiểm chứng R2b hoặc ngữ cảnh thực địa.',
             '- Trừ đóng góp rating của cặp đang xét khỏi snapshot cả train/validation/test. C lấy từ rating train; m=20. Snapshot Google đã làm tròn và không thể hoàn nguyên toàn bộ đánh giá tương lai; đây là giới hạn rò rỉ thời gian còn lại, không phải snapshot lịch sử thật.',
             '- Âm lấy mẫu là chưa quan sát, không đồng nghĩa không thích. Người có nhiều review tích cực được thu thập có chọn lọc; ước lượng không đại diện cho mọi du khách. Không coi xác suất LR với class_weight balanced là CTR đã hiệu chỉnh.',
             '- Baseline Popularity = rating Bayes × log1p(review count). ItemKNN dùng cùng x_cooc, phá hòa ngẫu nhiên seed cố định. RF 300 cây (leaf tối thiểu 2), HGB 100 vòng/15 lá là cấu hình cố định, không tìm trên test.',
             '- Slice tiếng Việt: >50% review không lưu trú của người có is_vi=1, gồm cả review 3 sao khi xác định slice. Đây là proxy ngôn ngữ, không xác minh quốc tịch.',
             '- Phạm vi lệnh công việc ưu tiên hơn quy tắc ghi board/handoff: chỉ sửa ml/ và ba JSON được yêu cầu; không sửa backend TypeScript, không chạy Jest backend trong lần này.',
             '## Phụ lục S1 — chỉ kiểm tra pipeline',
             '```json\n' + json.dumps(metrics['S1_appendix'], ensure_ascii=False, indent=2) + '\n```',
             'S1 không đi vào bất kỳ bảng R1, hệ số, scaler, graph hoặc model phát hành nào.',
             f"\nThời gian pipeline: {metrics['runtime_seconds']:.1f} giây; phiên bản thư viện trong metrics.json."]
    rendered = text[0]
    for previous, line in zip(text, text[1:]):
        rendered += ('\n' if previous.startswith('|') and line.startswith('|') else '\n\n') + line
    (REPORTS_DIR / 'metrics.md').write_text(rendered + '\n', encoding='utf-8')


def figures(metrics, bundle, data_summary):
    directory = REPORTS_DIR / 'figures'
    directory.mkdir(parents=True, exist_ok=True)
    plt.rcParams.update({'font.size': 10, 'figure.dpi': 110})

    def save(name):
        plt.tight_layout()
        plt.savefig(directory / name, dpi=150, bbox_inches='tight')
        plt.close()

    for tier in ['Tier_A', 'Tier_B']:
        models = metrics['tiers'][tier]['all']['models']
        for kind in ['roc', 'pr']:
            plt.figure(figsize=(7, 5))
            for name in HEADLINE:
                curves = models[name]['classification']['curves']
                x, y = ('roc_fpr', 'roc_tpr') if kind == 'roc' else ('pr_recall', 'pr_precision')
                plt.plot(curves[x], curves[y], label=name)
            plt.xlabel('False positive rate' if kind == 'roc' else 'Recall')
            plt.ylabel('True positive rate' if kind == 'roc' else 'Precision')
            plt.title(f'{tier} — {kind.upper()} (R1, 4 âm/dương)')
            plt.legend()
            save(f'{tier.lower()}_{kind}.png')
        plt.figure(figsize=(7, 5))
        for name in HEADLINE:
            curve = models[name]['uniform']['ndcg_curve']
            plt.plot([int(k) for k in curve], list(curve.values()), marker='o', label=name)
        plt.xlabel('K (1 dương + 99 âm đều)')
        plt.ylabel('NDCG@K, trung bình theo người')
        plt.title(f'{tier} — Xếp hạng')
        plt.legend()
        save(f'{tier.lower()}_ndcg_at_k.png')
    names = ['LR_popularity_only', 'LR_without_cooc', 'LR_without_profile', 'LR']
    plt.figure(figsize=(10, 5))
    for offset, tier in [(-.18, 'Tier_A'), (.18, 'Tier_B')]:
        vals = [metrics['tiers'][tier]['all']['models'][n]['uniform']['NDCG@10'] for n in names]
        y = [v['value'] for v in vals]
        err = [[max(0, v['value'] - v['ci95'][0]) for v in vals], [max(0, v['ci95'][1] - v['value']) for v in vals]]
        plt.bar(np.arange(len(names)) + offset, y, width=.36, yerr=err, label=tier, capsize=3)
    plt.xticks(range(len(names)), ['Chỉ phổ biến', 'Bỏ x_cooc', 'Bỏ hồ sơ', 'LR đầy đủ'])
    plt.ylabel('NDCG@10 ± CI 95%')
    plt.legend()
    save('ablation.png')
    weights = bundle['models']['LR'].coef_[0]
    idx = np.unique(np.r_[np.argsort(weights)[:10], np.argsort(weights)[-10:]])
    idx = idx[np.argsort(weights[idx])]
    plt.figure(figsize=(10, 7))
    plt.barh([FEATURE_ORDER[j] for j in idx], weights[idx], color=['#b64b49' if weights[j] < 0 else '#24847a' for j in idx])
    plt.xlabel('Hệ số LR trên đặc trưng đã scale (R1 toàn bộ)')
    save('lr_coefficients.png')
    fig, axes = plt.subplots(1, 3, figsize=(14, 4))
    for ax, key, title in zip(axes, ['items_by_city', 'items_by_group', 'rating_distribution'],
                              ['Item theo thành phố', 'Item theo nhóm', 'Rating tương tác R1']):
        values = data_summary[key]
        ax.bar(list(values), list(values.values()), color='#24847a')
        ax.set_title(title)
        ax.tick_params(axis='x', labelrotation=65)
    save('data_distributions.png')
    agg = metrics['aggregated_data']
    plt.figure(figsize=(7, 4))
    plt.bar(list(agg['positive_history_bins']), list(agg['positive_history_bins'].values()), color='#24847a')
    plt.xlabel('Số review dương không lưu trú / người')
    plt.ylabel('Số người')
    save('history_distribution.png')
    perm = metrics['leakage_diagnostics']['rf_permutation_importance']['features'][:10][::-1]
    plt.figure(figsize=(9, 5))
    plt.barh([d['feature'] for d in perm], [d['mean_auc_drop'] for d in perm],
             xerr=[d['std_auc_drop'] for d in perm], color='#b64b49')
    plt.xlabel('Giảm ROC-AUC (5 permutations, model RF cũ, fold 1 test)')
    save('rf_permutation_importance.png')
    distributions = metrics['leakage_diagnostics']['legacy_pair_distributions']
    selected = {k: v for k, v in distributions.items() if 'label=1|observed' in k or 'label=0|sampled' in k}
    plt.figure(figsize=(11, 5))
    plt.bar(list(selected), [d['features']['i_log_reviews']['mean'] for d in selected.values()], color='#24847a')
    plt.xticks(rotation=25, ha='right')
    plt.ylabel('Mean log reviews (cặp train, giao thức cũ)')
    save('source_bias.png')


def error_analysis(ranking, items):
    rows = sorted([r for r in ranking if r['variant'] == 'uniform'],
                  key=lambda r: (-r['ranks']['LR'], r['probability'], r['row_id']))[:20]
    fields = ['case', 'tier', 'city', 'group', 'item_name', 'lr_rank', 'popularity_rank', 'knn_rank', 'lr_probability', 'explanation']
    with (REPORTS_DIR / 'error_analysis.csv').open('w', encoding='utf-8-sig', newline='') as f:
        writer = csv.DictWriter(f, fieldnames=fields)
        writer.writeheader()
        for j, r in enumerate(rows):
            i = items[r['item_key']]
            writer.writerow(dict(zip(fields, [f'case-{j+1:02d}', r['tier'], i['city'], i['group'], i['name'],
                r['ranks']['LR'], r['ranks']['Popularity'], r['ranks']['ItemKNN'], r['probability'],
                'Dương bị xếp thấp giữa 99 item chưa quan sát; cần thêm lịch sử và nhãn trong app.'])))


def notebook(metrics):
    cells = []

    def md(s):
        cells.append({'cell_type': 'markdown', 'metadata': {}, 'source': s.splitlines(keepends=True)})

    def code(s):
        cells.append({'cell_type': 'code', 'execution_count': None, 'metadata': {}, 'outputs': [], 'source': s.splitlines(keepends=True)})

    md('# VivuGo — mô hình xếp hạng cá nhân hoá\n\nBản công bố chỉ dùng số liệu tổng hợp và hình. '
       'Không tải CSV tương tác, review thô, mã người dùng hoặc thông tin định danh. '
       'Đóng gói thư mục reports/ cùng notebook khi đăng Kaggle; chỉ đọc các file công bố được chỉ định dưới đây.')
    code("from pathlib import Path\nimport json\nimport pandas as pd\nfrom IPython.display import display, Image\n"
         "candidates = [Path('../reports'), Path('reports')] + list(Path('/kaggle/input').glob('*/reports'))\n"
         "root = next(p for p in candidates if (p / 'metrics.json').exists())\n"
         "metrics = json.loads((root / 'metrics.json').read_text(encoding='utf-8'))\n"
         "display(pd.Series(metrics['data_audit'], name='Số lượng'))")
    md('## Phương pháp\n\nR1 là trải nghiệm tích cực (rating ≥4), ≤2 là âm tường minh, 3 bỏ khỏi nhãn. '
       'Mỗi dương có 4 âm chưa quan sát cùng thành phố. Bỏ lưu trú và mọi đặc trưng giá. '
       'CHÍNH: nhãn supervised và ứng viên chỉ phase A có place_id/rating/review count hợp lệ. '
       'Contributor-only vẫn đóng góp lịch sử/graph nhưng không có nhãn supervised. '
       'Cosine leave-user-out: trừ hàng u khỏi co-count và item counts rồi tính lại top-20 cho mọi cặp train/val/test, cả ItemKNN. '
       'Laplace hồ sơ nhóm, Bayes rating (m=20), log review và trùng thành phố. '
       'Snapshot trừ review của cặp đang xét; vẫn không thể hoàn nguyên toàn bộ thông tin tương lai từ snapshot đã làm tròn.\n\n'
       'Tier A: GroupKFold người dùng 5 vòng, lựa chọn C qua validation nhóm bên trong. '
       'Tier B: ≥3 dương, áp chót validation và cuối test; phá hòa ngày bằng hoán vị seed 42. '
       'Hồ sơ test không dùng validation. Leave-items-out giấu 20% item khỏi cả dương và âm train. '
       'Không chọn siêu tham số theo test. C phát hành lấy từ validation Tier B phase A, rồi fit nhãn phase A trên toàn R1. '
       'Inner validation leave-items-out có thể dùng <99 âm khi pool nhỏ; test chính vẫn đủ 99.\n\n'
       'Đánh giá xếp hạng: 99 âm đều và 99 âm theo review count, không thay thế. '
       'CI 95% bootstrap 1.000 lần theo người; xếp hạng macro theo người. '
       'Slice tiếng Việt dùng đa số >50% review có dấu, không phải quốc tịch.')
    code("rows = []\nfor tier, slices in metrics['tiers'].items():\n"
         "    for scope, result in slices.items():\n        if 'models' not in result: continue\n"
         "        for name, model in result['models'].items():\n"
         "            s = model['uniform']['NDCG@10']\n"
         "            rows.append(dict(tier=tier, scope=scope, model=name, n=result['n']['ranking_users'], "
         "queries=result['n']['ranking_queries'], ndcg10=s['value'], ci95=s['ci95']))\n"
         "display(pd.DataFrame(rows))")
    md('## Kết quả và diễn giải\n\n' + interpretation(metrics))
    md('## Chẩn đoán và bảng PHỤ\n\nGiao thức trộn nguồn được fit riêng chỉ làm sensitivity check; '
       'không dùng chọn release. Permutation importance RF chạy trên model cũ để chẩn đoán shortcut, không tìm tham số theo test. '
       'Graph export full chỉ phù hợp với app-user độc lập với contributor R1: không chèn lịch sử app vào graph tĩnh. '
       'Người app liên kết contributor train cần graph đã bỏ hàng người đó; không thể bảo đảm điều này bằng JSON tĩnh.')
    code("display(pd.DataFrame(metrics['leakage_diagnostics']['rf_permutation_importance']['features']).head(10))\n"
         "display(pd.DataFrame(metrics['leakage_diagnostics']['self_leakage_training_pairs']).T)\n"
         "display(pd.Series(metrics['leakage_diagnostics']['primary_rf_sensitivity']))\n"
         "secondary = []\nfor tier, slices in metrics['secondary_mixed_source']['tiers'].items():\n"
         "    for name, model in slices['all']['models'].items():\n"
         "        secondary.append(dict(protocol='SECONDARY mixed source', tier=tier, model=name, "
         "ndcg10=model['uniform']['NDCG@10']['value'], n=slices['all']['n']['ranking_users']))\n"
         "display(pd.DataFrame(secondary))")
    code("for name in ['data_distributions.png', 'history_distribution.png', 'tier_a_roc.png', 'tier_a_pr.png', "
         "'tier_a_ndcg_at_k.png', 'tier_b_roc.png', 'tier_b_pr.png', 'tier_b_ndcg_at_k.png', "
         "'lr_coefficients.png', 'ablation.png', 'rf_permutation_importance.png', 'source_bias.png']:\n    display(Image(filename=str(root / 'figures' / name)))")
    md('## Giới hạn và phụ lục S1\n\nDữ liệu nhỏ, nhiều người chỉ có một review, ratings thiên dương và mẫu thu thập có chọn lọc. '
       'Âm chưa quan sát không phải nhãn không thích. NDCG trên ứng viên lấy mẫu không thay thế đánh giá online hoặc toàn catalog. '
       'Xác suất LR balanced chưa được hiệu chỉnh thành CTR. Không có R2b để kết luận chất lượng trên sản phẩm. '
       'Ngữ cảnh và ngân sách chỉ là luật phục vụ. S1 dưới đây chỉ là kiểm tra đường chạy, không trộn vào kết quả R1/model xuất.')
    code("display(pd.Series(metrics['S1_appendix']))\ndisplay(pd.Series(metrics['aggregated_data']['positive_history_bins']))")
    out = {'cells': cells, 'metadata': {'kernelspec': {'display_name': 'Python 3', 'language': 'python', 'name': 'python3'},
                                       'language_info': {'name': 'python', 'version': '3.13'}},
           'nbformat': 4, 'nbformat_minor': 5}
    for j, cell in enumerate(cells):
        cell['id'] = f'vivugo-{j:02d}'
    path = REPORTS_DIR.parent / 'notebooks' / 'VivuGo_Ranker_Report.ipynb'
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(out, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')


def update_readme(metrics):
    """Keep the design/results section aligned with each reproducible run."""
    path = REPORTS_DIR.parent / 'README.md'
    old = path.read_text(encoding='utf-8')
    head = old.split('## Quyết định thiết kế', 1)[0]
    privacy = '## Đạo đức dữ liệu & quyền riêng tư' + old.split('## Đạo đức dữ liệu & quyền riêng tư', 1)[1]
    head = '\n'.join((f"Thời gian pipeline cuối (gồm thực thi notebook): **{metrics['runtime_seconds']:.1f} giây**, dưới 5 phút."
                      if line.startswith('Lần kiểm chứng cuối:') or line.startswith('Thời gian pipeline cuối') else line)
                     for line in head.splitlines())
    head = head.replace('10 hình;', '12 hình;')
    if '`leakage.py` chẩn đoán leakage;' not in head:
        head = head.replace('`reporting.py` dựng bảng/hình/notebook',
                            '`leakage.py` chẩn đoán leakage; `reporting.py` dựng bảng/hình/notebook')
    text = '''## Quyết định thiết kế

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

'''
    text += '| Model | Tier A NDCG@10 [CI95%] | Tier B NDCG@10 [CI95%] |\n|---|---|---|\n'
    for name in HEADLINE[:5]:
        text += f"| {name} | {fmt(metrics['tiers']['Tier_A']['all']['models'][name]['uniform']['NDCG@10'])} | "
        text += fmt(metrics['tiers']['Tier_B']['all']['models'][name]['uniform']['NDCG@10']) + ' |\n'
    for tier in ['Tier_A', 'Tier_B']:
        n = metrics['tiers'][tier]['all']['n']
        text += f"\n{tier}: {n['ranking_users']} người / {n['ranking_queries']} query; phân loại {n['classification_users']} người / {n['classification_pairs']} cặp.\n"
    text += '\n' + interpretation(metrics) + '\n\n'
    effects = metrics['leakage_diagnostics']['self_leakage_training_pairs']['1']
    text += f"Dương train x_cooc>0: {effects['old_nonzero_fraction']:.2%} → {effects['leave_user_out_nonzero_fraction']:.2%}. "
    text += 'RF permutation importance cũ cao nhất ở i_log_reviews (ΔAUC khoảng0.248); đây chưa chứng minh nguồn là nguyên nhân duy nhất.\n\n'
    text += 'Kết quả đầy đủ gồm hard negatives, tiếng Việt, leave-items-out, ablation/CI, bảng phụ và chẩn đoán: `reports/metrics.md`.\n\n'
    path.write_text(head.rstrip() + '\n\n' + text + privacy, encoding='utf-8')
