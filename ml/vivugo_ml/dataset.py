"""Local CSV joins, seeded splits, train-only graph and negative sampling."""
import csv
import hashlib
from collections import Counter, defaultdict
import numpy as np
from sklearn.model_selection import GroupKFold, GroupShuffleSplit
from .config import PROCESSED_DIR, SEED


def stable_seed(*parts):
    return int.from_bytes(hashlib.sha256('|'.join(map(str, parts)).encode()).digest()[:4], 'little')


def load_data():
    with (PROCESSED_DIR / 'items.csv').open(encoding='utf-8-sig', newline='') as f:
        raw_items = list(csv.DictReader(f))
    items = {}
    aliases = {}
    for item in raw_items:
        item['rating'] = float(item['rating']) if item['rating'] else None
        item['reviews_count'] = int(float(item['reviews_count'] or 0))
        if item['key'] in items:
            raise ValueError('Duplicate item key')
        items[item['key']] = item
        for alias in (item['key'], item['place_id'], item['data_id']):
            if alias:
                if alias in aliases and aliases[alias] != item['key']:
                    raise ValueError('Ambiguous item alias')
                aliases[alias] = item['key']
    with (PROCESSED_DIR / 'interactions.csv').open(encoding='utf-8-sig', newline='') as f:
        raw = list(csv.DictReader(f))
    rng = np.random.default_rng(SEED)
    ties = rng.permutation(len(raw)).tolist()
    rows = []
    unmatched = lodging = 0
    for j, r in enumerate(raw):
        key = aliases.get(r['place_id'])
        if key is None:
            unmatched += 1
            continue
        if items[key]['group'] == 'stay':
            lodging += 1
            continue
        rating = float(r['rating'])
        rows.append(dict(r, item_key=key, rating=rating, is_vi=int(r['is_vi']), row_id=j,
                         label=1 if rating >= 4 else 0 if rating <= 2 else None,
                         order=(r['date'], ties[j])))
    pairs = [(r['user_key'], r['item_key']) for r in rows]
    if len(pairs) != len(set(pairs)):
        raise ValueError('Duplicate user/item reviews require an explicit deduplication decision')
    rows.sort(key=lambda r: (r['order'], r['row_id']))
    audit = {'raw_items': len(items), 'raw_interactions': len(raw), 'unmatched_interactions': unmatched,
             'lodging_interactions_excluded': lodging, 'retained_interactions': len(rows),
             'neutral_interactions_dropped_from_labels': sum(r['label'] is None for r in rows),
             'positive_reviews': sum(r['label'] == 1 for r in rows),
             'explicit_negative_reviews': sum(r['label'] == 0 for r in rows),
             'users_non_lodging': len({r['user_key'] for r in rows}),
             'eligible_temporal_users': sum(n >= 3 for n in Counter(r['user_key'] for r in rows if r['label'] == 1).values())}
    return items, rows, audit


def group_splits(rows):
    groups = [r['user_key'] for r in rows]
    for train, test in GroupKFold(5).split(rows, groups=groups):
        yield [rows[i] for i in train], [rows[i] for i in test]


def validation_split(rows, seed=SEED):
    a, b = next(GroupShuffleSplit(1, test_size=0.2, random_state=seed).split(rows, groups=[r['user_key'] for r in rows]))
    return [rows[i] for i in a], [rows[i] for i in b]


def temporal_split(rows):
    by_user = defaultdict(list)
    for r in rows:
        by_user[r['user_key']].append(r)
    train, val, test = [], [], []
    for history in by_user.values():
        history = sorted(history, key=lambda r: r['order'])
        pos = [r for r in history if r['label'] == 1]
        if len(pos) < 3:
            train.extend(history)
            continue
        v, t = pos[-2]['order'], pos[-1]['order']
        for r in history:
            (train if r['order'] < v else val if r['order'] < t else test).append(r)
    return train, val, test


def leave_items_split(items, rows, seed=SEED):
    keys = sorted(k for k, i in items.items() if i['group'] != 'stay')
    unseen = set(np.random.default_rng(seed).choice(keys, size=int(np.ceil(len(keys) * 0.2)), replace=False))
    return [r for r in rows if r['item_key'] not in unseen], [r for r in rows if r['item_key'] in unseen], unseen


