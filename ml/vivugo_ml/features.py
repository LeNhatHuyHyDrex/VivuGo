"""Serving contract: pure Python, plain dict/list inputs, no fitted/global state.

Neighbours are directed top-20 cosine lists; absent edges have similarity zero.
Offline callers supply the query user's leave-user-out graph (counts AND norms).
Serving supplies a fixed contributor graph only for independent, unlinked app users.
Unknown groups map to other. No price or context variable is learned.
"""
import math
from .config import GROUPS, STYLE_TO_GROUP, item_type

TYPES = ['PLACE', 'RESTAURANT', 'ACCOMMODATION']
FEATURE_ORDER = ([f'u_style_{g}' for g in GROUPS] + ['u_hist_n'] +
                 [f'i_group_{g}' for g in GROUPS] + [f'i_type_{t}' for t in TYPES] +
                 ['i_rating_bayes', 'i_log_reviews', 'x_style_match', 'x_cooc', 'x_same_city_as_hist'])
NUMERIC_INDICES = [j for j, f in enumerate(FEATURE_ORDER) if not f.startswith(('i_group_', 'i_type_'))]
OUTDOOR_GROUPS = ['beach', 'nature', 'attraction']
CONTEXT_RULES = {'closed': 0.5, 'rain_outdoor': 0.8, 'far_km': 25, 'far': 0.85}


def canonical_key(key):
    return key[3:] if isinstance(key, str) and key.startswith('gm-') else key


def user_style(history, declared_styles):
    """Laplace history; each recognised distinct style has equal declared mass.

    Without declarations use history alone, not a fictional uniform declaration.
    With both, blend (n*history + 3*declared)/(n+3).
    """
    n = len(history)
    counts = [1.0] * len(GROUPS)
    for h in history:
        group = h.get('group', 'other')
        counts[GROUPS.index(group if group in GROUPS else 'other')] += 1
    hist = [c / (n + len(GROUPS)) for c in counts]
    styles = sorted({str(s).lower() for s in declared_styles} & STYLE_TO_GROUP.keys())
    if not styles:
        return hist
    declared = [0.0] * len(GROUPS)
    for style in styles:
        groups = STYLE_TO_GROUP[style]
        for group in groups:
            declared[GROUPS.index(group)] += 1 / (len(styles) * len(groups))
    return [(n * h + 3 * d) / (n + 3) for h, d in zip(hist, declared)]


def item_stats(item, prior_c, prior_m=20, heldout_rating=None):
    """Subtract the observed pair's own review from the rounded Google snapshot.

    A snapshot is not historical: other future reviews cannot be reconstructed.
    Missing/zero counts use the prior, never an invented rating.
    """
    count = max(0.0, float(item.get('reviews_count') or 0))
    rating = float(item.get('rating') or prior_c)
    total = rating * count
    if heldout_rating is not None and count >= 1:
        count -= 1
        total = min(5 * count, max(count, total - float(heldout_rating))) if count else 0
    return (total + prior_m * prior_c) / (count + prior_m), math.log1p(count)


def compute_features(history, declared_styles, item, neighbours, prior_c, prior_m=20, heldout_rating=None):
    """history: positive {itemKey,group,city}; neighbours: {key:[[key,sim],...]}.

    heldout_rating is offline only; it must never be a serving input.
    Item type is optional and is derived deterministically from group.
    """
    # u_* use history only: training never saw a declared style, so feeding one in pushed every score near 100%.
    style = user_style(history, [])
    # Declared styles act through x_style_match only, which is what tells matching places apart.
    taste = user_style(history, declared_styles)
    group = item.get('group', 'other')
    group = group if group in GROUPS else 'other'
    kind = item.get('type') or item_type(group)
    rating, reviews = item_stats(item, prior_c, prior_m, heldout_rating)
    key = canonical_key(item.get('key'))
    links = {canonical_key(k): v for k, v in neighbours.get(key, neighbours.get(item.get('key'), []))}
    other = [h for h in history if canonical_key(h.get('itemKey')) != key]
    cooc = sum(links.get(canonical_key(h.get('itemKey')), 0.0) for h in other) / len(other) if other else 0.0
    same_city = (sum(bool(item.get('city')) and h.get('city') == item['city'] for h in history)
                 / len(history)) if history else 0.0
    norm = math.sqrt(sum(x * x for x in taste))
    return (style + [math.log1p(len(history))] + [float(group == g) for g in GROUPS] +
            [float(kind == t) for t in TYPES] +
            [rating, reviews, taste[GROUPS.index(group)] / norm, cooc, same_city])


def probability(vector, scaler, coef, intercept):
    z = intercept + sum(w * (x - m) / s for x, m, s, w in
                        zip(vector, scaler['mean'], scaler['scale'], coef))
    return 1 / (1 + math.exp(-max(-700, min(700, z))))
