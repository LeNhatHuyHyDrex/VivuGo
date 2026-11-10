import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_animate/flutter_animate.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:geolocator/geolocator.dart';
import 'package:go_router/go_router.dart';

import '../../core/analytics/interaction_logger.dart';
import '../../core/widgets/catalog_card.dart';
import '../../core/widgets/widgets.dart';
import '../../data/catalog.dart';
import 'explore_logic.dart';
import 'explore_widgets.dart';

enum _Layout { cards, tiles, map }

/// Explore tab (web `pages/Explore`): search, category, city, filters,
/// list ⇄ map, "Gần tôi", news teaser.
class ExploreScreen extends ConsumerStatefulWidget {
  const ExploreScreen({super.key, this.initialType, this.query, this.city});
  final String? initialType;
  final String? query;
  final String? city;

  @override
  ConsumerState<ExploreScreen> createState() => _ExploreScreenState();
}

class _ExploreScreenState extends ConsumerState<ExploreScreen> {
  late final TextEditingController _search =
      TextEditingController(text: widget.query ?? '');
  Timer? _debounce;
  late CatalogType? _type = parseCatalogType(widget.initialType);
  late String? _city = normalizeCity(widget.city);
  late String _q = (widget.query ?? '').trim();
  ExploreFilters _filters = const ExploreFilters();
  _Layout _layout = _Layout.cards;
  LatLng? _user;
  bool _locating = false;

  @override
  void didUpdateWidget(ExploreScreen old) {
    super.didUpdateWidget(old);
    if (old.initialType != widget.initialType ||
        old.city != widget.city ||
        old.query != widget.query) {
      setState(() {
        _type = parseCatalogType(widget.initialType);
        _city = normalizeCity(widget.city);
        _q = (widget.query ?? '').trim();
        _search.text = _q;
      });
    }
  }

  @override
  void dispose() {
    _debounce?.cancel();
    _search.dispose();
    super.dispose();
  }

  CatalogQuery get _query => CatalogQuery(
        sort: _filters.sort == ExploreSort.forYou ? 'for_you' : null,
        type: _type,
        city: _city,
        q: _q,
        bookableOnly: _filters.bookableOnly,
        accommodationType: (_type == null || _type == CatalogType.accommodation)
            ? _filters.accommodationType
            : null,
      );

  void _onQuery(String v) {
    _debounce?.cancel();
    _debounce = Timer(const Duration(milliseconds: 400), () {
      if (mounted) setState(() => _q = v.trim());
    });
  }

  void _submit(String v) {
    _debounce?.cancel();
    setState(() => _q = v.trim());
  }

  Future<void> _toggleNear() async {
    if (_user != null) {
      setState(() => _user = null);
      return;
    }
    setState(() => _locating = true);
    try {
      final p = await ref.read(locationFetcherProvider)();
      if (mounted) setState(() => _user = p);
    } on LocationFailure catch (e) {
      if (!mounted) return;
      showSnack(context, e.message, error: true);
      if (e.openSettings) {
        ScaffoldMessenger.of(context).showSnackBar(const SnackBar(
          content: Text('Mở cài đặt để cấp quyền vị trí?'),
          action: SnackBarAction(
              label: 'Mở', onPressed: Geolocator.openAppSettings),
        ));
      }
    } catch (_) {
      if (mounted) {
        showSnack(context, 'Không lấy được vị trí hiện tại.', error: true);
      }
    } finally {
      if (mounted) setState(() => _locating = false);
    }
  }

  Future<void> _openFilters() async {
    final r = await showExploreFilterSheet(context, _filters,
        showTypes: _type == null || _type == CatalogType.accommodation);
    if (r != null && mounted) setState(() => _filters = r);
  }

  void _reset() => setState(() {
        _type = null;
        _city = null;
        _q = '';
        _search.clear();
        _filters = const ExploreFilters();
        _user = null;
      });

