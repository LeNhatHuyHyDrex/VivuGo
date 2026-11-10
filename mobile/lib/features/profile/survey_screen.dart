import 'dart:math';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/analytics/interaction_logger.dart';
import '../../core/providers.dart';
import '../../core/widgets/widgets.dart';
import '../../data/catalog.dart';
import 'profile_repository.dart';

typedef _Opt = ({String id, String label});

const List<_Opt> _surveyStyles = [
  (id: 'BEACH', label: 'Biển & nắng'),
  (id: 'FOOD', label: 'Ẩm thực'),
  (id: 'CULTURE', label: 'Văn hoá'),
  (id: 'NATURE', label: 'Thiên nhiên'),
  (id: 'ADVENTURE', label: 'Khám phá mạo hiểm'),
  (id: 'RELAX', label: 'Thư giãn'),
  (id: 'NIGHTLIFE', label: 'Cuộc sống về đêm'),
  (id: 'SHOPPING', label: 'Mua sắm'),
];

const List<_Opt> _surveyBudget = [
  (id: 'BUDGET', label: 'Tiết kiệm'),
  (id: 'MID', label: 'Vừa phải'),
  (id: 'LUXURY', label: 'Thoải mái'),
];

const int surveyDeckSize = 24;

/// 12 places + 8 restaurants + 4 stays (topped up from the other categories
/// when a category is short), de-duplicated and shuffled.
List<CatalogItem> buildSurveyDeck(List<CatalogItem> all, Random random,
    {int size = surveyDeckSize}) {
  final seen = <String>{};
  final unique = [
    for (final item in all)
      if (seen.add(item.id)) item
  ];
  List<CatalogItem> pool(CatalogType t) {
    final items = unique.where((i) => i.type == t).toList()..shuffle(random);
    // Prefer items with a photo so the card is judgeable.
    items.sort((a, b) =>
        (a.coverUrl.isEmpty ? 1 : 0).compareTo(b.coverUrl.isEmpty ? 1 : 0));
    return items;
  }

  const mix = [
    (CatalogType.place, 12),
    (CatalogType.restaurant, 8),
    (CatalogType.accommodation, 4),
  ];
  final picked = <CatalogItem>[];
  final leftovers = <CatalogItem>[];
  for (final (type, count) in mix) {
    final items = pool(type);
    picked.addAll(items.take(count));
    leftovers.addAll(items.skip(count));
  }
  if (picked.length < size) {
    leftovers.shuffle(random);
    picked.addAll(leftovers.take(size - picked.length));
  }
  picked.shuffle(random);
  return picked.take(size).toList();
}

String _ratingSource(CatalogItem item) {
  switch (item.sourceKind) {
    case 'GOOGLE_PLACES':
      return 'Google Maps';
    case 'VIVUGO':
      return 'VivuGo';
    default:
      return 'nguồn dữ liệu bên ngoài';
  }
}

/// "Khảo sát sở thích": confirm styles + budget, then like / dislike 24 real
/// catalog items. Choices are logged as `survey_like` / `survey_dislike`.
class SurveyScreen extends ConsumerWidget {
  const SurveyScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final signedIn =
        ref.watch(sessionProvider.select((s) => s.isAuthenticated));
    if (!signedIn) {
      return const Scaffold(
        appBar: VAppBar(title: 'Khảo sát sở thích'),
        body: SignInRequired(from: '/survey'),
      );
    }
    return Scaffold(
      appBar: const VAppBar(title: 'Khảo sát sở thích'),
      body: AsyncView<TravelPreferences>(
        value: ref.watch(preferencesProvider),
        onRetry: () => ref.invalidate(preferencesProvider),
        data: (prefs) => _SurveyFlow(initial: prefs),
      ),
    );
  }
}

class _SurveyFlow extends ConsumerStatefulWidget {
  const _SurveyFlow({required this.initial});
  final TravelPreferences initial;

  @override
  ConsumerState<_SurveyFlow> createState() => _SurveyFlowState();
}

class _SurveyFlowState extends ConsumerState<_SurveyFlow> {
  late final Set<String> _styles = {...widget.initial.travelStyles};
  late String? _budget = widget.initial.budgetLevel;
  String _city = '';
  int _step = 0; // 0 prefs, 1 deck, 2 done
  bool _saving = false;
  bool _loading = false;
  String? _error;
  List<CatalogItem> _deck = const [];
  int _index = 0;
  int _liked = 0, _disliked = 0, _skipped = 0;

  Future<void> _savePreferences() async {
    setState(() {
      _saving = true;
      _error = null;
    });
    try {
      await ref.read(profileRepositoryProvider).savePreferences(
            travelStyles: _styles.toList(),
            budgetLevel: _budget,
            dietary: widget.initial.dietary,
            preferredTransport: widget.initial.preferredTransport,
          );
      ref.invalidate(preferencesProvider);
    } catch (e) {
      if (mounted) {
        setState(() {
          _saving = false;
          _error = errorMessage(e);
        });
      }
      return;
    }
    if (!mounted) return;
    setState(() => _saving = false);
    await _startDeck();
  }

