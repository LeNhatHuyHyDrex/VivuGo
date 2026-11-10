import unittest
from vivugo_ml.dataset import load_data, temporal_split, group_splits, sample_negatives, build_neighbors, training_examples, leave_items_split, validation_split


class SplitTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.items, cls.rows, cls.audit = load_data()

    def test_join_and_sampling(self):
        self.assertEqual(self.audit['unmatched_interactions'], 0)
        self.assertEqual(self.audit['raw_interactions'], 991)
        r = next(x for x in self.rows if x['label'] == 1)
        neg = sample_negatives(self.items, self.rows, r, 99, 42)
        seen = {x['item_key'] for x in self.rows if x['user_key'] == r['user_key']}
        self.assertEqual(len(neg), 99)
        self.assertEqual(len(set(neg)), 99)
        self.assertFalse(set(neg) & seen)
        self.assertTrue(all(self.items[k]['city'] == self.items[r['item_key']]['city'] and
                            self.items[k]['group'] != 'stay' for k in neg))
        hard = sample_negatives(self.items, self.rows, r, 99, 42, weighted=True)
        self.assertEqual(len(set(hard)), 99)
        self.assertFalse(set(hard) & seen)
        self.assertTrue(all(self.items[k]['city'] == self.items[r['item_key']]['city'] for k in hard))

    def test_temporal_and_prefix(self):
        train, val, test = temporal_split(self.rows)
        self.assertEqual(temporal_split(self.rows), (train, val, test))
        for r in val + test:
            self.assertTrue(all(x['order'] < r['order'] for x in train
                                if x['user_key'] == r['user_key']))
        self.assertFalse({x['row_id'] for x in train} & {x['row_id'] for x in val + test})
        ex = training_examples(self.items, train, self.rows, seed=42)
        by_id = {r['row_id']: r for r in train}
        for x in ex:
            self.assertTrue(all(h['order'] < by_id[x['source_id']]['order'] for h in x['history']))
            self.assertNotIn(x['item']['key'], [h['itemKey'] for h in x['history']])

    def test_group_isolation_and_train_only_graph(self):
        for train, test in group_splits(self.rows):
            self.assertFalse({r['user_key'] for r in train} & {r['user_key'] for r in test})
        train, _, test = temporal_split(self.rows)
        graph = build_neighbors(self.items, train)
        active = {r['item_key'] for r in train if r['label'] == 1}
        self.assertTrue(all(not v for k, v in graph.items() if k not in active))
        self.assertTrue(all(k in active for v in graph.values() for k, _ in v))
        self.assertTrue(all(len(v) <= 20 for v in graph.values()))

    def test_leave_items_out_including_negative_samples(self):
        train, test, unseen = leave_items_split(self.items, self.rows)
        self.assertEqual(len(unseen), 160)
        self.assertFalse({r['item_key'] for r in train} & unseen)
        self.assertTrue(all(r['item_key'] in unseen for r in test))
        examples = training_examples(self.items, train, self.rows, allowed=set(self.items) - unseen)
        self.assertFalse({e['item']['key'] for e in examples} & unseen)
        graph = build_neighbors(self.items, train)
        self.assertTrue(all(graph[k] == [] for k in unseen))
        fit, val = validation_split(train)
        self.assertFalse({r['user_key'] for r in fit} & {r['user_key'] for r in val})
        from vivugo_ml.train import classification_examples
        examples, _ = classification_examples(self.items, fit, val, self.rows, allowed=set(self.items) - unseen)
        self.assertFalse({e['item']['key'] for e in examples} & unseen)
        for r in val:
            if r['label'] == 1:
                candidates = sample_negatives(self.items, self.rows, r, 99, 42, allowed=set(self.items) - unseen)
                self.assertFalse(set(candidates) & unseen)

    def test_exact_cosine_and_heldout_independence(self):
        items = {k: {} for k in ['a', 'b', 'c']}
        train = [dict(user_key=u, item_key=k, label=1) for u, k in [('u', 'a'), ('u', 'b'), ('v', 'a')]]
        graph = build_neighbors(items, train)
        self.assertAlmostEqual(dict(graph['a'])['b'], 1 / 2 ** .5)
        self.assertEqual(graph['c'], [])
        # Held-out observations exist separately and cannot enter this graph.
        heldout = [dict(user_key='v', item_key='c', label=1)]
        self.assertNotEqual(graph, build_neighbors(items, train + heldout))
        self.assertEqual(graph, build_neighbors(items, train))

    def test_leave_user_out_removes_counts_and_recomputes_norms_and_top20(self):
        from vivugo_ml.dataset import LeaveUserOutNeighbors
        import numpy as np
        items = {k: {} for k in ['a', 'b', 'c']}
        train = [dict(user_key=u, item_key=k, label=1) for u, k in
                 [('u', 'a'), ('u', 'b'), ('v', 'a'), ('v', 'c'), ('w', 'b'), ('w', 'c')]]
        index = LeaveUserOutNeighbors(items, train)
        for user in ['u', 'v', 'w', 'unseen']:
            brute = build_neighbors(items, [r for r in train if r['user_key'] != user])
            for key in items:
                self.assertEqual([k for k, s in index.for_pair(user, key)[key]], [k for k, s in brute[key]])
                np.testing.assert_allclose([s for k, s in index.for_pair(user, key)[key]],
                                           [s for k, s in brute[key]], atol=1e-14)
        self.assertNotIn('b', dict(index.for_pair('u', 'a')['a']))

    def test_pair_features_remove_own_positive_graph_signal(self):
        from vivugo_ml.dataset import LeaveUserOutNeighbors
        from vivugo_ml.train import feature_matrix
        from vivugo_ml.features import FEATURE_ORDER
        items = {k: dict(key=k, group='food', city='Hue', rating=4, reviews_count=100) for k in ['a','b','c']}
        train = [dict(user_key='u', item_key=k, label=1) for k in ['a','b']]
        example = {'user_key':'u', 'history':[{'itemKey':'a', 'group':'food', 'city':'Hue'}],
                   'item':items['b'], 'label':1, 'rating':5}
        col = FEATURE_ORDER.index('x_cooc')
        self.assertEqual(feature_matrix([example], build_neighbors(items, train), 4)[0,col], 1)
        self.assertEqual(feature_matrix([example], LeaveUserOutNeighbors(items, train), 4)[0,col], 0)

    def test_primary_source_pool_applies_to_labels_and_negatives_not_history(self):
        from vivugo_ml.dataset import primary_item_keys
        allowed = primary_item_keys(self.items)
        self.assertTrue(all(self.items[k]['place_id'] and self.items[k]['rating'] is not None and
                            self.items[k]['reviews_count'] > 0 for k in allowed))
        examples = training_examples(self.items, self.rows, self.rows, allowed=allowed)
        self.assertTrue(all(e['item']['key'] in allowed for e in examples))
        self.assertTrue(any(h['itemKey'] not in allowed for e in examples for h in e['history']))

    def test_randomised_lou_matches_brute_force_above_top20_cutoff(self):
        from vivugo_ml.dataset import LeaveUserOutNeighbors
        import numpy as np
        rng = np.random.default_rng(42)
        items = {f'i{k:02d}': {} for k in range(35)}
        rows = [dict(user_key=f'u{u}', item_key=k, label=1)
                for u in range(12) for k in rng.choice(list(items), 22, replace=False)]
        index = LeaveUserOutNeighbors(items, rows)
        for user in ['u0', 'u5', 'new']:
            brute = build_neighbors(items, [r for r in rows if r['user_key'] != user])
            for k in items:
                actual = index.for_pair(user, k)[k]
                self.assertEqual(actual, brute[k])
                self.assertLessEqual(len(actual), 20)

    def test_validation_and_itemknn_use_lou_for_existing_user(self):
        from vivugo_ml.dataset import LeaveUserOutNeighbors
        from vivugo_ml.train import classification_examples, feature_matrix, ranking_matrix, predict, make_scaler
        from vivugo_ml.features import FEATURE_ORDER
        import numpy as np
        # Existing u supplied the only a-b edge. It must vanish even for held-out pairs.
        items = {f'i{k}': dict(key=f'i{k}', group='food', city='Hue', rating=4, reviews_count=10)
                 for k in range(105)}
        train = [dict(user_key='u', item_key=f'i{k}', label=1, order=('2026-01-01', k)) for k in [0, 1]]
        test = [dict(user_key='u', item_key='i1', label=1, rating=5, order=('2026-02-01', 3), row_id=123)]
        examples, _ = classification_examples(items, train, test, train + test)
        graph = LeaveUserOutNeighbors(items, train)
        x = feature_matrix(examples, graph, 4)
        col = FEATURE_ORDER.index('x_cooc')
        self.assertTrue(np.all(x[:,col] == 0))
        matrix, queries = ranking_matrix(items, train, test, train + test, graph, 4)
        self.assertEqual(matrix.shape[0], 100)
        self.assertTrue(np.all(matrix[:,col] == 0))
        scores = predict({'scaler':make_scaler(x), 'models':{}}, x)
        np.testing.assert_array_equal(scores['ItemKNN'], x[:,col])

    def test_neutral_and_explicit_negative_labels(self):
        train, _, _ = temporal_split(self.rows)
        examples = training_examples(self.items, train, self.rows)
        neutral = {r['row_id'] for r in train if r['label'] is None}
        explicit = {r['row_id'] for r in train if r['label'] == 0}
        self.assertFalse(neutral & {e['source_id'] for e in examples})
        observed_neg = [e for e in examples if e['rating'] is not None and e['label'] == 0]
        self.assertEqual({e['source_id'] for e in observed_neg}, explicit)


if __name__ == '__main__':
    unittest.main()
