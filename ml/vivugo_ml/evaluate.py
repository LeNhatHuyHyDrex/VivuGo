"""User-cluster bootstrap (1,000 resamples), fixed sampled-ranking protocols."""
from collections import defaultdict
import numpy as np
from sklearn.metrics import roc_curve, precision_recall_curve, roc_auc_score
from .train import classification_examples, feature_matrix, ranking_matrix, predict, ranks_from_scores
from .features import FEATURE_ORDER

RANK_METRICS = ['HitRate@5', 'HitRate@10', 'Precision@5', 'Recall@10', 'NDCG@5', 'NDCG@10', 'MRR']
CLASS_METRICS = ['Accuracy', 'Precision', 'Recall', 'F1', 'ROC_AUC']


def score_partition(items, train_rows, test_rows, all_rows, bundle, fold, seed=42, allowed=None):
    ex, meta = classification_examples(items, train_rows, test_rows, all_rows, seed, allowed=allowed)
    cx = feature_matrix(ex, bundle['graph'], bundle['prior_c'])
    scores = predict(bundle, cx, seed + fold)
    classes = [dict(m, scores={n: float(s[j]) for n, s in scores.items()},
                    predictions={n: int(s[j] >= bundle['thresholds'][n]) for n, s in scores.items()},
                    cooc_nonzero=bool(cx[j, FEATURE_ORDER.index('x_cooc')] > 0))
               for j, m in enumerate(meta)]
    ranks = []
    for weighted in [False, True]:
        x, queries = ranking_matrix(items, train_rows, test_rows, all_rows, bundle['graph'],
                                    bundle['prior_c'], seed, weighted, allowed=allowed)
        if not queries:
            continue
        scores = predict(bundle, x, seed + fold)
        positions = {n: ranks_from_scores(s, queries, seed) for n, s in scores.items()}
        for j, q in enumerate(queries):
            ranks.append({'user_key': q['user_key'], 'item_key': q['item_key'], 'row_id': q['row_id'],
                          'variant': 'popularity_weighted' if weighted else 'uniform',
                          'ranks': {n: int(r[j]) for n, r in positions.items()},
                          'probability': float(scores['LR'][j * 100]), 'fold': fold,
                          'positive_cooc_nonzero': bool(x[j * 100, FEATURE_ORDER.index('x_cooc')] > 0),
                          'candidate_cooc_nonzero': int(np.count_nonzero(x[j*100:(j+1)*100, FEATURE_ORDER.index('x_cooc')]))})
    return classes, ranks


def interval(value, bootstrap):
    valid = np.asarray(bootstrap)
    valid = valid[np.isfinite(valid)]
    return {'value': float(value) if np.isfinite(value) else None,
            'ci95': np.quantile(valid, [.025, .975]).tolist() if len(valid) else [None, None],
            'valid_resamples': int(len(valid))}


def bootstrap_counts(n, seed=42):
    return np.random.default_rng(seed).multinomial(n, np.full(n, 1 / n), size=1000)


def ranking_values(ranks):
    r = np.asarray(ranks, dtype=float)
    return np.column_stack([r <= 5, r <= 10, (r <= 5) / 5, r <= 10,
                            (r <= 5) / np.log2(r + 1), (r <= 10) / np.log2(r + 1), 1 / r])


def aggregate_ranking(records, name, seed=42):
    by_user = defaultdict(list)
    for r in records:
        by_user[r['user_key']].append(r['ranks'][name])
    users = sorted(by_user)
    values = np.array([ranking_values(by_user[u]).mean(axis=0) for u in users])
    boots = bootstrap_counts(len(users), seed) @ values / len(users)
    result = {key: interval(v, boots[:, j]) for j, (key, v) in enumerate(zip(RANK_METRICS, values.mean(axis=0)))}
    # NDCG curves use the same macro-user estimand at every K.
    result['ndcg_curve'] = {str(k): float(np.mean([np.mean([1 / np.log2(r + 1) if r <= k else 0
                            for r in by_user[u]]) for u in users])) for k in [1, 3, 5, 10, 15, 20]}
    return result


def class_values(tp, fp, tn, fn):
    p = tp / np.maximum(tp + fp, 1)
    r = tp / np.maximum(tp + fn, 1)
    return np.column_stack([(tp + tn) / np.maximum(tp + fp + tn + fn, 1), p, r,
                            2 * tp / np.maximum(2 * tp + fp + fn, 1)])