  Future<void> _startDeck() async {
    setState(() {
      _step = 1;
      _loading = true;
      _error = null;
    });
    try {
      final repo = ref.read(catalogRepositoryProvider);
      final cities =
          _city.isEmpty ? [for (final c in supportedCities) c.api] : [_city];
      final all = <CatalogItem>[];
      for (final type in CatalogType.values) {
        final pages = await Future.wait([
          for (final city in cities)
            repo
                .list(CatalogQuery(type: type, city: city, limit: 40))
                .catchError((_) => <CatalogItem>[]),
        ]);
        for (final p in pages) {
          all.addAll(p);
        }
      }
      final deck = buildSurveyDeck(all, Random());
      if (!mounted) return;
      setState(() {
        _deck = deck;
        _index = 0;
        _liked = _disliked = _skipped = 0;
        _loading = false;
        if (deck.isEmpty) {
          _error = 'Chưa có địa điểm nào để khảo sát. Vui lòng thử lại sau.';
        }
      });
    } catch (e) {
      if (mounted) {
        setState(() {
          _loading = false;
          _error = errorMessage(e);
        });
      }
    }
  }

  void _answer(String choice) {
    final item = _deck[_index];
    final logger = ref.read(interactionLoggerProvider);
    if (choice != 'skip') {
      logger.log(
        entityType: item.type.api,
        entityId: item.id,
        event: choice == 'like' ? 'survey_like' : 'survey_dislike',
        surface: 'survey',
        context: {
          if (item.city.isNotEmpty) 'city': item.city,
          'position': _index,
        },
      );
    }
    setState(() {
      switch (choice) {
        case 'like':
          _liked++;
        case 'dislike':
          _disliked++;
        default:
          _skipped++;
      }
      if (_index + 1 >= _deck.length) {
        _step = 2;
      } else {
        _index++;
      }
    });
    if (_step == 2) logger.flush();
  }

  Widget _chips(List<_Opt> options, bool Function(String) selected,
      void Function(String) onTap) {
    return Wrap(spacing: 8, runSpacing: 10, children: [
      for (final o in options)
        FilterChip(
          label: Text(o.label),
          selected: selected(o.id),
          onSelected: (_) => onTap(o.id),
        ),
    ]);
  }

