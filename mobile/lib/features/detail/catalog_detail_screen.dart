import 'package:flutter/material.dart';
import 'package:flutter_animate/flutter_animate.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:share_plus/share_plus.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../core/analytics/interaction_logger.dart';
import '../../core/providers.dart';
import '../../core/widgets/catalog_card.dart';
import '../../core/widgets/widgets.dart';
import '../../data/catalog.dart';
import 'detail_repository.dart';
import 'widgets/gallery.dart';
import 'widgets/reservation_sheet.dart';
import 'widgets/reviews_section.dart';

/// Place / restaurant / stay detail (web `DestinationDetail` on a catalog slug).
class CatalogDetailScreen extends ConsumerWidget {
  const CatalogDetailScreen({super.key, required this.slug});
  final String slug;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    // Subscribe early so sign-in state is tracked while the item loads.
    ref.watch(sessionProvider);
    final detail = ref.watch(catalogDetailProvider(slug));
    return detail.when(
      skipLoadingOnRefresh: true,
      data: (item) => _DetailView(item: item),
      loading: () => const _LoadingView(),
      error: (e, _) => Scaffold(
        appBar: const VAppBar(),
        body: ErrorView(
            error: e,
            onRetry: () => ref.invalidate(catalogDetailProvider(slug))),
      ),
    );
  }
}

String cityLabel(String city) {
  for (final c in supportedCities) {
    if (c.api.toLowerCase() == city.toLowerCase()) return c.label;
  }
  return city;
}

Uri directionsUri(CatalogItem item) => item.hasCoords
    ? Uri.parse(
        'https://www.google.com/maps/dir/?api=1&destination=${item.lat},${item.lng}')
    : Uri.parse(
        'https://www.google.com/maps/search/?api=1&query=${Uri.encodeComponent([
        item.name,
        item.location
      ].where((s) => s.isNotEmpty).join(', '))}');

Future<void> _open(BuildContext context, Uri uri) async {
  final ok = await launchUrl(uri, mode: LaunchMode.externalApplication)
      .catchError((_) => false);
  if (!ok && context.mounted) {
    showSnack(context, 'Không mở được liên kết.', error: true);
  }
}

class _LoadingView extends StatelessWidget {
  const _LoadingView();

  @override
  Widget build(BuildContext context) => Scaffold(
        body: Stack(children: [
          ListView(
              padding: EdgeInsets.zero,
              physics: const NeverScrollableScrollPhysics(),
              children: const [
                Skeleton(height: 320),
                Padding(
                  padding: EdgeInsets.all(VSpace.gutter),
                  child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Skeleton(height: 24, width: 220, radius: 8),
                        SizedBox(height: 10),
                        Skeleton(height: 14, width: 160, radius: 8),
                        SizedBox(height: 20),
                        Skeleton(height: 72, radius: VRadius.lg),
                        SizedBox(height: 16),
                        Skeleton(height: 140, radius: VRadius.lg),
                      ]),
                ),
              ]),
          SafeArea(
            child: Padding(
              padding: const EdgeInsets.all(8),
              child: VIconButton(
                  icon: Icons.arrow_back_rounded,
                  onImage: true,
                  onPressed: () => context.pop()),
            ),
          ),
        ]),
      );
}

class _DetailView extends ConsumerStatefulWidget {
  const _DetailView({required this.item});
  final CatalogItem item;

  @override
  ConsumerState<_DetailView> createState() => _DetailViewState();
}

class _DetailViewState extends ConsumerState<_DetailView> {
  static const _expanded = 320.0;
  final _scroll = ScrollController();
  bool _collapsed = false;
  int _tab = 0;

  CatalogItem get item => widget.item;

