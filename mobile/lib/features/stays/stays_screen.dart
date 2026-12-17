import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_animate/flutter_animate.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../core/analytics/interaction_logger.dart';
import '../../core/api/json.dart';
import '../../core/widgets/catalog_card.dart';
import '../../core/widgets/widgets.dart';
import '../../data/catalog.dart';
import '../explore/explore_logic.dart';
import '../explore/explore_widgets.dart';

/// Stays search (web `pages/Stays`): name + city, bookable-only switch,
/// accommodation type chips, price/rating sort, honesty notice.
class StaysScreen extends ConsumerStatefulWidget {
  const StaysScreen({super.key, this.city, this.query});
  final String? city;
  final String? query;

  @override
  ConsumerState<StaysScreen> createState() => _StaysScreenState();
}

class _StaysScreenState extends ConsumerState<StaysScreen> {
  late final TextEditingController _search =
      TextEditingController(text: widget.query ?? '');
  Timer? _debounce;
  late String _q = (widget.query ?? '').trim();
  late String? _city = normalizeCity(widget.city);
  String? _type;
  bool _bookableOnly = false;
  ExploreSort _sort = ExploreSort.relevance;

  @override
  void dispose() {
    _debounce?.cancel();
    _search.dispose();
    super.dispose();
  }

  CatalogQuery get _query => CatalogQuery(
        sort: _sort == ExploreSort.forYou ? 'for_you' : null,
        type: CatalogType.accommodation,
        city: _city,
        q: _q,
        accommodationType: _type,
        bookableOnly: _bookableOnly,
      );

  void _onQuery(String v) {
    _debounce?.cancel();
    _debounce = Timer(const Duration(milliseconds: 400), () {
      if (mounted) setState(() => _q = v.trim());
    });
  }

