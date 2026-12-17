import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/widgets/catalog_card.dart';
import '../../core/widgets/widgets.dart';
import '../../data/catalog.dart';
import 'explore_logic.dart';

/// Rounded search input with a clear button (shared by Explore and Stays).
class ExploreSearchField extends StatelessWidget {
  const ExploreSearchField({
    super.key,
    required this.controller,
    required this.hint,
    required this.onChanged,
    this.onSubmitted,
  });

  final TextEditingController controller;
  final String hint;
  final ValueChanged<String> onChanged;
  final ValueChanged<String>? onSubmitted;

  @override
  Widget build(BuildContext context) {
    final c = context.vc;
    return TextField(
      controller: controller,
      onChanged: onChanged,
      onSubmitted: onSubmitted,
      textInputAction: TextInputAction.search,
      decoration: InputDecoration(
        hintText: hint,
        prefixIcon: Icon(Icons.search_rounded, color: c.textMuted),
        suffixIcon: ValueListenableBuilder<TextEditingValue>(
          valueListenable: controller,
          builder: (_, v, __) => v.text.isEmpty
              ? const SizedBox.shrink()
              : IconButton(
                  tooltip: 'Xóa',
                  icon: const Icon(Icons.close_rounded),
                  onPressed: () {
                    controller.clear();
                    onChanged('');
                    onSubmitted?.call('');
                  },
                ),
        ),
      ),
    );
  }
}

/// Category segmented control: Tất cả / Địa điểm / Ăn uống / Lưu trú.
class CategorySegments extends StatelessWidget {
  const CategorySegments(
      {super.key, required this.value, required this.onChanged});
  final CatalogType? value;
  final ValueChanged<CatalogType?> onChanged;

  @override
  Widget build(BuildContext context) {
    final c = context.vc;
    final entries = <(CatalogType?, String)>[
      (null, 'Tất cả'),
      for (final t in CatalogType.values) (t, t.label),
    ];
    return Container(
      height: 42,
      padding: const EdgeInsets.all(4),
      decoration: BoxDecoration(
          color: c.surface2, borderRadius: BorderRadius.circular(VRadius.pill)),
      child: Row(children: [
        for (final e in entries)
          Expanded(
            child: Semantics(
              button: true,
              selected: value == e.$1,
              label: e.$2,
              child: GestureDetector(
                behavior: HitTestBehavior.opaque,
                onTap: () {
                  HapticFeedback.selectionClick();
                  onChanged(e.$1);
                },
                child: AnimatedContainer(
                  duration: const Duration(milliseconds: 200),
                  curve: Curves.easeOut,
                  alignment: Alignment.center,
                  decoration: BoxDecoration(
                    gradient: value == e.$1 ? VBrand.gradient : null,
                    borderRadius: BorderRadius.circular(VRadius.pill),
                  ),
                  child: Text(
                    e.$2,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: context.tt.labelMedium?.copyWith(
                      color: value == e.$1 ? VBrand.onPrimary : c.textMuted,
                      fontWeight:
                          value == e.$1 ? FontWeight.w800 : FontWeight.w600,
                    ),
                  ),
                ),
              ),
            ),
          ),
      ]),
    );
  }
}

/// Filters edited in the bottom sheet.
@immutable
class ExploreFilters {
  const ExploreFilters(
      {this.sort = ExploreSort.relevance,
      this.bookableOnly = false,
      this.accommodationType});
  final ExploreSort sort;
  final bool bookableOnly;
  final String? accommodationType;

  int get activeCount =>
      (sort != ExploreSort.relevance ? 1 : 0) +
      (bookableOnly ? 1 : 0) +
      (accommodationType != null ? 1 : 0);

  ExploreFilters copyWith(
          {ExploreSort? sort,
          bool? bookableOnly,
          String? accommodationType,
          bool clearType = false}) =>
      ExploreFilters(
        sort: sort ?? this.sort,
        bookableOnly: bookableOnly ?? this.bookableOnly,
        accommodationType:
            clearType ? null : (accommodationType ?? this.accommodationType),
      );
}

Future<ExploreFilters?> showExploreFilterSheet(
        BuildContext context, ExploreFilters initial,
        {required bool showTypes}) =>
    showModalBottomSheet<ExploreFilters>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      showDragHandle: true,
      builder: (_) => _FilterSheet(initial: initial, showTypes: showTypes),
    );

class _FilterSheet extends StatefulWidget {
  const _FilterSheet({required this.initial, required this.showTypes});
  final ExploreFilters initial;
  final bool showTypes;

  @override
  State<_FilterSheet> createState() => _FilterSheetState();
}

class _FilterSheetState extends State<_FilterSheet> {
  late ExploreFilters _f = widget.initial;

