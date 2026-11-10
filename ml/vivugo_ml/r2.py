"""App interaction import and privacy-preserving aggregate evaluation helpers."""
import csv
import json
from collections import Counter
from .config import PROCESSED_DIR, map_group, city_of

POS = {'survey_like', 'favorite', 'add_to_trip', 'book', 'reserve', 'review_positive'}
NEG = {'survey_dislike', 'dismiss', 'remove_from_trip', 'review_negative'}

def event_label(event):
    return 1 if event in POS else 0 if event in NEG else None

def eligibility(rows):
    n = sum(v >= 3 for v in Counter(r['user_key'] for r in rows if r['label'] is not None).values())
    return {'status': 'eligible' if n >= 10 else f'chưa đủ dữ liệu (n={n})', 'n': n}

def load_r2(items, directory=PROCESSED_DIR):
    path = directory / 'app_interactions.csv'
    if not path.exists():
        return []
    prefs = {}
    pp = directory / 'app_preferences.csv'
    if pp.exists():
        with pp.open(encoding='utf-8-sig', newline='') as f:
            prefs = {r['user_key']: json.loads(r['travelStyles'] or '[]') for r in csv.DictReader(f)}
    aliases = {i['place_id']: k for k, i in items.items() if i.get('place_id')}
    rows = []
    with path.open(encoding='utf-8-sig', newline='') as f:
        for j, r in enumerate(csv.DictReader(f)):
            label = event_label(r['event'])
            if label is None:
                continue
            key = aliases.get(r['place_id']) or r.get('entity_id') or r['slug']
            if not key:
                continue
            if key not in items:
                types = json.loads(r['categories'] or '[]')
                group = 'stay' if r['entity_type'] == 'ACCOMMODATION' else map_group(types, r['name'], 'food' if r['entity_type'] == 'RESTAURANT' else None)
                lat = float(r['lat']) if r['lat'] else None
                lng = float(r['lng']) if r['lng'] else None
                city = city_of(lat, lng, r['city']) or r['city']
                items[key] = {'key': key, 'place_id': r['place_id'], 'data_id': '', 'name': r['name'], 'group': group, 'type': r['entity_type'], 'city': city, 'rating': float(r['rating']) if r['rating'] else None, 'reviews_count': int(r['rating_count'] or 0)}
            rows.append({'user_key': 'r2:' + r['user_key'], 'item_key': key, 'label': label,
                         'rating': None, 'is_vi': 0, 'row_id': 'r2:' + str(j),
                         'order': (r['created_at'], j), 'declared_styles': prefs.get(r['user_key'], []), 'source': 'R2'})
    return rows


def evaluate_r2(items, r1_rows, r2_rows, selected, weight):
    from collections import defaultdict
    from .train import refit, classification_examples, feature_matrix, predict, ranking_matrix, ranks_from_scores
    from .evaluate import aggregate_classification, aggregate_ranking
    status = eligibility(r2_rows)
    if status['n'] < 10:
        return status
    by_user = defaultdict(list)
    for row in r2_rows:
        by_user[row['user_key']].append(row)
    train, test = [], []
    for history in by_user.values():
        history.sort(key=lambda r: r['order'])
        if len(history) >= 3:
            train.extend(history[:-1]); test.append(history[-1])
        else:
            train.extend(history)
    all_rows = r1_rows + r2_rows
    allowed = {r['item_key'] for r in r2_rows} | {k for k, i in items.items() if i.get('place_id') and i.get('rating') is not None and i.get('reviews_count', 0) > 0 and i.get('group') != 'stay'}
    fit_rows = r1_rows + (train if weight > 0 else [])
    bundle = refit(items, fit_rows, all_rows, selected, include_baselines=False, allowed=allowed)
    examples, meta = classification_examples(items, fit_rows, test, all_rows, allowed=allowed)
    if not examples:
        return dict(status, status='kh?ng c? m?u ??nh gi?')
    x = feature_matrix(examples, bundle['graph'], bundle['prior_c'])
    scores = predict(bundle, x)
    classes = [dict(m, scores={n: float(v[j]) for n, v in scores.items()}, predictions={n: int(v[j] >= bundle['thresholds'][n]) for n, v in scores.items()}) for j, m in enumerate(meta)]
    models = {name: aggregate_classification(classes, name) for name in scores}
    xrank, queries = ranking_matrix(items, fit_rows, test, all_rows, bundle['graph'], bundle['prior_c'], allowed=allowed, allow_short=True)
    if queries:
        rscores = predict(bundle, xrank)
        positions = {name: ranks_from_scores(values, queries) for name, values in rscores.items()}
        records = [{'user_key': q['user_key'], 'ranks': {name: int(ranks[j]) for name, ranks in positions.items()}} for j, q in enumerate(queries)]
        for name in models:
            models[name]['ranking'] = aggregate_ranking(records, name)
    return {'status': 'ok', 'n': status['n'], 'test_users': len(test), 'test_pairs': len(classes),
            'ranking_queries': len(queries), 'candidate_counts': [q['candidate_count'] for q in queries],
            'protocol': 'leave-last-labelled-out; up to 99 unobserved same-city negatives; 1000 user-cluster bootstrap resamples',
            'models': models}