  @override
  void initState() {
    super.initState();
    // One view_detail per opened detail screen.
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted) return;
      ref.read(interactionLoggerProvider).log(
            entityType: item.type.api,
            entityId: item.id,
            event: 'view_detail',
            surface: 'detail',
            context: {if (item.city.isNotEmpty) 'city': item.city},
          );
    });
    _scroll.addListener(() {
      final collapsed = _scroll.hasClients &&
          _scroll.offset > _expanded - kToolbarHeight - 40;
      if (collapsed != _collapsed) setState(() => _collapsed = collapsed);
    });
  }

  @override
  void dispose() {
    _scroll.dispose();
    super.dispose();
  }

  void _share() {
    final text = [
      item.name,
      if (item.location.isNotEmpty) item.location,
      directionsUri(item).toString(),
      'Khám phá trên VivuGo',
    ].join('\n');
    SharePlus.instance.share(ShareParams(text: text, subject: item.name));
  }

  @override
  Widget build(BuildContext context) {
    final c = context.vc;
    final top = MediaQuery.paddingOf(context).top;
    final tabs = ['Tổng quan', 'Đánh giá', 'Lân cận'];
    return Scaffold(
      body: CustomScrollView(
        controller: _scroll,
        slivers: [
          SliverAppBar(
            pinned: true,
            stretch: true,
            expandedHeight: _expanded,
            backgroundColor: c.surface,
            surfaceTintColor: Colors.transparent,
            automaticallyImplyLeading: false,
            titleSpacing: 0,
            leading: Center(
              child: VIconButton(
                icon: Icons.arrow_back_rounded,
                onImage: !_collapsed,
                tooltip: 'Quay lại',
                onPressed: () => context.pop(),
              ),
            ),
            title: AnimatedOpacity(
              opacity: _collapsed ? 1 : 0,
              duration: const Duration(milliseconds: 180),
              child: Text(item.name,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: context.tt.titleMedium),
            ),
            actions: [
              VIconButton(
                  icon: Icons.ios_share_rounded,
                  onImage: !_collapsed,
                  tooltip: 'Chia sẻ',
                  onPressed: _share),
              const SizedBox(width: 8),
              FavoriteButton(
                  entityType: item.type.api,
                  entityId: item.id,
                  onImage: !_collapsed,
                  size: 40),
              const SizedBox(width: 12),
            ],
            flexibleSpace: FlexibleSpaceBar(
              stretchModes: const [StretchMode.zoomBackground],
              background: HeaderGallery(item: item),
            ),
          ),
          SliverToBoxAdapter(child: _TitleBlock(item: item)),
          SliverToBoxAdapter(child: _QuickStats(item: item)),
          SliverPersistentHeader(
            pinned: true,
            delegate: _TabsHeader(
              tabs: tabs,
              index: _tab,
              topInset: 0,
              onTap: (i) {
                setState(() => _tab = i);
                // Keep the tab bar in view when switching from far down.
                final pinnedAt = _expanded - kToolbarHeight - top;
                if (_scroll.offset > pinnedAt + 200) {
                  _scroll.jumpTo(pinnedAt + 200);
                }
              },
            ),
          ),
          SliverPadding(
            padding: const EdgeInsets.fromLTRB(
                VSpace.gutter, VSpace.md, VSpace.gutter, VSpace.xl),
            sliver: SliverToBoxAdapter(
              child: AnimatedSwitcher(
                duration: const Duration(milliseconds: 220),
                child: KeyedSubtree(
                  key: ValueKey(_tab),
                  child: switch (_tab) {
                    0 => _Overview(item: item),
                    1 => ReviewsSection(item: item),
                    _ => _Nearby(item: item),
                  },
                ),
              ),
            ),
          ),
        ],
      ),
      bottomNavigationBar: _ActionBar(item: item),
    );
  }
}

class _TitleBlock extends StatelessWidget {
  const _TitleBlock({required this.item});
  final CatalogItem item;

  @override
  Widget build(BuildContext context) {
    final c = context.vc;
    return Padding(
      padding:
          const EdgeInsets.fromLTRB(VSpace.gutter, VSpace.md, VSpace.gutter, 0),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Wrap(spacing: 6, runSpacing: 6, children: [
          VBadge(item.accommodationTypeLabel ?? item.type.label,
              icon: item.type.icon, color: c.textMuted, background: c.surface2),
          BookabilityBadge(item),
          if (item.verified && item.isPartner)
            const VBadge('Đối tác xác minh', icon: Icons.verified_user_rounded),
        ]),
        const SizedBox(height: VSpace.sm),
        Text(item.name, style: context.tt.headlineSmall),
        if (item.hasRating) ...[
          const SizedBox(height: 6),
          Row(children: [
            RatingPill(rating: item.rating, count: item.reviewCount),
            if (item.sourceLabel != null) const SizedBox(width: 6),
            if (item.sourceLabel != null) Flexible(
                child: Text('· ${item.sourceLabel}',
                    maxLines: 1, style: context.tt.bodySmall)),
          ]),
        ],
        const SizedBox(height: 6),
        Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Padding(
              padding: const EdgeInsets.only(top: 2),
              child: Icon(Icons.location_on_outlined,
                  size: 16, color: c.textMuted)),
          const SizedBox(width: 4),
          Expanded(
            child: Text(
                item.location.isEmpty ? 'Chưa cập nhật địa chỉ' : item.location,
                style: context.tt.bodyMedium?.copyWith(color: c.textMuted)),
          ),
        ]),
      ]),
    ).animate().fadeIn(duration: 250.ms).slideY(begin: .05);
  }
}