  Future<void> _pickSort() async {
    FocusManager.instance.primaryFocus?.unfocus();
    final r = await showModalBottomSheet<ExploreSort>(
      context: context,
      showDragHandle: true,
      useSafeArea: true,
      builder: (ctx) => Padding(
        padding: const EdgeInsets.fromLTRB(
            VSpace.gutter, 0, VSpace.gutter, VSpace.lg),
        child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text('Sắp xếp', style: context.tt.titleLarge),
              const SizedBox(height: VSpace.sm),
              Wrap(spacing: 8, runSpacing: 8, children: [
                for (final s in ExploreSort.values)
                  VChip(
                      label: s.label,
                      selected: s == _sort,
                      onTap: () => Navigator.pop(ctx, s)),
              ]),
            ]),
      ),
    );
    if (r != null && mounted) setState(() => _sort = r);
  }

  Widget _tracked(CatalogItem item, int i) => ImpressionTracker(
        entityType: item.type.api,
        entityId: item.id,
        surface: 'stays',
        city: item.city,
        position: i,
        child: StayCard(item: item),
      );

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
      appBar: const VAppBar(title: 'Lưu trú'),
      body: RefreshIndicator(
        onRefresh: () async {
          ref.invalidate(catalogPagedProvider(query));
          await ref.read(catalogPagedProvider(query).future);
        },
        child: NotificationListener<ScrollNotification>(
          onNotification: (n) => loadMoreOnScroll(
              n, ref.read(catalogPagedProvider(query).notifier).loadMore),
          child: ListView(
            physics: const AlwaysScrollableScrollPhysics(
                parent: BouncingScrollPhysics()),
            padding: EdgeInsets.only(
                bottom: VSpace.xl + MediaQuery.paddingOf(context).bottom),
            children: [
              Padding(
                padding: const EdgeInsets.fromLTRB(
                    VSpace.gutter, 0, VSpace.gutter, VSpace.sm),
                child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text('Tìm chỗ ở cho chuyến đi',
                          style: context.tt.headlineSmall),
                      const SizedBox(height: 4),
                      Text(
                          'Khách sạn, homestay, villa, resort… Nơi đặt được trực tiếp trên VivuGo do đối tác xác thực.',
                          style: context.tt.bodySmall),
                      const SizedBox(height: VSpace.md),
                      ExploreSearchField(
                        controller: _search,
                        hint: 'Tên chỗ ở, địa điểm…',
                        onChanged: _onQuery,
                        onSubmitted: (v) {
                          _debounce?.cancel();
                          setState(() => _q = v.trim());
                        },
                      ),
                    ]),
              ),
              ChipRow(children: [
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
              ChipRow(children: [
                VChip(
                    label: 'Tất cả loại',
                    selected: _type == null,
                    onTap: () => setState(() => _type = null)),
                for (final e in accommodationTypeLabels.entries)
                  VChip(
                      label: e.value,
                      selected: _type == e.key,
                      onTap: () => setState(() => _type = e.key)),
              ]),
              Padding(
                padding: const EdgeInsets.symmetric(horizontal: VSpace.gutter),
                child: SwitchListTile.adaptive(
                  contentPadding: EdgeInsets.zero,
                  title: Text('Chỉ hiển thị nơi có thể đặt trực tiếp',
                      style: context.tt.titleSmall),
                  value: _bookableOnly,
                  onChanged: (v) => setState(() => _bookableOnly = v),
                ),
              ),
              ...async.when(
                skipLoadingOnRefresh: true,
                loading: () => [const SkeletonList(count: 3, itemHeight: 250)],
                error: (e, _) => [
                  ErrorView(
                      error: e,
                      onRetry: () =>
                          ref.invalidate(catalogPagedProvider(query)))
                ],
                data: (paged) {
                  final items = sortCatalog(paged.items, _sort);
                  if (items.isEmpty) {
                    return [
                      const EmptyView(
                        icon: Icons.bed_outlined,
                        title: 'Không tìm thấy chỗ ở phù hợp',
                        message:
                            'Thử từ khóa khác, bỏ bớt bộ lọc hoặc tắt "chỉ đặt trực tiếp" để xem thêm kết quả tham khảo.',
                      ),
                    ];
                  }
                  final hasReference = items.any((i) => i.isReferenceOnly);
                  return [
                    if (!_bookableOnly && hasReference)
                      const _ReferenceNotice(),
                    Padding(
                      padding: const EdgeInsets.fromLTRB(
                          VSpace.gutter, VSpace.xs, VSpace.gutter, VSpace.xs),
                      child: Row(children: [
                        Expanded(
                            child: Text(
                                '${items.length}${paged.hasMore ? '+' : ''} chỗ ở',
                                style: context.tt.labelMedium
                                    ?.copyWith(color: c.textMuted))),
                        TextButton.icon(
                          onPressed: _pickSort,
                          icon: const Icon(Icons.swap_vert_rounded, size: 18),
                          label: Text(_sort.label),
                        ),
                      ]),
                    ),
                    for (var i = 0; i < items.length; i++)
                      Padding(
                        padding: const EdgeInsets.fromLTRB(
                            VSpace.gutter, 0, VSpace.gutter, VSpace.md),
                        child: i < 6
                            ? _tracked(items[i], i)
                                .animate(delay: (50 * i).ms)
                                .fadeIn(duration: 240.ms)
                                .slideY(begin: .05)
                            : _tracked(items[i], i),
                      ),
                    LoadMoreFooter(
                        paged: paged,
                        onLoadMore: ref
                            .read(catalogPagedProvider(query).notifier)
                            .loadMore),
                  ];
                },
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _ReferenceNotice extends StatelessWidget {
  const _ReferenceNotice();

  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.symmetric(
            horizontal: VSpace.gutter, vertical: VSpace.xs),
        child: Container(
          padding: const EdgeInsets.all(VSpace.sm),
          decoration: BoxDecoration(
            color: VBrand.warning.withValues(alpha: 0.12),
            borderRadius: BorderRadius.circular(VRadius.md),
            border: Border.all(color: VBrand.warning.withValues(alpha: 0.4)),
          ),
          child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
            const Icon(Icons.info_rounded, color: VBrand.warning, size: 20),
            const SizedBox(width: 10),
            Expanded(
              child: Text(
                'Một số kết quả chỉ để tham khảo (lấy từ nguồn bên ngoài như Google Maps): bạn xem thông tin và liên hệ trực tiếp '
                'với chỗ ở. Chỉ chỗ ở có nút "Đặt phòng" mới giữ phòng và thanh toán trên VivuGo.',
                style: context.tt.bodySmall?.copyWith(color: context.vc.text),
              ),
            ),
          ]),
        ),
      );
}

String _currencySymbol(String code) => switch (code) {
      'USD' => r'$',
      'EUR' => '€',
      _ => '$code ',
    };

/// Large result card for one stay: price per night, provenance, actions.
class StayCard extends StatelessWidget {
  const StayCard({super.key, required this.item});
  final CatalogItem item;

  @override
  Widget build(BuildContext context) {
    final c = context.vc;
    final currency = strOrNull(asMap(item.raw['pricing'])['currency']) ?? 'VND';
    final isVnd = currency == 'VND';
    final stale =
        asMap(asMap(item.raw['provenance'])['source'])['freshness'] == 'STALE';
    final bookable = item.bookability == Bookability.bookable && item.canBook;
    final price = item.priceFrom;

    return VCard(
      padding: EdgeInsets.zero,
      onTap: () => openCatalogItem(context, item),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Stack(children: [
          Hero(
              tag: 'catalog-${item.id}',
              child: NetImage(item.coverUrl,
                  height: 170,
                  width: double.infinity,
                  placeholderIcon: Icons.hotel_rounded)),
          Positioned(
              left: 10, top: 10, child: BookabilityBadge(item, onImage: true)),
          Positioned(
              right: 8,
              top: 8,
              child: FavoriteButton(
                  entityType: item.type.api, entityId: item.id, size: 34)),
        ]),
        Padding(
          padding: const EdgeInsets.all(VSpace.sm),
          child:
              Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            PersonalizationLabels(item),
            Text(item.name,
                maxLines: 2,
                overflow: TextOverflow.ellipsis,
                style: context.tt.titleMedium),
            const SizedBox(height: 4),
            Row(children: [
              if (item.accommodationTypeLabel != null) ...[
                VBadge(item.accommodationTypeLabel!),
                const SizedBox(width: 8),
              ],
              Icon(Icons.location_on_outlined, size: 14, color: c.textMuted),
              const SizedBox(width: 2),
              Expanded(
                child: Text(
                    item.location.isEmpty
                        ? 'Chưa cập nhật địa chỉ'
                        : item.location,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: context.tt.bodySmall),
              ),
            ]),
            const SizedBox(height: VSpace.xs),
            Row(crossAxisAlignment: CrossAxisAlignment.end, children: [
              RatingPill(rating: item.rating, count: item.reviewCount),
              const Spacer(),
              const SizedBox(width: 8),
              if (price != null)
                Flexible(
                  child: Text.rich(
                    textAlign: TextAlign.end,
                    TextSpan(children: [
                      TextSpan(
                          text: isVnd ? 'từ ' : '≈ ',
                          style: context.tt.bodySmall),
                      TextSpan(
                        text: isVnd
                            ? formatVnd(price)
                            : '${_currencySymbol(currency)}${price.round()}',
                        style: context.tt.titleMedium?.copyWith(
                            color: c.primaryText, fontWeight: FontWeight.w800),
                      ),
                      TextSpan(
                          text: isVnd ? '/đêm' : '/đêm (tham khảo)',
                          style: context.tt.bodySmall),
                    ]),
                  ),
                )
              else
                Text('Chưa cập nhật giá', style: context.tt.bodySmall),
            ]),
            if (item.sourceKind == 'GOOGLE_PLACES' || stale) ...[
              const SizedBox(height: VSpace.xs),
              Wrap(spacing: 6, runSpacing: 6, children: [
                if (item.sourceKind == 'GOOGLE_PLACES')
                  VBadge('Nguồn: Google Maps',
                      color: c.textMuted, background: c.surface2),
                if (stale)
                  const VBadge('Dữ liệu cần cập nhật',
                      color: VBrand.warning, background: Color(0x1FF59E0B)),
              ]),
            ],
            const SizedBox(height: VSpace.sm),
            if (bookable)
              VButton(
                  label: 'Đặt phòng',
                  icon: Icons.event_available_rounded,
                  expand: true,
                  compact: true,
                  onPressed: () => context.push('/booking/${item.slug}'))
            else
              Row(children: [
                Expanded(
                  child: VButton(
                    label: 'Xem chi tiết',
                    variant: VButtonVariant.secondary,
                    compact: true,
                    onPressed: () => openCatalogItem(context, item),
                  ),
                ),
                if ((item.website ?? '').isNotEmpty) ...[
                  const SizedBox(width: 8),
                  Expanded(
                    child: VButton(
                      label: 'Website',
                      icon: Icons.open_in_new_rounded,
                      variant: VButtonVariant.outline,
                      compact: true,
                      onPressed: () async {
                        final raw = item.website!.trim();
                        final parsed = Uri.tryParse(raw);
                        final uri = (parsed != null && parsed.hasScheme)
                            ? parsed
                            : Uri.tryParse('https://$raw');
                        if (uri == null ||
                            (uri.scheme != 'https' && uri.scheme != 'http') ||
                            uri.host.isEmpty) {
                          showSnack(context, 'Không mở được liên kết.',
                              error: true);
                          return;
                        }
                        try {
                          final ok = await launchUrl(uri,
                              mode: LaunchMode.externalApplication);
                          if (!ok && context.mounted) {
                            showSnack(context, 'Không mở được liên kết.',
                                error: true);
                          }
                        } catch (_) {
                          if (context.mounted) {
                            showSnack(context, 'Không mở được liên kết.',
                                error: true);
                          }
                        }
                      },
                    ),
                  ),
                ],
              ]),
          ]),
        ),
      ]),
    );
  }
}