def aggregate_classification(records, name, seed=42):
    users = sorted({r['user_key'] for r in records})
    ui = {u: j for j, u in enumerate(users)}
    ix = np.array([ui[r['user_key']] for r in records])
    y = np.array([r['label'] for r in records])
    pred = np.array([r['predictions'][name] for r in records])
    scores = np.array([r['scores'][name] for r in records])
    masks = [(y == 1) & (pred == 1), (y == 0) & (pred == 1),
             (y == 0) & (pred == 0), (y == 1) & (pred == 0)]
    counts = np.column_stack([np.bincount(ix, weights=m, minlength=len(users)) for m in masks])
    boot = bootstrap_counts(len(users), seed)
    vals = class_values(*counts.sum(axis=0).reshape(4, 1))[0]
    samples = class_values(*(boot @ counts).T)
    result = {key: interval(vals[j], samples[:, j]) for j, key in enumerate(CLASS_METRICS[:4])}
    # Weighted AUC with tied-score bins; one user weight per bootstrap draw.
    order = np.argsort(scores, kind='stable')
    starts = np.r_[0, np.flatnonzero(np.diff(scores[order])) + 1]
    auc_samples = []
    for chunk in np.array_split(boot, 20):
        w = chunk[:, ix[order]]
        p = np.add.reduceat(w * y[order], starts, axis=1)
        n = np.add.reduceat(w * (1 - y[order]), starts, axis=1)
        denominator = p.sum(axis=1) * n.sum(axis=1)
        numerator = (p * (np.cumsum(n, axis=1) - n / 2)).sum(axis=1)
        auc_samples.extend(np.divide(numerator, denominator, out=np.full_like(numerator, np.nan), where=denominator > 0))
    auc = roc_auc_score(y, scores) if len(set(y)) == 2 else np.nan
    result['ROC_AUC'] = interval(auc, auc_samples)
    if len(set(y)) == 2:
        fpr, tpr, _ = roc_curve(y, scores)
        p, r, _ = precision_recall_curve(y, scores)
        # Curves are aggregated, safe for publication (no raw records/scores).
        result['curves'] = {'roc_fpr': fpr.tolist(), 'roc_tpr': tpr.tolist(),
                            'pr_precision': p.tolist(), 'pr_recall': r.tolist()}
    return result


def summarise(classes, ranking, vi_users, seed=42):
    result = {}
    for slice_name, allowed in [('all', None), ('vietnamese', vi_users)]:
        c = [r for r in classes if allowed is None or r['user_key'] in allowed]
        rr = [r for r in ranking if allowed is None or r['user_key'] in allowed]
        if not c or not rr:
            result[slice_name] = {'status': 'insufficient_data'}
            continue
        uniform = [r for r in rr if r['variant'] == 'uniform']
        out = {'n': {'classification_users': len({r['user_key'] for r in c}),
                     'classification_pairs': len(c), 'classification_positives': sum(r['label'] for r in c),
                     'ranking_users': len({r['user_key'] for r in uniform}), 'ranking_queries': len(uniform),
                     'negatives_per_ranking_query': 99, 'bootstrap_resamples': 1000}, 'models': {}}
        out['cooc_coverage'] = {
            'classification_pairs_nonzero': sum(r.get('cooc_nonzero', False) for r in c),
            'classification_fraction_nonzero': sum(r.get('cooc_nonzero', False) for r in c) / len(c),
            'uniform_ranking_pairs': 100 * len(uniform),
            'uniform_ranking_pairs_nonzero': sum(r.get('candidate_cooc_nonzero', 0) for r in uniform),
            'uniform_ranking_fraction_nonzero': sum(r.get('candidate_cooc_nonzero', 0) for r in uniform) / (100 * len(uniform)),
            'positive_query_fraction_nonzero': sum(r.get('positive_cooc_nonzero', False) for r in uniform) / len(uniform),
        }
        for name in c[0]['scores']:
            out['models'][name] = {'classification': aggregate_classification(c, name, seed)}
            for variant in ['uniform', 'popularity_weighted']:
                out['models'][name][variant] = aggregate_ranking([r for r in rr if r['variant'] == variant], name, seed)
        by_user = defaultdict(list)
        for r in uniform:
            a, b = r['ranks']['LR'], r['ranks']['Popularity']
            by_user[r['user_key']].append((1 / np.log2(a + 1) if a <= 10 else 0) -
                                          (1 / np.log2(b + 1) if b <= 10 else 0))
        delta = np.array([np.mean(by_user[u]) for u in sorted(by_user)])
        out['paired_LR_minus_Popularity_NDCG10'] = interval(delta.mean(), bootstrap_counts(len(delta), seed) @ delta / len(delta))
        result[slice_name] = out
    return result