class _QuickStats extends StatelessWidget {
  const _QuickStats({required this.item});
  final CatalogItem item;

  @override
  Widget build(BuildContext context) {
    final stats = <(IconData, String, String)>[
      if (item.hasRating)
        (Icons.star_rounded, 'Đánh giá', '${formatRating(item.rating)}/5'),
      (
        Icons.map_outlined,
        'Khu vực',
        item.city.isEmpty ? 'Chưa cập nhật' : cityLabel(item.city)
      ),
      if (item.priceFrom != null)
        (
          Icons.payments_outlined,
          item.type == CatalogType.accommodation ? 'Giá từ/đêm' : 'Giá từ',
          formatVndCompact(item.priceFrom)
        )
      else
        (
          item.type.icon,
          'Loại hình',
          item.accommodationTypeLabel ?? item.type.label
        ),
      if (!item.hasRating)
        (
          item.isReferenceOnly
              ? Icons.info_outline_rounded
              : Icons.event_available_rounded,
          'Đặt trước',
          item.isReferenceOnly ? 'Tham khảo' : 'Có thể đặt',
        ),
    ];
    return Padding(
      padding: const EdgeInsets.fromLTRB(
          VSpace.gutter, VSpace.md, VSpace.gutter, VSpace.xs),
      child: Row(children: [
        for (final (i, s) in stats.indexed) ...[
          if (i > 0) const SizedBox(width: 8),
          Expanded(child: _StatTile(icon: s.$1, label: s.$2, value: s.$3)),
        ],
      ]),
    );
  }
}

class _StatTile extends StatelessWidget {
  const _StatTile(
      {required this.icon, required this.label, required this.value});
  final IconData icon;
  final String label;
  final String value;

  @override
  Widget build(BuildContext context) {
    final c = context.vc;
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 10),
      decoration: BoxDecoration(
        color: c.surface,
        borderRadius: BorderRadius.circular(VRadius.md),
        border: Border.all(color: c.border),
      ),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Icon(icon, size: 18, color: c.primaryText),
        const SizedBox(height: 6),
        Text(label,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: context.tt.bodySmall),
        Text(value,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: context.tt.titleSmall),
      ]),
    );
  }
}

class _TabsHeader extends SliverPersistentHeaderDelegate {
  _TabsHeader(
      {required this.tabs,
      required this.index,
      required this.onTap,
      required this.topInset});
  final List<String> tabs;
  final int index;
  final ValueChanged<int> onTap;
  final double topInset;

  @override
  double get minExtent => 60;
  @override
  double get maxExtent => 60;

  @override
  Widget build(
      BuildContext context, double shrinkOffset, bool overlapsContent) {
    final c = context.vc;
    return Container(
      color: c.bg,
      padding: const EdgeInsets.fromLTRB(VSpace.gutter, 8, VSpace.gutter, 8),
      child: Container(
        padding: const EdgeInsets.all(4),
        decoration: BoxDecoration(
            color: c.surface2,
            borderRadius: BorderRadius.circular(VRadius.pill)),
        child: Row(children: [
          for (final (i, t) in tabs.indexed)
            Expanded(
              child: TapScale(
                haptic: true,
                onTap: () => onTap(i),
                child: AnimatedContainer(
                  duration: const Duration(milliseconds: 200),
                  alignment: Alignment.center,
                  decoration: BoxDecoration(
                    color: i == index ? c.surface : Colors.transparent,
                    borderRadius: BorderRadius.circular(VRadius.pill),
                    boxShadow: i == index
                        ? [
                            BoxShadow(
                                color: c.shadow,
                                blurRadius: 8,
                                offset: const Offset(0, 2))
                          ]
                        : null,
                  ),
                  child: Text(
                    t,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: context.tt.labelLarge?.copyWith(
                        color: i == index ? c.primaryText : c.textMuted),
                  ),
                ),
              ),
            ),
        ]),
      ),
    );
  }