  @override
  Widget build(BuildContext context) {
    final c = context.vc;
    final query = _query;
    final async = ref.watch(catalogPagedProvider(query));
    final cityChips = <({String label, String api})>[
      ...supportedCities,
      if (_city != null && !supportedCities.any((e) => e.api == _city))
        (label: _city!, api: _city!),
    ];

    return Scaffold(
      body: SafeArea(
        bottom: false,
        child: Column(children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(
                VSpace.gutter, VSpace.sm, VSpace.gutter, 0),
            child: Row(children: [
              Expanded(
                child: ExploreSearchField(
                  controller: _search,
                  hint: 'Tìm địa điểm, quán ăn, chỗ ở…',
                  onChanged: _onQuery,
                  onSubmitted: _submit,
                ),
              ),
              const SizedBox(width: 8),
              VIconButton(
                icon: Icons.tune_rounded,
                tooltip: 'Bộ lọc',
                size: 48,
                badge: _filters.activeCount,
                onPressed: _openFilters,
              ),
            ]),
          ),
          Padding(
            padding: const EdgeInsets.fromLTRB(
                VSpace.gutter, VSpace.sm, VSpace.gutter, VSpace.sm),
            child: CategorySegments(
                value: _type, onChanged: (t) => setState(() => _type = t)),
          ),
          ChipRow(children: [
            VChip(
              label: _locating ? 'Đang định vị…' : 'Gần tôi',
              icon: Icons.my_location_rounded,
              selected: _user != null,
              onTap: _locating ? null : _toggleNear,
            ),
            VChip(
                label: 'Mọi nơi',
                selected: _city == null,
                onTap: () => setState(() => _city = null)),
            for (final city in cityChips)
              VChip(
                  label: city.label,
                  selected: _city == city.api,
                  onTap: () => setState(() => _city = city.api)),
          ]),
          const SizedBox(height: VSpace.xs),
          Expanded(
            child: AsyncView<CatalogPaged>(
              value: async,
              onRetry: () => ref.invalidate(catalogPagedProvider(query)),
              loading: const SingleChildScrollView(
                  physics: NeverScrollableScrollPhysics(),
                  child: SkeletonList(count: 3)),
              data: (paged) {
                final items =
                    sortCatalog(paged.items, _filters.sort, near: _user);
                return Column(children: [
                  Padding(
                    padding: const EdgeInsets.fromLTRB(
                        VSpace.gutter, 0, VSpace.gutter, VSpace.xs),
                    child: Row(children: [
                      Expanded(
                        child: Text(
                          '${items.length}${paged.hasMore ? '+' : ''} kết quả${_user != null ? ' · gần bạn nhất' : ''}',
                          style: context.tt.labelMedium
                              ?.copyWith(color: c.textMuted),
                        ),
                      ),
                      _LayoutToggle(
                          value: _layout,
                          onChanged: (l) => setState(() => _layout = l)),
                    ]),
                  ),
                  Expanded(
                    child: _layout == _Layout.map
                        ? (items.isEmpty
                            ? _empty()
                            : ExploreMapView(items: items, user: _user))
                        : RefreshIndicator(
                            onRefresh: () async {
                              ref.invalidate(catalogPagedProvider(query));
                              await ref
                                  .read(catalogPagedProvider(query).future);
                            },
                            child: NotificationListener<ScrollNotification>(
                              onNotification: (n) => loadMoreOnScroll(
                                  n,
                                  ref
                                      .read(
                                          catalogPagedProvider(query).notifier)
                                      .loadMore),
                              child: _list(items, paged, query),
                            ),
                          ),
                  ),
                ]);
              },
            ),
          ),
        ]),
      ),
    );
  }

  Widget _empty() => EmptyView(
        icon: Icons.search_off_rounded,
        title: 'Không tìm thấy kết quả',
        message: 'Thử từ khóa khác hoặc bỏ bớt bộ lọc.',
        actionLabel: 'Xóa bộ lọc',
        onAction: _reset,
      );

  Widget _list(
      List<CatalogItem> items, CatalogPaged paged, CatalogQuery query) {
    if (items.isEmpty) {
      return LayoutBuilder(
        builder: (_, cons) => SingleChildScrollView(
          physics: const AlwaysScrollableScrollPhysics(),
          child: SizedBox(height: cons.maxHeight, child: _empty()),
        ),
      );
    }
    final wide =
        MediaQuery.sizeOf(context).width >= 600 && _layout == _Layout.cards;
    final rows = wide ? (items.length / 2).ceil() : items.length;

    Widget buildCard(CatalogItem item) {
      final dist = _user == null ? null : distanceTo(_user!, item);
      if (_layout == _Layout.tiles) {
        return CatalogTile(
          item: item,
          trailing: dist == null
              ? null
              : Padding(
                  padding: const EdgeInsets.only(left: 6),
                  child:
                      Text(formatDistance(dist), style: context.tt.labelSmall)),
        );
      }
      return Stack(children: [
        CatalogCard(item: item, imageHeight: 170),
        if (dist != null)
          Positioned(
              left: 10,
              top: 170 - 34,
              child: VBadge(formatDistance(dist),
                  icon: Icons.near_me_rounded, onImage: true)),
      ]);
    }

    Widget cardFor(CatalogItem item) => ImpressionTracker(
          entityType: item.type.api,
          entityId: item.id,
          surface: 'explore',
          city: item.city,
          position: items.indexOf(item),
          child: buildCard(item),
        );

    return ListView.separated(
      physics:
          const AlwaysScrollableScrollPhysics(parent: BouncingScrollPhysics()),
      padding: const EdgeInsets.only(bottom: VSpace.navClearance),
      itemCount: rows + 1,
      separatorBuilder: (_, __) => const SizedBox(height: VSpace.md),
      itemBuilder: (_, i) {
        if (i == rows) {
          return Column(children: [
            LoadMoreFooter(
                paged: paged,
                onLoadMore:
                    ref.read(catalogPagedProvider(query).notifier).loadMore),
            const _Footer(),
          ]);
        }
        Widget w;
        if (wide) {
          final a = items[i * 2];
          final b = i * 2 + 1 < items.length ? items[i * 2 + 1] : null;
          w = Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Expanded(child: cardFor(a)),
            const SizedBox(width: VSpace.md),
            Expanded(child: b == null ? const SizedBox.shrink() : cardFor(b)),
          ]);
        } else {
          w = cardFor(items[i]);
        }
        w = Padding(
            padding: const EdgeInsets.symmetric(horizontal: VSpace.gutter),
            child: w);
        return i < 6
            ? w
                .animate(delay: (50 * i).ms)
                .fadeIn(duration: 240.ms)
                .slideY(begin: .05)
            : w;
      },
    );
  }
}

