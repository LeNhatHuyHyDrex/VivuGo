"""Validation-only LR selection and fixed, untuned comparison models."""
import numpy as np
from sklearn.preprocessing import StandardScaler
from sklearn.linear_model import LogisticRegression
from sklearn.ensemble import RandomForestClassifier, HistGradientBoostingClassifier
from sklearn.metrics import precision_recall_curve
from .features import FEATURE_ORDER, NUMERIC_INDICES, compute_features
from .dataset import build_neighbors, LeaveUserOutNeighbors, histories, sample_negatives, training_examples, stable_seed

ABLATIONS = {
    'LR': list(range(len(FEATURE_ORDER))),
    'LR_popularity_only': [FEATURE_ORDER.index(f) for f in ['i_rating_bayes', 'i_log_reviews']],
    'LR_without_cooc': [j for j, f in enumerate(FEATURE_ORDER) if f != 'x_cooc'],
    'LR_without_profile': [j for j, f in enumerate(FEATURE_ORDER) if not f.startswith('u_') and
                           f not in ['x_style_match', 'x_same_city_as_hist']],
}
MODEL_NAMES = ['Random', 'Popularity', 'ItemKNN', 'RF', 'HGB'] + list(ABLATIONS)


def prior(rows):
    ratings = [r['rating'] for r in rows if r['label'] is not None and r['rating'] is not None]
    return float(np.mean(ratings)) if ratings else 4.0


def feature_matrix(examples, graph, c):
    return np.array([compute_features(e['history'], e.get('declared_styles', []), e['item'],
                                     graph.for_pair(e['user_key'], e['item']['key']) if hasattr(graph, 'for_pair') else graph, c,
                                     heldout_rating=e['rating']) for e in examples], dtype=float)


def make_scaler(x):
    scaler = StandardScaler().fit(x)
    binary = sorted(set(range(x.shape[1])) - set(NUMERIC_INDICES))
    scaler.mean_[binary] = 0
    scaler.scale_[binary] = 1
    return scaler


def classification_examples(items, train_rows, test_rows, all_rows, seed=42, allowed=None):
    h = histories(items, train_rows)
    examples, meta = [], []
    for r in test_rows:
        if r['label'] is None or (allowed is not None and r['item_key'] not in allowed):
            continue
        hist = [v for v in h[r['user_key']] if v['order'] < r['order']]
        candidates = [(r['item_key'], r['label'], r['rating'])]
        if r['label'] == 1:
            candidates += [(k, 0, None) for k in sample_negatives(items, all_rows, r, 4, seed, allowed=allowed, allow_short=r.get('source') == 'R2')]
        for k, label, rating in candidates:
            examples.append({'history': hist, 'item': items[k], 'label': label, 'rating': rating, 'user_key': r['user_key'], 'declared_styles': r.get('declared_styles', [])})
            meta.append({'user_key': r['user_key'], 'label': label, 'row_id': r['row_id']})
    return examples, meta


def ranking_matrix(items, train_rows, test_rows, all_rows, graph, c, seed=42, weighted=False, allowed=None, allow_short=False):
    h = histories(items, train_rows)
    matrix, queries = [], []
    for r in test_rows:
        if r['label'] != 1 or (allowed is not None and r['item_key'] not in allowed):
            continue
        hist = [v for v in h[r['user_key']] if v['order'] < r['order']]
        keys = [r['item_key']] + sample_negatives(items, all_rows, r, 99, seed, weighted, allowed, allow_short)
        matrix.extend(compute_features(hist, r.get('declared_styles', []), items[k],
                      graph.for_pair(r['user_key'], k) if hasattr(graph, 'for_pair') else graph, c,
                      heldout_rating=r['rating'] if j == 0 else None) for j, k in enumerate(keys))
        queries.append(dict(r, candidate_count=len(keys)))
    return np.array(matrix, dtype=float), queries


def ranks_from_scores(scores, queries, seed=42):
    scores = np.asarray(scores)
    ranks = []
    offset = 0
    for r in queries:
        size = r.get('candidate_count', 100)
        s = scores[offset:offset + size]
        offset += size
        # Same random tie order across methods; positive is never privileged.
        tie = np.random.default_rng(stable_seed(seed, r['row_id'], 'ties')).random(size)
        order = np.lexsort((tie, -s))
        ranks.append(int(np.flatnonzero(order == 0)[0]) + 1)
    return np.array(ranks)


def best_threshold(y, scores):
    p, r, t = precision_recall_curve(y, scores)
    f = 2 * p[:-1] * r[:-1] / np.maximum(p[:-1] + r[:-1], 1e-15)
    return float(t[int(np.argmax(f))]) if len(t) else 0.5