  @override
  bool shouldRebuild(_TabsHeader old) => old.index != index || old.tabs != tabs;
}

// ─── Overview ───

class _Overview extends StatelessWidget {
  const _Overview({required this.item});
  final CatalogItem item;

  @override
  Widget build(BuildContext context) {
    final hours = item.weeklyHours;
    final policies = item.policies;
    const gap = SizedBox(height: VSpace.md);
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      _Section(
        title: 'Giới thiệu',
        child: item.description.isEmpty
            ? Text('Thông tin chi tiết đang được cập nhật.',
                style: context.tt.bodyMedium
                    ?.copyWith(color: context.vc.textMuted))
            : _ExpandableText(item.description),
      ),
      if (item.amenities.isNotEmpty) ...[
        gap,
        _Section(
          title: 'Tiện nghi',
          child: Wrap(spacing: 8, runSpacing: 8, children: [
            for (final a in item.amenities)
              VBadge(a, icon: Icons.check_rounded),
          ]),
        ),
      ],
      if (item.hoursSummary != null || hours.isNotEmpty) ...[
        gap,
        _Section(
          title: 'Giờ mở cửa',
          icon: Icons.schedule_rounded,
          child:
              Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            if (item.hoursSummary != null)
              Text(item.hoursSummary!, style: context.tt.titleSmall),
            for (final (day, value) in hours)
              Padding(
                padding: const EdgeInsets.only(top: 4),
                child: Row(children: [
                  if (day.isNotEmpty)
                    SizedBox(
                        width: 80,
                        child: Text(day, style: context.tt.bodySmall)),
                  Expanded(child: Text(value, style: context.tt.bodyMedium)),
                ]),
              ),
          ]),
        ),
      ],
      if (policies.isNotEmpty) ...[
        gap,
        _Section(
          title: 'Chính sách',
          icon: Icons.policy_outlined,
          child: Column(children: [
            for (final (label, value) in policies)
              Padding(
                padding: const EdgeInsets.symmetric(vertical: 4),
                child: Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Expanded(child: Text(label, style: context.tt.bodySmall)),
                      const SizedBox(width: 12),
                      Expanded(
                          flex: 2,
                          child: Text(value, style: context.tt.bodyMedium)),
                    ]),
              ),
          ]),
        ),
      ],
      gap,
      _LocationCard(item: item),
      gap,
      _ProvenanceCard(item: item),
    ]);
  }
}

class _Section extends StatelessWidget {
  const _Section({required this.title, required this.child, this.icon});
  final String title;
  final Widget child;
  final IconData? icon;

  @override
  Widget build(BuildContext context) =>
      Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Row(children: [
          if (icon != null) ...[
            Icon(icon, size: 18, color: context.vc.primaryText),
            const SizedBox(width: 6)
          ],
          Text(title, style: context.tt.titleMedium),
        ]),
        const SizedBox(height: VSpace.xs),
        child,
      ]);
}

class _ExpandableText extends StatefulWidget {
  const _ExpandableText(this.text);
  final String text;

  @override
  State<_ExpandableText> createState() => _ExpandableTextState();
}

class _ExpandableTextState extends State<_ExpandableText> {
  bool _open = false;

  @override
  Widget build(BuildContext context) => LayoutBuilder(builder: (context, box) {
        final style = context.tt.bodyLarge;
        final painter = TextPainter(
          text: TextSpan(text: widget.text, style: style),
          maxLines: 5,
          textDirection: TextDirection.ltr,
          textScaler: MediaQuery.textScalerOf(context),
        )..layout(maxWidth: box.maxWidth);
        final overflow = painter.didExceedMaxLines;
        return Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          AnimatedSize(
            duration: const Duration(milliseconds: 220),
            alignment: Alignment.topCenter,
            child: Text(widget.text,
                style: style,
                maxLines: _open ? null : 5,
                overflow: _open ? null : TextOverflow.fade),
          ),
          if (overflow)
            TextButton(
              style: TextButton.styleFrom(
                  padding: EdgeInsets.zero, minimumSize: const Size(0, 36)),
              onPressed: () => setState(() => _open = !_open),
              child: Text(_open ? 'Thu gọn' : 'Xem thêm'),
            ),
        ]);
      });
}

