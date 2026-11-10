"""Portable LR/scaler, graph and synthetic serving parity examples; no user IDs."""
import json
import os
from pathlib import Path
from datetime import datetime, timezone
import numpy as np
from .config import GROUPS, STYLE_TO_GROUP, REPO_DIR
from .features import FEATURE_ORDER, OUTDOOR_GROUPS, CONTEXT_RULES, compute_features, probability

MODEL_DIR = Path(os.environ.get('VIVUGO_ML_MODEL_DIR', REPO_DIR / 'backend' / 'src' / 'personalization' / 'models'))


def write_json(path, obj):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(obj, ensure_ascii=False, indent=2, allow_nan=False) + '\n', encoding='utf-8')


def export_model(items, bundle, metrics, data_summary, seed=42):
    now = datetime.now(timezone.utc)
    lr, scaler = bundle['models']['LR'], bundle['scaler']
    graph = dict(bundle['export_graph'])
    for key, item in items.items():
        if item.get('place_id'):
            graph['gm-' + item['place_id']] = bundle['export_graph'][key]
    payload = {
        'model_version': 'ranker-v1-' + now.strftime('%Y%m%d'), 'trained_at': now.isoformat(),
        'source': metrics['dataset'], 'seed': seed, 'feature_order': FEATURE_ORDER,
        'supervised_candidate_scope': 'phase A with place_id, positive reviews_count and rating; contributor-only rows are history/graph only',
        'training_cooc_estimator': 'exact leave-user-out counts and norms, recomputed top20 for every pair',
        'serving_graph_population': 'fixed anonymised Google R1 contributors; current app-user history is never inserted',
        'serving_graph_assumption': 'app-user is not a linked R1 contributor; anonymous identity overlap cannot be verified from this export',
        'serving_overlap_rule': 'Do not add current app-user histories to this graph. If an app user is linked to a training contributor, recompute excluding that row; static JSON is not valid for linked users.',
        'scaler': {'mean': scaler.mean_.tolist(), 'scale': scaler.scale_.tolist()},
        'coef': lr.coef_[0].tolist(), 'intercept': float(lr.intercept_[0]),
        'threshold': bundle['thresholds']['LR'], 'selected_C': bundle['selected_c']['LR'],
        'groups': GROUPS, 'styles': [s.upper() for s in STYLE_TO_GROUP], 'style_to_group': STYLE_TO_GROUP,
        'style_normalisation': 'lowercase, deduplicate, ignore unknown; equal mass per style then per mapped group',
        'profile_laplace_alpha': 1, 'declared_blend_k': 3,
        'item_stats_prior': {'C': bundle['prior_c'], 'm': 20},
        'context_rules': CONTEXT_RULES, 'outdoor_groups': OUTDOOR_GROUPS,
        'cooc': {'similarity': 'binary-positive-item-cosine', 'top_k': 20,
                 'missing_edge': 0, 'exclude_candidate_from_history': True,
                 'key_normalisation': 'remove gm- prefix'},
        'metrics_summary': {tier: {'n': metrics['tiers'][tier]['all']['n'], 'ndcg10_uniform':
                            {name: metrics['tiers'][tier]['all']['models'][name]['uniform']['NDCG@10']
                            for name in ['LR', 'Popularity', 'ItemKNN', 'RF', 'HGB']}}
                            for tier in ['Tier_A', 'Tier_B']},
        'data_summary': data_summary,
        'calibration_note': 'Balanced LR on sampled negatives; probability is a proxy score, not calibrated CTR.',
        'training_pairs': bundle['train_pairs'],
    }
    write_json(MODEL_DIR / 'ranker-v1.json', payload)
    write_json(MODEL_DIR / 'item-neighbors-v1.json', graph)
    cases = []
    rng = np.random.default_rng(seed)
    catalog = [items[k] for k in sorted(items)]
    for j in range(45):
        # Public item attributes and invented history combinations, never real user histories.
        source = next(i for i in catalog if i['group'] == GROUPS[j % len(GROUPS)]) if j < 30 else catalog[int(rng.integers(len(catalog)))]
        item = {k: source[k] for k in ['key', 'group', 'city', 'rating', 'reviews_count']}
        if j % 9 == 0:
            item['rating'], item['reviews_count'] = None, None
        if j % 11 == 0:
            item['rating'], item['reviews_count'] = 5, 0
        history = []
        for _ in range([0, 1, 3, 7, 30][j % 5]):
            i = catalog[int(rng.integers(len(catalog)))]
            history.append({'itemKey': ('gm-' if j % 4 == 0 and i['place_id'] else '') + i['key'],
                            'group': i['group'], 'city': i['city']})
        if j % 4 == 0 and source['place_id']:
            item['key'] = 'gm-' + source['place_id']
        declarations = [[], ['FOOD'], ['beach', 'RELAX'], ['ADVENTURE', 'CULTURE'], ['unknown']][j % 5]
        neighbours = {source['key']: graph[source['key']]}
        if j >= 40:
            # Ensure nonzero collaborative and self-exclusion cases.
            history = [{'itemKey': k, 'group': items[k]['group'], 'city': items[k]['city']}
                       for k, _ in graph[source['key']][:3]]
            history.append({'itemKey': source['key'], 'group': source['group'], 'city': source['city']})
        raw = {'history': history, 'declared_styles': declarations, 'item': item,
               'neighbours': neighbours, 'prior_c': bundle['prior_c'], 'prior_m': 20}
        vector = compute_features(**raw)
        expected = probability(vector, payload['scaler'], payload['coef'], payload['intercept'])
        actual = lr.predict_proba(scaler.transform(np.array([vector])))[:, 1][0]
        if abs(actual - expected) > 1e-12:
            raise AssertionError('Portable sigmoid does not match sklearn')
        cases.append({'case_id': f'synthetic-{j + 1:02d}', 'inputs': raw,
                      'feature_vector': vector, 'probability': expected})
    fixtures = {'model_version': payload['model_version'], 'feature_order': FEATURE_ORDER,
                'tolerance': 1e-6, 'synthetic_histories': True, 'cases': cases}
    write_json(MODEL_DIR / 'parity-fixtures.json', fixtures)
    return payload
