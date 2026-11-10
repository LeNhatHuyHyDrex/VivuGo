"""S1 sanity appendix only; never returns rows to the R1 fitting path."""
import numpy as np
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import roc_auc_score
from .config import GROUPS
from .features import item_stats


def sanity_summary(items, seed=42):
    rng = np.random.default_rng(seed)
    catalog = [i for i in items.values() if i['group'] != 'stay']
    x, y, users = [], [], []
    for u in range(400):
        preferred = set(rng.choice(GROUPS, int(rng.integers(1, 4)), replace=False))
        beta, quality, popularity = rng.uniform(.5, 2), rng.uniform(.2, 1.5), rng.uniform(-.3, .5)
        sigma = rng.uniform(.5, 2)
        for _ in range(int(rng.integers(15, 41))):
            # Some sessions use empirical snapshot popularity as exposure bias.
            weights = np.array([i['reviews_count'] + 1 for i in catalog], dtype=float) if rng.random() < .3 else np.ones(len(catalog))
            item = catalog[int(rng.choice(len(catalog), p=weights / weights.sum()))]
            r, v = item_stats(item, 4)
            values = [float(item['group'] in preferred), r - 4, v / 10]
            utility = beta * values[0] + quality * values[1] + popularity * values[2] - 1 + rng.normal(0, sigma)
            label = int(rng.random() < 1 / (1 + np.exp(-utility)))
            x.append(values)
            y.append(label)
            users.append(u)
    x, y, users = np.array(x), np.array(y), np.array(users)
    train, test = users < 320, users >= 320
    model = LogisticRegression(random_state=seed).fit(x[train], y[train])
    return {'source': 'S1_simulated_only', 'used_in_R1_or_export': False, 'users': 400,
            'sessions': len(y), 'positive_rate': float(y.mean()), 'test_users': 80,
            'sanity_roc_auc': float(roc_auc_score(y[test], model.predict_proba(x[test])[:, 1])),
            'note': 'Synthetic sanity check, not evidence of recommendation quality; budget/context not simulated because unavailable in R1.'}