def select_and_fit(items, fit_rows, val_rows, all_rows, seed=42, allowed=None):
    graph, c = LeaveUserOutNeighbors(items, fit_rows), prior(fit_rows)
    ex = training_examples(items, fit_rows, all_rows, seed, allowed)
    x = feature_matrix(ex, graph, c)
    y = np.array([e['label'] for e in ex])
    scaler = make_scaler(x)
    z = scaler.transform(x)
    vx, queries = ranking_matrix(items, fit_rows, val_rows, all_rows, graph, c, seed, allowed=allowed, allow_short=True)
    vex, vm = classification_examples(items, fit_rows, val_rows, all_rows, seed, allowed=allowed)
    cx = feature_matrix(vex, graph, c)
    if not len(queries):
        raise ValueError('Validation must contain positive ranking queries')
    vz, cz = scaler.transform(vx), scaler.transform(cx)
    models, selected, validation = {}, {}, {}
    for name, columns in ABLATIONS.items():
        best = None
        grid = {}
        # Fixed grid order breaks a validation tie towards stronger regularisation.
        for strength in [0.01, 0.1, 1, 10]:
            model = LogisticRegression(C=strength, class_weight='balanced', max_iter=2000, random_state=seed)
            model.fit(z[:, columns], y)
            ranks = ranks_from_scores(model.predict_proba(vz[:, columns])[:, 1], queries, seed)
            # Macro by user, also when one user has several validation positives.
            by_user = {}
            for rank, q in zip(ranks, queries):
                by_user.setdefault(q['user_key'], []).append(1 / np.log2(rank + 1) if rank <= 10 else 0)
            score = float(np.mean([np.mean(v) for v in by_user.values()]))
            grid[str(strength)] = score
            if best is None or score > best[0] + 1e-12:
                best = score, model, strength
        models[name] = best[1]
        selected[name] = best[2]
        validation[name] = grid
    models['RF'] = RandomForestClassifier(n_estimators=300, class_weight='balanced',
        min_samples_leaf=2, max_features='sqrt', random_state=seed, n_jobs=1).fit(z, y)
    models['HGB'] = HistGradientBoostingClassifier(max_iter=100, max_leaf_nodes=15,
        l2_regularization=1, random_state=seed).fit(z, y)
    bundle = {'models': models, 'scaler': scaler, 'graph': graph, 'prior_c': c,
              'selected_c': selected, 'validation_ndcg10': validation,
              'validation_candidate_counts': {str(k): sum(q['candidate_count'] == k for q in queries)
                                               for k in sorted({q['candidate_count'] for q in queries})}}
    val_scores = predict(bundle, cx, seed)
    labels = np.array([m['label'] for m in vm])
    bundle['thresholds'] = {name: best_threshold(labels, score) for name, score in val_scores.items()}
    return bundle


def refit(items, rows, all_rows, selected_bundle, seed=42, include_baselines=True, allowed=None):
    graph, c = LeaveUserOutNeighbors(items, rows), prior(rows)
    ex = training_examples(items, rows, all_rows, seed, allowed)
    x, y = feature_matrix(ex, graph, c), np.array([e['label'] for e in ex])
    scaler = make_scaler(x)
    z = scaler.transform(x)
    models = {}
    for name, cols in ABLATIONS.items():
        models[name] = LogisticRegression(C=selected_bundle['selected_c'][name], class_weight='balanced',
            max_iter=2000, random_state=seed).fit(z[:, cols], y, sample_weight=np.array([e.get('weight', 1) for e in ex]))
    if include_baselines:
        models['RF'] = RandomForestClassifier(n_estimators=300, class_weight='balanced',
            min_samples_leaf=2, max_features='sqrt', random_state=seed, n_jobs=1).fit(z, y)
        models['HGB'] = HistGradientBoostingClassifier(max_iter=100, max_leaf_nodes=15,
            l2_regularization=1, random_state=seed).fit(z, y)
    return dict(selected_bundle, models=models, scaler=scaler, graph=graph, prior_c=c,
                train_pairs=len(y), train_positive_pairs=int(y.sum()),
                export_graph=build_neighbors(items, rows) if not include_baselines else None)


def predict(bundle, x, seed=42):
    z = bundle['scaler'].transform(x)
    out = {
        'Random': np.random.default_rng(seed).random(len(x)),
        'Popularity': x[:, FEATURE_ORDER.index('i_rating_bayes')] * x[:, FEATURE_ORDER.index('i_log_reviews')],
        'ItemKNN': x[:, FEATURE_ORDER.index('x_cooc')],
    }
    for name, model in bundle['models'].items():
        columns = ABLATIONS.get(name, list(range(x.shape[1])))
        out[name] = model.predict_proba(z[:, columns])[:, 1]
    return out