  Widget _prefsStep(BuildContext context) {
    final c = context.vc;
    return Column(children: [
      Expanded(
        child: SingleChildScrollView(
          padding: const EdgeInsets.all(VSpace.gutter + 4),
          child:
              Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            _PrivacyNote(color: c.textMuted),
            const SizedBox(height: VSpace.md),
            Text('Bước 1/2 · Phong cách và ngân sách',
                style: context.tt.labelMedium?.copyWith(color: c.primaryText)),
            const SizedBox(height: VSpace.sm),
            Text('Bạn thích kiểu chuyến đi nào? (chọn nhiều)',
                style: context.tt.titleMedium),
            const SizedBox(height: VSpace.sm),
            _chips(
                _surveyStyles,
                _styles.contains,
                (id) => setState(() => _styles.contains(id)
                    ? _styles.remove(id)
                    : _styles.add(id))),
            const SizedBox(height: VSpace.lg),
            Text('Mức chi tiêu mong muốn?', style: context.tt.titleMedium),
            const SizedBox(height: VSpace.sm),
            _chips(_surveyBudget, (id) => _budget == id,
                (id) => setState(() => _budget = _budget == id ? null : id)),
            const SizedBox(height: VSpace.lg),
            Text('Bạn muốn xem địa điểm ở đâu?', style: context.tt.titleMedium),
            const SizedBox(height: VSpace.sm),
            Wrap(spacing: 8, runSpacing: 10, children: [
              ChoiceChip(
                  label: const Text('Cả ba thành phố'),
                  selected: _city.isEmpty,
                  onSelected: (_) => setState(() => _city = '')),
              for (final city in supportedCities)
                ChoiceChip(
                    label: Text(city.label),
                    selected: _city == city.api,
                    onSelected: (_) => setState(() => _city = city.api)),
            ]),
            if (_error != null) ...[
              const SizedBox(height: VSpace.md),
              Text(_error!,
                  style: context.tt.bodySmall?.copyWith(color: VBrand.danger)),
            ],
          ]),
        ),
      ),
      BottomActionBar(
        child: Row(children: [
          Expanded(
            child: VButton(
              label: 'Bỏ qua bước này',
              expand: true,
              variant: VButtonVariant.outline,
              onPressed: _saving ? null : _startDeck,
            ),
          ),
          const SizedBox(width: VSpace.sm),
          Expanded(
            flex: 2,
            child: VButton(
              label: 'Lưu và tiếp tục',
              expand: true,
              loading: _saving,
              onPressed: _savePreferences,
            ),
          ),
        ]),
      ),
    ]);
  }

  Widget _deckStep(BuildContext context) {
    final c = context.vc;
    if (_loading) {
      return const Center(child: CircularProgressIndicator());
    }
    if (_deck.isEmpty) {
      return Center(
        child: Padding(
          padding: const EdgeInsets.all(VSpace.gutter),
          child: Column(mainAxisSize: MainAxisSize.min, children: [
            Text(_error ?? 'Không tải được danh sách địa điểm.',
                textAlign: TextAlign.center),
            const SizedBox(height: VSpace.md),
            VButton(label: 'Thử lại', onPressed: _startDeck),
          ]),
        ),
      );
    }
    final item = _deck[_index];
    final ratingText = item.rating == null
        ? 'Chưa có đánh giá'
        : '★ ${item.rating!.toStringAsFixed(1)}'
            '${item.reviewCount != null && item.reviewCount! > 0 ? ' (${item.reviewCount} đánh giá)' : ''}'
            ' · theo ${_ratingSource(item)}';
    return Column(children: [
      Padding(
        padding: const EdgeInsets.fromLTRB(
            VSpace.gutter + 4, VSpace.xs, VSpace.gutter + 4, 0),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text('Bước 2/2 · Bạn có quan tâm không?',
              style: context.tt.labelMedium?.copyWith(color: c.primaryText)),
          const SizedBox(height: 6),
          Row(children: [
            Expanded(
              child: ClipRRect(
                borderRadius: BorderRadius.circular(3),
                child: LinearProgressIndicator(
                  key: const Key('survey-progress'),
                  value: _index / _deck.length,
                  minHeight: 6,
                  backgroundColor: c.border,
                  color: VBrand.primary,
                ),
              ),
            ),
            const SizedBox(width: 10),
            Text('${_index + 1} / ${_deck.length}',
                style: context.tt.labelSmall),
          ]),
        ]),
      ),
      Expanded(
        child: SingleChildScrollView(
          padding: const EdgeInsets.all(VSpace.gutter + 4),
          child: VCard(
            padding: EdgeInsets.zero,
            child:
                Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              NetImage(item.coverUrl,
                  height: 240,
                  width: double.infinity,
                  placeholderIcon: item.type.icon),
              Padding(
                padding: const EdgeInsets.all(VSpace.md),
                child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(item.name, style: context.tt.titleLarge),
                      const SizedBox(height: 6),
                      Text(
                          '${item.type.label} · ${item.city.isEmpty ? 'Chưa rõ thành phố' : item.city}',
                          style: context.tt.bodyMedium
                              ?.copyWith(color: c.textMuted)),
                      const SizedBox(height: 4),
                      Text(ratingText,
                          style: context.tt.bodyMedium
                              ?.copyWith(color: c.textMuted)),
                    ]),
              ),
            ]),
          ),
        ),
      ),
      BottomActionBar(
        child: Row(children: [
          Expanded(
            child: VButton(
              label: 'Không quan tâm',
              expand: true,
              variant: VButtonVariant.outline,
              onPressed: () => _answer('dislike'),
            ),
          ),
          const SizedBox(width: VSpace.xs),
          Expanded(
            child: VButton(
              label: 'Bỏ qua',
              expand: true,
              variant: VButtonVariant.outline,
              onPressed: () => _answer('skip'),
            ),
          ),
          const SizedBox(width: VSpace.xs),
          Expanded(
            child: VButton(
              label: 'Quan tâm',
              expand: true,
              onPressed: () => _answer('like'),
            ),
          ),
        ]),
      ),
    ]);
  }

  Widget _doneStep(BuildContext context) => Center(
        child: Padding(
          padding: const EdgeInsets.all(VSpace.gutter + 4),
          child: Column(mainAxisSize: MainAxisSize.min, children: [
            const Icon(Icons.favorite_rounded, size: 56, color: VBrand.primary),
            const SizedBox(height: VSpace.md),
            Text('Cảm ơn bạn!', style: context.tt.headlineSmall),
            const SizedBox(height: VSpace.xs),
            const Text('Cảm ơn bạn — dữ liệu giúp VivuGo gợi ý chính xác hơn.',
                textAlign: TextAlign.center),
            const SizedBox(height: VSpace.xs),
            Text(
                'Quan tâm $_liked · Không quan tâm $_disliked · Bỏ qua $_skipped',
                style: context.tt.bodySmall
                    ?.copyWith(color: context.vc.textMuted)),
            const SizedBox(height: VSpace.lg),
            VButton(
              label: 'Xong',
              onPressed: () {
                if (context.canPop()) {
                  context.pop();
                } else {
                  context.go('/home');
                }
              },
            ),
          ]),
        ),
      );

  @override
  Widget build(BuildContext context) => switch (_step) {
        0 => _prefsStep(context),
        1 => _deckStep(context),
        _ => _doneStep(context),
      };
}

class _PrivacyNote extends StatelessWidget {
  const _PrivacyNote({required this.color});
  final Color color;

  @override
  Widget build(BuildContext context) => Text(
        'VivuGo dùng câu trả lời của bạn (sở thích, ngân sách và các địa điểm '
        'bạn quan tâm hoặc không) để gợi ý chính xác hơn và để đánh giá chất '
        'lượng gợi ý. Dữ liệu gắn với tài khoản của bạn; bạn có thể bỏ qua '
        'bất kỳ câu nào.',
        style: context.tt.bodySmall?.copyWith(color: color),
      );
}