def sample_negatives(items, all_rows, row, count, seed, weighted=False, allowed=None, allow_short=False):
    seen = {r['item_key'] for r in all_rows if r['user_key'] == row['user_key']}
    city = items[row['item_key']]['city']
    pool = sorted(k for k, i in items.items() if i['group'] != 'stay' and i['city'] == city
                  and k not in seen and (allowed is None or k in allowed))
    if len(pool) < count and not allow_short:
        raise ValueError(f'Insufficient unique same-city negatives: {len(pool)} < {count}')
    count = min(count, len(pool))
    if count == 0:
        if allow_short:
            return []
        raise ValueError('Empty negative candidate pool')
    weights = np.array([items[k]['reviews_count'] + 1 for k in pool], dtype=float) if weighted else None
    if weighted:
        weights /= weights.sum()
    rng = np.random.default_rng(stable_seed(seed, row['row_id'], 'weighted' if weighted else 'uniform', count))
    return rng.choice(pool, count, replace=False, p=weights).tolist()


def primary_item_keys(items):
    """Phase A with an actual Google snapshot; no source flag enters features."""
    return {k for k, i in items.items() if i.get('place_id') and i.get('rating') is not None
            and i.get('reviews_count', 0) > 0 and i.get('group') != 'stay'}


class LeaveUserOutNeighbors:
    """Exact row-deletion cosine, including item norms and top-20 recomputation.

    Only requested candidate rows are computed/cached. With binary row b_u,
    co-counts become B.T@B - b_u.T@b_u and item counts become counts - b_u.
    No user identifiers or per-user caches are ever exported.
    """
    def __init__(self, items, train_rows):
        self.keys = sorted(items)
        self.ki = {k: j for j, k in enumerate(self.keys)}
        positives = defaultdict(set)
        for r in train_rows:
            if r['label'] == 1:
                positives[r['user_key']].add(self.ki[r['item_key']])
        self.user_rows = {u: np.array(sorted(v), dtype=int) for u, v in positives.items()}
        matrix = np.zeros((len(positives), len(self.keys)), dtype=float)
        for j, columns in enumerate(self.user_rows.values()):
            matrix[j, columns] = 1
        self.co_counts = matrix.T @ matrix
        self.counts = matrix.sum(axis=0)
        self.cache = {}

    def for_pair(self, user_key, item_key):
        if item_key not in self.ki:
            return {item_key: []}
        user = user_key if user_key in self.user_rows else None
        cache_key = (user, item_key)
        if cache_key not in self.cache:
            j = self.ki[item_key]
            counts = self.counts.copy()
            row = self.co_counts[j].copy()
            columns = self.user_rows.get(user, np.array([], dtype=int))
            counts[columns] -= 1
            if j in columns:
                row[columns] -= 1
            denom = np.sqrt(counts[j] * counts)
            sim = np.divide(row, denom, out=np.zeros_like(row), where=denom > 0)
            sim[j] = 0
            candidates = np.flatnonzero(sim > 0)
            # Stable tie order is canonical item key order (self.keys is sorted).
            order = candidates[np.argsort(-sim[candidates], kind='stable')][:20]
            self.cache[cache_key] = [[self.keys[k], float(sim[k])] for k in order]
        return {item_key: self.cache[cache_key]}


def build_neighbors(items, train_rows):
    """Binary user×item positives; cosine, no self edge, directed top-20.

    Truncation is also used offline: exactly the same signal is available serving.
    """
    index = LeaveUserOutNeighbors(items, train_rows)
    return {k: index.for_pair(None, k)[k] for k in index.keys}


def histories(items, rows):
    out = defaultdict(list)
    for r in sorted(rows, key=lambda r: r['order']):
        if r['label'] == 1:
            i = items[r['item_key']]
            out[r['user_key']].append({'itemKey': i['key'], 'group': i['group'], 'city': i['city'], 'order': r['order']})
    return out


def training_examples(items, rows, all_rows, seed=SEED, allowed=None):
    """Only strict earlier train positives in profiles, including sampled negatives."""
    history = histories(items, rows)
    examples = []
    for r in rows:
        if r['label'] is None or (allowed is not None and r['item_key'] not in allowed):
            continue
        h = [x for x in history[r['user_key']] if x['order'] < r['order']]
        examples.append({'history': h, 'item': items[r['item_key']], 'label': r['label'],
                         'rating': r['rating'], 'source_id': r['row_id'], 'user_key': r['user_key'], 'declared_styles': r.get('declared_styles', []), 'weight': r.get('weight', 1)})
        if r['label'] == 1:
            for k in sample_negatives(items, all_rows, r, 4, seed, allowed=allowed, allow_short=r.get('source') == 'R2'):
                examples.append({'history': h, 'item': items[k], 'label': 0, 'rating': None,
                                 'source_id': r['row_id'], 'user_key': r['user_key'], 'declared_styles': r.get('declared_styles', []), 'weight': r.get('weight', 1)})
    return examples
