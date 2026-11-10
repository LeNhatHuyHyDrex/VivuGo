"""Aggregate diagnostics of the superseded protocol, never model-selection input."""
from collections import Counter
import numpy as np
from sklearn.ensemble import RandomForestClassifier
from sklearn.inspection import permutation_importance
from sklearn.metrics import roc_auc_score
from .dataset import training_examples, group_splits, build_neighbors, LeaveUserOutNeighbors, primary_item_keys
from .train import feature_matrix, classification_examples, prior, make_scaler
from .features import FEATURE_ORDER


def source_distributions(examples, x):
    result = {}
    for source in ['phase_a_place_id', 'contributor_only']:
        for label in [0, 1]:
            for kind in ['observed', 'sampled']:
                ix = [j for j, e in enumerate(examples) if bool(e['item'].get('place_id')) == (source == 'phase_a_place_id')
                      and e['label'] == label and (e['rating'] is not None) == (kind == 'observed')]
                if not ix:
                    continue
                result[f'{source}|label={label}|{kind}'] = {
                    'n': len(ix), 'raw_stats_missing_fraction': float(np.mean([
                        examples[j]['item']['rating'] is None or examples[j]['item']['reviews_count'] == 0 for j in ix])),
                    'features': {f: {'mean': float(np.mean(x[ix, k])), 'median': float(np.median(x[ix, k])),
                                      'q10': float(np.quantile(x[ix, k], .1)), 'q90': float(np.quantile(x[ix, k], .9))}
                                 for k, f in enumerate(FEATURE_ORDER)}}
    return result


def diagnostics(items, rows):
    examples = training_examples(items, rows, rows)
    c = prior(rows)
    old = feature_matrix(examples, build_neighbors(items, rows), c)
    corrected = feature_matrix(examples, LeaveUserOutNeighbors(items, rows), c)
    col = FEATURE_ORDER.index('x_cooc')
    effect = {}
    for label in [0, 1]:
        ix = [j for j, e in enumerate(examples) if e['label'] == label]
        effect[str(label)] = {'n': len(ix),
            'old_nonzero_fraction': float(np.mean(old[ix, col] > 0)),
            'leave_user_out_nonzero_fraction': float(np.mean(corrected[ix, col] > 0)),
            'old_mean': float(np.mean(old[ix, col])), 'leave_user_out_mean': float(np.mean(corrected[ix, col]))}
    # Fixed first outer fold, legacy mixed-source RF; held-out user classification.
    # Permutations diagnose the OLD shortcut only, never change the corrected grid.
    fit, test = next(group_splits(rows))
    graph, c = build_neighbors(items, fit), prior(fit)
    ex = training_examples(items, fit, rows)
    x = feature_matrix(ex, graph, c)
    y = [e['label'] for e in ex]
    scaler = make_scaler(x)
    rf = RandomForestClassifier(n_estimators=300, class_weight='balanced', min_samples_leaf=2,
                                max_features='sqrt', random_state=42, n_jobs=1).fit(scaler.transform(x), y)
    ex, meta = classification_examples(items, fit, test, rows)
    x = scaler.transform(feature_matrix(ex, graph, c))
    y = [e['label'] for e in ex]
    perm = permutation_importance(rf, x, y, scoring='roc_auc', n_repeats=5, random_state=42, n_jobs=1)
    importance = [{'feature': f, 'mean_auc_drop': float(perm.importances_mean[j]),
                   'std_auc_drop': float(perm.importances_std[j]), 'repeats': perm.importances[j].tolist()}
                  for j, f in enumerate(FEATURE_ORDER)]
    importance.sort(key=lambda r: -r['mean_auc_drop'])
    counts = Counter(bool(i['place_id']) for i in items.values())
    primary = primary_item_keys(items)
    # Same fixed fold and hyperparameters; diagnostic sensitivity, never selection.
    primary_train = training_examples(items, fit, rows, allowed=primary)
    primary_test, _ = classification_examples(items, fit, test, rows, allowed=primary)
    loo = LeaveUserOutNeighbors(items, fit)
    sx = feature_matrix(primary_train, loo, c)
    tx = feature_matrix(primary_test, loo, c)
    sy, ty = [e['label'] for e in primary_train], [e['label'] for e in primary_test]

    def fixed_rf_auc(x_train, x_test):
        fitted_scaler = make_scaler(x_train)
        forest = RandomForestClassifier(n_estimators=300, class_weight='balanced', min_samples_leaf=2,
            max_features='sqrt', random_state=42, n_jobs=1).fit(fitted_scaler.transform(x_train), sy)
        return float(roc_auc_score(ty, forest.predict_proba(fitted_scaler.transform(x_test))[:, 1]))

    positive_items = {r['item_key'] for r in fit if r['label'] == 1}
    overlap = {}
    for label in [0, 1]:
        group = [e for e in primary_test if e['label'] == label]
        overlap[str(label)] = {'n_pairs': len(group), 'train_positive_item_fraction': float(np.mean([
            e['item']['key'] in positive_items for e in group]))}
    uncorrected_train = [dict(e, rating=None) for e in primary_train]
    uncorrected_test = [dict(e, rating=None) for e in primary_test]
    sensitivity = {'diagnostic_only': True, 'fold': 'Tier A fold 1, primary phase A',
        'test_item_overlap_by_label': overlap,
        'rf_auc_own_review_subtracted': fixed_rf_auc(sx, tx),
        'rf_auc_unadjusted_snapshot_NOT_valid_evaluation': fixed_rf_auc(
            feature_matrix(uncorrected_train, loo, c), feature_matrix(uncorrected_test, loo, c)),
        'note': 'Unadjusted snapshots retain held-out labels: sensitivity only, never reported as corrected evaluation or used for tuning. User-held-out folds share item metadata; see leave-items-out for new-item generalisation.'}
    return {'self_leakage_training_pairs': effect,
        'source_items': {'with_place_id': counts[True], 'contributor_only': counts[False],
                         'primary_non_lodging_with_stats': len(primary),
                         'place_id_without_stats': sum(bool(i['place_id']) and (i['rating'] is None or i['reviews_count'] == 0) for i in items.values())},
        'legacy_pair_distributions': source_distributions(examples, old),
        'corrected_primary_training_distributions': source_distributions(
            training_examples(items, rows, rows, allowed=primary),
            feature_matrix(training_examples(items, rows, rows, allowed=primary), LeaveUserOutNeighbors(items, rows), prior(rows))),
        'primary_rf_sensitivity': sensitivity,
        'rf_permutation_importance': {'diagnostic_only': True, 'protocol': 'legacy mixed-source, leaky train graph',
            'partition': 'Tier A outer fold 1 test users; no tuning from this analysis',
            'metric': 'classification ROC-AUC drop', 'test_pairs': len(y),
            'baseline_auc': float(roc_auc_score(y, rf.predict_proba(x)[:, 1])), 'n_repeats': 5, 'features': importance}}