class _LocationCard extends StatelessWidget {
  const _LocationCard({required this.item});
  final CatalogItem item;

  @override
  Widget build(BuildContext context) {
    final c = context.vc;
    final point = item.hasCoords ? LatLng(item.lat!, item.lng!) : null;
    return VCard(
      padding: EdgeInsets.zero,
      shadow: false,
      child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        if (point != null)
          SizedBox(
            height: 170,
            child: VMap(
              center: point,
              zoom: 15,
              interactive: false,
              onTap: () => _open(context, directionsUri(item)),
              markers: [
                VMapMarker(id: item.id, point: point, icon: item.type.icon)
              ],
            ),
          ),
        Padding(
          padding: const EdgeInsets.all(VSpace.md),
          child:
              Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text('Vị trí', style: context.tt.titleMedium),
            const SizedBox(height: 4),
            Text(
                item.location.isEmpty ? 'Chưa cập nhật địa chỉ' : item.location,
                style: context.tt.bodyMedium?.copyWith(color: c.textMuted)),
            if (point == null) ...[
              const SizedBox(height: 4),
              Text('Toạ độ đang cập nhật', style: context.tt.bodySmall),
            ],
            const SizedBox(height: VSpace.sm),
            Wrap(spacing: 8, runSpacing: 8, children: [
              VButton(
                  label: 'Chỉ đường',
                  icon: Icons.directions_rounded,
                  compact: true,
                  onPressed: () => _open(context, directionsUri(item))),
              if (item.phone != null)
                VButton(
                  label: 'Gọi',
                  icon: Icons.call_rounded,
                  compact: true,
                  variant: VButtonVariant.secondary,
                  onPressed: () => _open(
                      context,
                      Uri(
                          scheme: 'tel',
                          path: item.phone!.replaceAll(RegExp(r'[^\d+]'), ''))),
                ),
              if (item.website != null)
                VButton(
                  label: 'Website',
                  icon: Icons.language_rounded,
                  compact: true,
                  variant: VButtonVariant.outline,
                  onPressed: () {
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
                    _open(context, uri);
                  },
                ),
            ]),
          ]),
        ),
      ]),
    );
  }
}

class _ProvenanceCard extends StatelessWidget {
  const _ProvenanceCard({required this.item});
  final CatalogItem item;

  @override
  Widget build(BuildContext context) {
    final c = context.vc;
    final fetched = item.fetchedAt;
    final lines = [
      if (item.sourceLabel != null) 'Nguồn: ${item.sourceLabel}',
      if (fetched != null) 'Cập nhật ${formatDate(fetched)}',
      if (item.freshness == 'STALE') 'Thông tin có thể đã cũ',
    ];
    return Container(
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
          color: c.surface2, borderRadius: BorderRadius.circular(VRadius.md)),
      child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Icon(
            item.isGoogleSourced
                ? Icons.travel_explore_rounded
                : Icons.verified_outlined,
            size: 18,
            color: c.textMuted),
        const SizedBox(width: 8),
        Expanded(
          child:
              Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text(lines.join(' · '),
                style: context.tt.bodySmall?.copyWith(color: c.text)),
            if (item.isReferenceOnly) ...[
              const SizedBox(height: 2),
              Text(_reasonText(item), style: context.tt.bodySmall),
            ],
          ]),
        ),
      ]),
    );
  }
}

String _reasonText(CatalogItem item) => switch (item.ctaReason) {
      'STALE' => 'Thông tin cần được làm mới trước khi đặt.',
      'INVENTORY_UNAVAILABLE' =>
        'Hiện chưa có phòng khả dụng để đặt trên VivuGo.',
      _ => 'Thông tin tham khảo, chưa hỗ trợ đặt trực tiếp trên VivuGo.',
    };

// ─── Nearby ───

