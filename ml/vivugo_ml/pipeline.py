"""Run offline from ml/: python -m vivugo_ml.pipeline all (seed fixed at 42)."""
import os
# Bound native thread pools for reproducible laptop CPU runtime, before NumPy import.
for _name in ['OMP_NUM_THREADS', 'OPENBLAS_NUM_THREADS', 'MKL_NUM_THREADS', 'NUMEXPR_NUM_THREADS']:
    os.environ[_name] = '1'
from .config import REPORTS_DIR
os.environ['MPLCONFIGDIR'] = str(REPORTS_DIR / '.matplotlib')

import argparse
import json
import logging
import platform
import time
from collections import Counter, defaultdict
import numpy as np
import sklearn
from threadpoolctl import threadpool_limits
from .dataset import load_data, group_splits, validation_split, temporal_split, leave_items_split, primary_item_keys
from .train import select_and_fit, refit
from .evaluate import score_partition, summarise
from .simulate import sanity_summary
from .export import export_model, write_json
from .reporting import figures, write_markdown, error_analysis, notebook, interpretation, update_readme
from .leakage import diagnostics
from .features import FEATURE_ORDER
from .r2 import load_r2, evaluate_r2
from .dataset import build_neighbors


def all_steps(r2_weight=1.0):
    if not np.isfinite(r2_weight) or r2_weight < 0:
        raise ValueError("R2 weight must be finite and non-negative")
    started = time.perf_counter()
    REPORTS_DIR.mkdir(parents=True, exist_ok=True)
    logging.basicConfig(level=logging.INFO, format='%(asctime)s %(message)s', force=True,
        handlers=[logging.FileHandler(REPORTS_DIR / 'run.log', mode='w', encoding='utf-8'), logging.StreamHandler()])
    logging.info('START offline R1 pipeline, seed=42; no network or environment-file reads')
    items, rows, audit = load_data()
    data_summary = json.loads((REPORTS_DIR / 'data_summary.json').read_text(encoding='utf-8'))
    logging.info('AUDIT %s', json.dumps(audit))
    languages = defaultdict(list)
    for r in rows:
        languages[r['user_key']].append(r['is_vi'])
    vi_users = {u for u, flags in languages.items() if np.mean(flags) > .5}
    primary = primary_item_keys(items)
    review = diagnostics(items, rows)
    review['superseded_report'] = json.loads((REPORTS_DIR / 'review_reference.json').read_text(encoding='utf-8'))
    logging.info('Leakage diagnostics completed at %.1fs', time.perf_counter() - started)
    errors, protocols, all_selections = [], {}, {}

    def selection_summary(bundle):
        return {'selected_C': bundle['selected_c'], 'validation_ndcg10_grid': bundle['validation_ndcg10'],
                'thresholds': bundle['thresholds'], 'validation_candidate_counts': bundle['validation_candidate_counts']}

    for protocol, allowed in [('primary_phase_A', primary), ('secondary_mixed_source', None)]:
        result, chosen = {}, {'Tier_A': []}
        classes, rankings = [], []
        for fold, (outer_train, test) in enumerate(group_splits(rows), start=1):
            fit_rows, val = validation_split(outer_train, seed=42 + fold)
            logging.info('%s Tier A fold %d', protocol, fold)
            selected = select_and_fit(items, fit_rows, val, rows, allowed=allowed)
            bundle = refit(items, outer_train, rows, selected, allowed=allowed)
            c, r = score_partition(items, outer_train, test, rows, bundle, fold, allowed=allowed)
            classes.extend(c)
            rankings.extend(r)
            chosen['Tier_A'].append(dict(selection_summary(bundle), fold=fold,
                train_users=len({x['user_key'] for x in outer_train}), test_users=len({x['user_key'] for x in test})))
        result['Tier_A'] = summarise(classes, rankings, vi_users)
        if protocol == 'primary_phase_A':
            errors.extend(dict(r, tier='Tier_A') for r in rankings)
        train_rows, val, test = temporal_split(rows)
        temporal = select_and_fit(items, train_rows, val, rows, allowed=allowed)
        c, r = score_partition(items, train_rows, test, rows, temporal, 0, allowed=allowed)
        result['Tier_B'] = summarise(c, r, vi_users)
        chosen['Tier_B'] = selection_summary(temporal)
        if protocol == 'primary_phase_A':
            errors.extend(dict(x, tier='Tier_B') for x in r)
            release_selection = temporal
        protocols[protocol], all_selections[protocol] = result, chosen
        logging.info('%s finished at %.1fs', protocol, time.perf_counter() - started)
    results = protocols['primary_phase_A']
    selections = all_selections['primary_phase_A']
    outer_train, test, unseen = leave_items_split(items, rows)
    fit_rows, val = validation_split(outer_train)
    allowed = primary - unseen
    selected = select_and_fit(items, fit_rows, val, rows, allowed=allowed)
    bundle = refit(items, outer_train, rows, selected, allowed=allowed)
    c, r = score_partition(items, outer_train, test, rows, bundle, 0, allowed=primary)
    results['Leave_items_out'] = summarise(c, r, vi_users)
    selections['Leave_items_out'] = dict(selection_summary(bundle), unseen_items=len(unseen),
        unseen_primary_items=len(primary & unseen), eligible_items=sum(i['group'] != 'stay' for i in items.values()))
    logging.info('Leave-items-out finished at %.1fs', time.perf_counter() - started)
    r2_rows = load_r2(items)
    for row in r2_rows:
        row['weight'] = r2_weight
    r2_result = evaluate_r2(items, rows, r2_rows, release_selection, r2_weight)
    release_allowed = primary | {r['item_key'] for r in r2_rows}
    fit_r2 = r2_rows if r2_weight > 0 else []
    released = refit(items, rows + fit_r2, rows + fit_r2, release_selection, include_baselines=False, allowed=release_allowed if fit_r2 else primary)
    released['export_graph'] = build_neighbors(items, rows)  # static graph must exclude app users
    history_counts = Counter(r['user_key'] for r in rows if r['label'] == 1)
    bins = Counter('0' if history_counts[u] == 0 else '1' if history_counts[u] == 1 else
                   '2' if history_counts[u] == 2 else '3-4' if history_counts[u] < 5 else '5+'
                   for u in languages)
    metrics = {'seed': 42, 'dataset': 'R1_plus_R2' if r2_rows else 'R1_only', 'data_audit': audit, 'tiers': results, 'selection': selections,
        'primary_protocol': 'phase_A_known_Google_stats_only',
        'secondary_mixed_source': {'status': 'SECONDARY ONLY: mixed-source shortcut remains; LOU corrected',
                                   'tiers': protocols['secondary_mixed_source'], 'selection': all_selections['secondary_mixed_source']},
        'leakage_diagnostics': review,
        'released_top10_coefficients': sorted([{'feature': f, 'coef': float(w)} for f, w in
                zip(FEATURE_ORDER, released['models']['LR'].coef_[0])], key=lambda row: -abs(row['coef']))[:10],
        'protocol': {'ranking_aggregation': 'macro-user (query mean within user)',
            'classification_aggregation': 'micro pairs, user-cluster bootstrap', 'bootstrap_resamples': 1000,
            'bootstrap_ci': 'percentile 95%; conditional on fixed folds and fitted models',
            'ties': 'dates: seeded permutation; score ties: seeded random order shared across models',
            'test_candidates': '1 positive + 99 unique unobserved same-city non-stay negatives',
            'classification_negatives_per_positive': 4, 'classification_threshold': 'max F1 on validation only',
            'release_selection': 'Phase-A Tier B validation only; final supervised refit on all eligible phase-A R1 pairs; all R1 contributes history/graph; no S1',
            'R2b': 'unavailable', 'prior_C': 'mean labelled review rating in training partition; m=20',
            'item_stats': 'Google snapshot minus own observed review; residual future-snapshot limitation',
            'profile_test_B': 'strict earlier training positives only; validation not added',
            'cooc': 'exact leave-user-out cosine counts/norms and top20 for every train/val/test pair and ItemKNN; global graph export only for independent app users',
            'source_control': 'Both supervised labels and negative candidates restricted to 428 non-stay place_id items with known Google rating/count; other items history/graph only',
            'validation_short_pool': 'Leave-items-out inner validation uses all unique available negatives when fewer than 99; counts recorded in selection. Main test protocols require exactly 99.',
            'unobserved_filter': 'exclude all known user/item interactions including neutral/future holds from negative pools'},
        'aggregated_data': {'positive_history_bins': {k: bins[k] for k in ['0', '1', '2', '3-4', '5+']},
                            'source_data_summary': data_summary},
        'S1_appendix': sanity_summary(items),
        'versions': {'python': platform.python_version(), 'numpy': np.__version__, 'scikit_learn': sklearn.__version__},
        'runtime_seconds': 0}
    metrics['tiers']['R2 (ng??i d?ng VivuGo)'] = {'all': r2_result}
    metrics['protocol']['R2b'] = {'weight': r2_weight, 'labelled_interactions': len(r2_rows), 'status': r2_result['status']}
    exported = export_model(items, released, metrics, dict(data_summary, pipeline_audit=audit,
                            primary_supervised_items=len(primary), supervised_positive_pairs=released['train_positive_pairs']))
    figures(metrics, released, data_summary)
    error_analysis(errors, items)
    notebook(metrics)
    metrics['runtime_seconds'] = time.perf_counter() - started
    write_json(REPORTS_DIR / 'metrics.json', metrics)
    # Execute the aggregate-only notebook and retain its actual outputs.
    import nbformat
    from nbclient import NotebookClient
    for name, directory in [('JUPYTER_RUNTIME_DIR', '.jupyter_runtime'), ('IPYTHONDIR', '.ipython'),
                            ('JUPYTER_CONFIG_DIR', '.jupyter')]:
        os.environ[name] = str(REPORTS_DIR / directory)
        (REPORTS_DIR / directory).mkdir(parents=True, exist_ok=True)
    nbpath = REPORTS_DIR.parent / 'notebooks' / 'VivuGo_Ranker_Report.ipynb'
    nb = nbformat.read(nbpath, as_version=4)
    NotebookClient(nb, timeout=60, kernel_name='python3',
                   resources={'metadata': {'path': str(nbpath.parent)}}).execute()
    nbformat.validate(nb)
    nbformat.write(nb, nbpath)
    metrics['runtime_seconds'] = time.perf_counter() - started
    write_json(REPORTS_DIR / 'metrics.json', metrics)
    write_markdown(metrics)
    update_readme(metrics)
    logging.info('RESULT %s', interpretation(metrics).replace('\n', ' '))
    logging.info('EXPORT %s; %d features; %d train pairs', exported['model_version'], len(exported['feature_order']), released['train_pairs'])
    logging.info('DONE %.1fs; all outputs generated', metrics['runtime_seconds'])
    return metrics


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('command', choices=['all'])
    parser.add_argument('--r2-weight', type=float, default=1.0)
    args = parser.parse_args()
    with threadpool_limits(limits=1):
        all_steps(args.r2_weight)


if __name__ == '__main__':
    main()