  @override
  Widget build(BuildContext context) => SingleChildScrollView(
        padding: const EdgeInsets.fromLTRB(
            VSpace.gutter, 0, VSpace.gutter, VSpace.lg),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text('Bộ lọc', style: context.tt.titleLarge),
          const SizedBox(height: VSpace.md),
          Text('Sắp xếp theo', style: context.tt.titleSmall),
          const SizedBox(height: VSpace.xs),
          Wrap(spacing: 8, runSpacing: 8, children: [
            for (final s in ExploreSort.values)
              VChip(
                  label: s.label,
                  selected: _f.sort == s,
                  onTap: () => setState(() => _f = _f.copyWith(sort: s))),
          ]),
          const SizedBox(height: VSpace.md),
          SwitchListTile.adaptive(
            contentPadding: EdgeInsets.zero,
            title: Text('Chỉ nơi đặt được trên VivuGo',
                style: context.tt.titleSmall),
            subtitle: Text('Ẩn kết quả chỉ để tham khảo.',
                style: context.tt.bodySmall),
            value: _f.bookableOnly,
            onChanged: (v) => setState(() => _f = _f.copyWith(bookableOnly: v)),
          ),
          if (widget.showTypes) ...[
            const SizedBox(height: VSpace.xs),
            Text('Loại hình lưu trú', style: context.tt.titleSmall),
            const SizedBox(height: VSpace.xs),
            Wrap(spacing: 8, runSpacing: 8, children: [
              VChip(
                  label: 'Tất cả',
                  selected: _f.accommodationType == null,
                  onTap: () =>
                      setState(() => _f = _f.copyWith(clearType: true))),
              for (final e in accommodationTypeLabels.entries)
                VChip(
                    label: e.value,
                    selected: _f.accommodationType == e.key,
                    onTap: () => setState(
                        () => _f = _f.copyWith(accommodationType: e.key))),
            ]),
          ],
          const SizedBox(height: VSpace.lg),
          Row(children: [
            Expanded(
              child: VButton(
                label: 'Đặt lại',
                variant: VButtonVariant.outline,
                onPressed: () => setState(() => _f = const ExploreFilters()),
              ),
            ),
            const SizedBox(width: 12),
            Expanded(
                flex: 2,
                child: VButton(
                    label: 'Áp dụng',
                    onPressed: () => Navigator.pop(context, _f))),
          ]),
        ]),
      );
}

/// "Tin tức & Cảm hứng" teaser (web `ExploreNewsSection`); hidden when empty.
class ExploreNewsStrip extends ConsumerWidget {
  const ExploreNewsStrip({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final news =
        ref.watch(exploreNewsProvider).valueOrNull ?? const <NewsTeaser>[];
    if (news.isEmpty) return const SizedBox.shrink();
    return Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      SectionHeader(
        title: 'Tin tức & Cảm hứng',
        subtitle: 'Xu hướng và mẹo du lịch mới nhất',
        onAction: () => context.push('/news'),
      ),
      SingleChildScrollView(
        scrollDirection: Axis.horizontal,
        padding: const EdgeInsets.symmetric(horizontal: VSpace.gutter),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            for (var i = 0; i < news.length; i++)
              Padding(
                padding: EdgeInsets.only(right: i == news.length - 1 ? 0 : 12),
                child: SizedBox(
                  width: 250,
                  child: VCard(
                    padding: EdgeInsets.zero,
                    shadow: false,
                    onTap: () => context.push('/news/${news[i].id}'),
                    child: Column(
                        mainAxisSize: MainAxisSize.min,
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          NetImage(news[i].image,
                              height: 110,
                              width: double.infinity,
                              placeholderIcon: Icons.newspaper_rounded,
                              showPlaceholderLabel: false),
                          Padding(
                            padding: const EdgeInsets.all(12),
                            child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  if (news[i].category != null)
                                    Text(news[i].category!,
                                        style: context.tt.labelSmall?.copyWith(
                                            color: context.vc.primaryText)),
                                  const SizedBox(height: 2),
                                  Text(news[i].title,
                                      maxLines: 2,
                                      overflow: TextOverflow.ellipsis,
                                      style: context.tt.titleSmall),
                                ]),
                          ),
                        ]),
                  ),
                ),
              ),
          ],
        ),
      ),
    ]);
  }
}

/// Map pin colour per catalog type.
Color markerColor(CatalogType t) => switch (t) {
      CatalogType.place => VBrand.primaryDeep,
      CatalogType.restaurant => VBrand.accent,
      CatalogType.accommodation => const Color(0xFF6366F1),
    };

/// Map view: markers by type + a swipeable card carousel synced with the map.
/// Swipe a card down to dismiss it, tap it to open the detail.
class ExploreMapView extends StatefulWidget {
  const ExploreMapView({super.key, required this.items, this.user});
  final List<CatalogItem> items;
  final LatLng? user;

  @override
  State<ExploreMapView> createState() => _ExploreMapViewState();
}

class _ExploreMapViewState extends State<ExploreMapView> {
  final _map = MapController();
  final _pages = PageController(viewportFraction: 0.9);
  int? _selected;

  List<CatalogItem> get _mappable =>
      widget.items.where((i) => i.hasCoords).toList();

  @override
  void dispose() {
    _pages.dispose();
    _map.dispose();
    super.dispose();
  }