class _Nearby extends ConsumerWidget {
  const _Nearby({required this.item});
  final CatalogItem item;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    if (item.city.isEmpty) {
      return const EmptyView(
          compact: true,
          icon: Icons.explore_outlined,
          title: 'Chưa có gợi ý lân cận');
    }
    final list = ref
        .watch(catalogListProvider(CatalogQuery(city: item.city, limit: 40)));
    const distance = Distance();
    return AsyncView<List<CatalogItem>>(
      value: list,
      compactError: true,
      onRetry: () => ref.invalidate(
          catalogListProvider(CatalogQuery(city: item.city, limit: 40))),
      loading: const Column(children: [
        Skeleton(height: 104, radius: VRadius.lg),
        SizedBox(height: VSpace.sm),
        Skeleton(height: 104, radius: VRadius.lg),
      ]),
      data: (all) {
        final here = item.hasCoords ? LatLng(item.lat!, item.lng!) : null;
        final rows = [
          for (final other in all)
            if (other.id != item.id)
              (
                other,
                here != null && other.hasCoords
                    ? distance(here, LatLng(other.lat!, other.lng!))
                    : null
              ),
        ]..sort((a, b) =>
            (a.$2 ?? double.infinity).compareTo(b.$2 ?? double.infinity));
        if (rows.isEmpty) {
          return const EmptyView(
              compact: true,
              icon: Icons.explore_outlined,
              title: 'Chưa có gợi ý lân cận');
        }
        return Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Text('Cùng khu vực ${cityLabel(item.city)}',
                  style: context.tt.titleMedium),
              const SizedBox(height: VSpace.sm),
              for (final (i, (other, meters)) in rows.take(12).indexed)
                Padding(
                  padding: const EdgeInsets.only(bottom: VSpace.sm),
                  child: CatalogTile(
                    item: other,
                    trailing: meters == null
                        ? null
                        : Padding(
                            padding: const EdgeInsets.only(left: 8),
                            child: Text(_km(meters),
                                style: context.tt.labelMedium
                                    ?.copyWith(color: context.vc.textMuted)),
                          ),
                  )
                      .animate()
                      .fadeIn(duration: 250.ms, delay: (40 * i.clamp(0, 6)).ms),
                ),
            ]);
      },
    );
  }

  static String _km(double meters) => meters < 1000
      ? '${meters.round()} m'
      : '${(meters / 1000).toStringAsFixed(1).replaceAll('.', ',')} km';
}

// ─── Bottom actions ───

class _ActionBar extends ConsumerWidget {
  const _ActionBar({required this.item});
  final CatalogItem item;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final c = context.vc;
    final stay = item.type == CatalogType.accommodation && item.canBook;
    final table = item.type == CatalogType.restaurant && item.canBook;

    final Widget left;
    final Widget action;
    if (stay) {
      left = Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(item.priceFrom == null ? 'Giá theo ngày' : 'Giá từ',
                style: context.tt.bodySmall),
            if (item.priceFrom != null)
              Text.rich(
                TextSpan(children: [
                  TextSpan(
                      text: formatVnd(item.priceFrom),
                      style: context.tt.titleMedium?.copyWith(
                          color: c.primaryText, fontWeight: FontWeight.w800)),
                  TextSpan(text: ' /đêm', style: context.tt.bodySmall),
                ]),
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
              ),
          ]);
      action = VButton(
          label: 'Đặt phòng',
          icon: Icons.hotel_rounded,
          onPressed: () => context.push('/booking/${item.slug}'));
    } else if (table) {
      left = Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text('Đặt bàn miễn phí', style: context.tt.titleSmall),
            Text('Nhà hàng xác nhận qua VivuGo',
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: context.tt.bodySmall),
          ]);
      action = VButton(
          label: 'Đặt bàn',
          icon: Icons.restaurant_rounded,
          onPressed: () => showReservationSheet(context, item));
    } else {
      left = Row(children: [
        Icon(Icons.info_outline_rounded, size: 18, color: c.textMuted),
        const SizedBox(width: 6),
        Expanded(
          child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text('Chỉ tham khảo', style: context.tt.titleSmall),
                Text('Chưa hỗ trợ đặt trên VivuGo',
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: context.tt.bodySmall),
              ]),
        ),
      ]);
      action = VButton(
        label: 'Chỉ đường',
        icon: Icons.directions_rounded,
        variant: VButtonVariant.secondary,
        onPressed: () => _open(context, directionsUri(item)),
      );
    }
    return BottomActionBar(
      child: Row(children: [
        Expanded(child: left),
        const SizedBox(width: VSpace.sm),
        action,
      ]),
    );
  }
}