class _Footer extends StatelessWidget {
  const _Footer();

  @override
  Widget build(BuildContext context) =>
      const Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        SizedBox(height: VSpace.sm),
        Padding(
            padding: EdgeInsets.symmetric(horizontal: VSpace.gutter),
            child: _AiCta()),
        ExploreNewsStrip(),
      ]);
}

class _AiCta extends StatelessWidget {
  const _AiCta();

  @override
  Widget build(BuildContext context) => VCard(
        gradient: VBrand.gradient,
        onTap: () => context.push('/planner'),
        child: Row(children: [
          const Icon(Icons.auto_awesome_rounded, color: VBrand.onPrimary),
          const SizedBox(width: 12),
          Expanded(
            child: Text('Để AI lên lịch trình từ những nơi bạn thích',
                style:
                    context.tt.titleSmall?.copyWith(color: VBrand.onPrimary)),
          ),
          const Icon(Icons.chevron_right_rounded, color: VBrand.onPrimary),
        ]),
      );
}

class _LayoutToggle extends StatelessWidget {
  const _LayoutToggle({required this.value, required this.onChanged});
  final _Layout value;
  final ValueChanged<_Layout> onChanged;

  @override
  Widget build(BuildContext context) {
    final c = context.vc;
    const items = <(_Layout, IconData, String)>[
      (_Layout.cards, Icons.view_agenda_outlined, 'Thẻ'),
      (_Layout.tiles, Icons.view_list_rounded, 'Danh sách'),
      (_Layout.map, Icons.map_outlined, 'Bản đồ'),
    ];
    return Row(mainAxisSize: MainAxisSize.min, children: [
      for (final e in items)
        IconButton(
          tooltip: e.$3,
          visualDensity: VisualDensity.compact,
          constraints: const BoxConstraints(minWidth: 44, minHeight: 44),
          icon: Icon(e.$2, color: value == e.$1 ? c.primaryText : c.textMuted),
          style: IconButton.styleFrom(
              backgroundColor: value == e.$1 ? c.primarySoft : null),
          onPressed: () => onChanged(e.$1),
        ),
    ]);
  }
}
