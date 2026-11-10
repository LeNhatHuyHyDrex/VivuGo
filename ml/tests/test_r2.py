import unittest
from vivugo_ml.r2 import event_label, eligibility

class R2Tests(unittest.TestCase):
    def test_labels(self):
        for event in ('survey_like','favorite','add_to_trip','book','reserve','review_positive'):
            self.assertEqual(event_label(event), 1)
        for event in ('survey_dislike','dismiss','remove_from_trip','review_negative'):
            self.assertEqual(event_label(event), 0)
        for event in ('view_detail','impression','unfavorite','unknown'):
            self.assertIsNone(event_label(event))

    def test_insufficient(self):
        rows = [{'user_key': str(i), 'label': 1} for i in range(9) for _ in range(3)]
        self.assertEqual(eligibility(rows), {'status': 'chưa đủ dữ liệu (n=9)', 'n': 9})
        self.assertEqual(eligibility([]), {'status': 'chưa đủ dữ liệu (n=0)', 'n': 0})