  void _select(int index, {bool animatePage = true}) {
    final item = _mappable[index];
    setState(() => _selected = index);
    try {
      _map.move(LatLng(item.lat!, item.lng!), 15);
    } catch (_) {
      // Map not attached yet (first frame) — selection still works.
    }
    if (animatePage && _pages.hasClients) {
      _pages.animateToPage(index,
          duration: const Duration(milliseconds: 280), curve: Curves.easeOut);
    }
  }

  @override
  void didUpdateWidget(ExploreMapView old) {
    super.didUpdateWidget(old);
    if (old.items != widget.items) _selected = null;
  }

  @override
  Widget build(BuildContext context) {
    final points = _mappable;
    if (points.isEmpty) {
      return const EmptyView(
        icon: Icons.map_outlined,
        title: 'Chưa có vị trí để hiển thị',
        message: 'Các kết quả hiện tại chưa có tọa độ trên bản đồ.',
      );
    }
    final c = context.vc;
    final selected = _selected;
    final bottomClearance =
        VSpace.navClearance + MediaQuery.paddingOf(context).bottom;
    final cardHeight =
        (100 + MediaQuery.textScalerOf(context).scale(14) * 5.0)
            .clamp(164.0, 260.0);
    return Stack(children: [
      Positioned.fill(
        child: VMap(
          key: ValueKey(Object.hashAll(points.map((e) => e.id))),
          controller: _map,
          userLocation: widget.user,
          attributionBottomPadding: bottomClearance,
          onTap: () => setState(() => _selected = null),
          markers: [
            for (var i = 0; i < points.length; i++)
              VMapMarker(
                id: points[i].id,
                point: LatLng(points[i].lat!, points[i].lng!),
                icon: points[i].type.icon,
                color: markerColor(points[i].type),
                selected: selected == i,
                onTap: () => _select(i),
              ),
          ],
        ),
      ),
      Positioned(
        left: VSpace.gutter,
        top: VSpace.sm,
        child: DecoratedBox(
          decoration: BoxDecoration(
              color: c.glass,
              borderRadius: BorderRadius.circular(VRadius.pill),
              border: Border.all(color: c.border)),
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
            child: Row(mainAxisSize: MainAxisSize.min, children: [
              for (final t in CatalogType.values) ...[
                Container(
                    width: 10,
                    height: 10,
                    decoration: BoxDecoration(
                        color: markerColor(t), shape: BoxShape.circle)),
                const SizedBox(width: 4),
                Text(t.label, style: context.tt.labelSmall),
                const SizedBox(width: 8),
              ],
            ]),
          ),
        ),
      ),
      if (selected != null)
        Positioned(
          left: 0,
          right: 0,
          bottom: bottomClearance,
          height: cardHeight,
          child: GestureDetector(
            onVerticalDragEnd: (d) {
              if ((d.primaryVelocity ?? 0) > 200) {
                setState(() => _selected = null);
              }
            },
            child: PageView.builder(
              controller: _pages,
              itemCount: points.length,
              onPageChanged: (i) => _select(i, animatePage: false),
              itemBuilder: (_, i) => Padding(
                padding: const EdgeInsets.symmetric(horizontal: 6),
                child: Align(
                  alignment: Alignment.bottomCenter,
                  child: SingleChildScrollView(
                    child: CatalogTile(
                      item: points[i],
                      trailing: widget.user == null
                          ? null
                          : Padding(
                              padding: const EdgeInsets.only(left: 6),
                              child: Text(
                                  formatDistance(
                                      distanceTo(widget.user!, points[i]) ?? 0),
                                  style: context.tt.labelSmall),
                            ),
                    ),
                  ),
                ),
              ),
            ),
          ),
        ),
    ]);
  }
}

/// Triggers [CatalogPager.loadMore] when a scrollable gets close to its end.
bool loadMoreOnScroll(ScrollNotification n, VoidCallback loadMore) {
  if (n.depth == 0 && n.metrics.extentAfter < 600) loadMore();
  return false;
}

/// End-of-list row for paged catalog lists: spinner, retry on error, or "Xem thêm".
class LoadMoreFooter extends StatelessWidget {
  const LoadMoreFooter(
      {super.key, required this.paged, required this.onLoadMore});
  final CatalogPaged paged;
  final VoidCallback onLoadMore;

  @override
  Widget build(BuildContext context) {
    if (!paged.hasMore) return const SizedBox.shrink();
    return Padding(
      padding: const EdgeInsets.symmetric(
          horizontal: VSpace.gutter, vertical: VSpace.sm),
      child: Column(mainAxisSize: MainAxisSize.min, children: [
        if (paged.loadMoreError != null) ...[
          Text('Không tải thêm được. Kiểm tra kết nối rồi thử lại.',
              textAlign: TextAlign.center, style: context.tt.bodySmall),
          const SizedBox(height: VSpace.xs),
        ],
        VButton(
          label: paged.loadMoreError != null ? 'Thử lại' : 'Xem thêm',
          variant: VButtonVariant.secondary,
          compact: true,
          loading: paged.loadingMore,
          onPressed: onLoadMore,
        ),
      ]),
    );
  }
}
