import math
import unittest
import json
from pathlib import Path

from vivugo_ml.features import FEATURE_ORDER, compute_features, user_style, item_stats, probability


class FeatureTests(unittest.TestCase):
    def test_uniform_and_declared_case(self):
        self.assertEqual(user_style([], []), [0.1] * 10)
        self.assertEqual(user_style([], ['FOOD']), user_style([], ['food']))
        self.assertEqual(user_style([], ['unknown']), [0.1] * 10)
        self.assertAlmostEqual(sum(user_style([{'group': 'food'}], ['RELAX'])), 1)

    def test_blend_formula(self):
        hist = [{'group': 'food'}] * 2
        v = user_style(hist, ['BEACH'])
        self.assertAlmostEqual(v[0], (2 / 12 + 3) / 5)
        self.assertAlmostEqual(v[1], (2 * 3 / 12) / 5)
        self.assertAlmostEqual(user_style(hist, [])[1], 3 / 12)

    def test_declared_styles_only_change_style_match(self):
        item = {'key': 'x', 'group': 'culture', 'city': 'Hue', 'rating': 4.5, 'reviews_count': 500}
        base = dict(zip(FEATURE_ORDER, compute_features([], [], item, {}, 4)))
        declared = dict(zip(FEATURE_ORDER, compute_features([], ['CULTURE'], item, {}, 4)))
        self.assertEqual({k for k in base if base[k] != declared[k]}, {'x_style_match'})
        self.assertEqual(declared['x_style_match'], 1.0)

    def test_heldout_review_is_subtracted(self):
        b, v = item_stats({'rating': 4, 'reviews_count': 2}, 3, 20, 5)
        self.assertAlmostEqual(b, (3 + 60) / 21)
        self.assertAlmostEqual(v, math.log(2))
        self.assertEqual(item_stats({'rating': 5, 'reviews_count': 1}, 3, 20, 5), (3, 0))

    def test_cooc_self_exclusion_city_and_unknown(self):
        h = [{'itemKey': 'a', 'group': 'food', 'city': 'Hue'},
             {'itemKey': 'b', 'group': 'beach', 'city': 'Da Nang'}]
        x = dict(zip(FEATURE_ORDER, compute_features(h, [],
            {'key': 'a', 'group': 'food', 'city': 'Hue'}, {'a': [['b', 0.4]]}, 4)))
        self.assertEqual(x['x_cooc'], 0.4)
        self.assertEqual(x['x_same_city_as_hist'], 0.5)
        self.assertEqual(x['i_rating_bayes'], 4)
        self.assertTrue(all(math.isfinite(z) for z in x.values()))
        self.assertFalse(any('price' in k for k in FEATURE_ORDER))

    def test_catalog_alias_and_style_deduplication(self):
        args = ([{'itemKey': 'gm-b', 'group': 'food', 'city': 'Hue'}], [],
                {'key': 'gm-a', 'group': 'food', 'city': 'Hue'}, {'a': [['b', 0.75]]}, 4)
        vector = dict(zip(FEATURE_ORDER, compute_features(*args)))
        self.assertEqual(vector['x_cooc'], .75)
        self.assertEqual(user_style([], ['food', 'FOOD']), user_style([], ['food']))

    def test_source_and_collection_identifiers_are_not_features(self):
        item = dict(key='a', group='food', city='Hue', rating=4, reviews_count=200)
        vector = compute_features([], [], item, {}, 4)
        changed = dict(item, source='contributor_only', place_id='arbitrary', data_id='different')
        self.assertEqual(vector, compute_features([], [], changed, {}, 4))
        self.assertFalse(any('source' in f or 'stats_known' in f for f in FEATURE_ORDER))

    def test_exported_parity_and_onehot_scaling(self):
        root = Path(__file__).resolve().parents[2] / 'backend/src/personalization/models'
        model = json.loads((root / 'ranker-v1.json').read_text(encoding='utf-8'))
        fixtures = json.loads((root / 'parity-fixtures.json').read_text(encoding='utf-8'))
        self.assertGreaterEqual(len(fixtures['cases']), 30)
        self.assertEqual(model['feature_order'], FEATURE_ORDER)
        self.assertEqual(model['source'], 'R1_only')
        self.assertIn('leave-user-out', model['training_cooc_estimator'])
        self.assertIn('phase A', model['supervised_candidate_scope'])
        self.assertEqual(len(model['coef']), len(FEATURE_ORDER))
        nonzero_cooc = 0
        for case in fixtures['cases']:
            vector = compute_features(**case['inputs'])
            self.assertEqual(vector, case['feature_vector'])
            p = probability(vector, model['scaler'], model['coef'], model['intercept'])
            self.assertAlmostEqual(p, case['probability'], places=12)
            nonzero_cooc += vector[FEATURE_ORDER.index('x_cooc')] > 0
        self.assertGreater(nonzero_cooc, 0)
        for j, name in enumerate(FEATURE_ORDER):
            if name.startswith(('i_group_', 'i_type_')):
                self.assertEqual(model['scaler']['mean'][j], 0)
                self.assertEqual(model['scaler']['scale'][j], 1)

    def test_auc_ties_and_cluster_bootstrap(self):
        from vivugo_ml.evaluate import aggregate_classification
        rows = [dict(user_key=u, label=y, scores={'m': s}, predictions={'m': int(s >= .5)})
                for u, y, s in [('a', 1, .5), ('a', 0, .5), ('b', 1, .9), ('b', 0, .1)]]
        result = aggregate_classification(rows, 'm')
        self.assertEqual(result['ROC_AUC']['value'], .875)
        self.assertEqual(result['Accuracy']['value'], .75)
        self.assertEqual(result['ROC_AUC']['valid_resamples'], 1000)
        self.assertEqual(result['ROC_AUC']['ci95'], [.5, 1.0])

    def test_ranking_averages_users_before_queries(self):
        from vivugo_ml.evaluate import aggregate_ranking
        rows = [dict(user_key=u, ranks={'m': r}) for u, r in [('a', 1), ('a', 100), ('b', 1)]]
        result = aggregate_ranking(rows, 'm')
        self.assertEqual(result['NDCG@10']['value'], .75)
        self.assertEqual(result['NDCG@10']['ci95'], [.5, 1.0])


if __name__ == '__main__':
    unittest.main()
