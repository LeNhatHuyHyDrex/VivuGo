import 'package:flutter/material.dart';
import 'package:flutter_animate/flutter_animate.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../core/analytics/interaction_logger.dart';
import '../../core/widgets/catalog_card.dart';
import '../../core/widgets/widgets.dart';
import '../../data/catalog.dart';
import 'home_data.dart';

// ---------------------------------------------------------------------------
// Announcement (admin-managed, only when enabled)
// ---------------------------------------------------------------------------

class AnnouncementBanner extends StatelessWidget {
  const AnnouncementBanner({super.key, required this.settings});
  final SiteSettings settings;

  Future<void> _open(BuildContext context) async {
    final link = settings.announcementLink;
    if (link.isEmpty) return;
    if (link.startsWith('/')) {
      context.push(link);
      return;
    }
    final uri = Uri.tryParse(link);
    if (uri != null && (uri.scheme == 'https' || uri.scheme == 'http')) {
      await launchUrl(uri, mode: LaunchMode.externalApplication);
    }
  }

  @override
  Widget build(BuildContext context) {
    final (Color tone, IconData icon) = switch (settings.announcementTone) {
      'promo' => (VBrand.accent, Icons.local_offer_rounded),
      'warning' => (VBrand.warning, Icons.warning_amber_rounded),
      _ => (VBrand.primaryDeep, Icons.campaign_rounded),
    };
    return Padding(
      padding:
          const EdgeInsets.fromLTRB(VSpace.gutter, VSpace.md, VSpace.gutter, 0),
      child: Container(
        padding: const EdgeInsets.all(VSpace.sm),
        decoration: BoxDecoration(
          color: tone.withValues(alpha: 0.12),
          borderRadius: BorderRadius.circular(VRadius.md),
          border: Border.all(color: tone.withValues(alpha: 0.4)),
        ),
        child: Row(children: [
          Icon(icon, color: tone),
          const SizedBox(width: 10),
          Expanded(
              child: Text(settings.announcementText,
                  style: context.tt.bodyMedium)),
          if (settings.announcementLink.isNotEmpty)
            TextButton(
              onPressed: () => _open(context),
              child: Text(settings.announcementLabel.isEmpty
                  ? 'Xem'
                  : settings.announcementLabel),
            ),
        ]),
      ),
    );
  }
}

// ---------------------------------------------------------------------------
// Quick actions
// ---------------------------------------------------------------------------

class _Action {
  const _Action(this.label, this.icon, this.route, this.color);
  final String label;
  final IconData icon;
  final String route;
  final Color color;
}

const _actions = <_Action>[
  _Action('Lưu trú', Icons.hotel_rounded, '/stays', Color(0xFF0EA5E9)),
  _Action('Lịch trình mẫu', Icons.map_rounded, '/samples', Color(0xFF8B5CF6)),
  _Action('Tin tức', Icons.newspaper_rounded, '/news', Color(0xFFF59E0B)),
  _Action('Cộng đồng', Icons.groups_rounded, '/community', Color(0xFFEC4899)),
  _Action('Lập kế hoạch AI', Icons.auto_awesome_rounded, '/planner',
      Color(0xFF14B8A6)),
  _Action('Đối tác', Icons.handshake_rounded, '/partner', Color(0xFFFF8A4C)),
];

class QuickActions extends StatelessWidget {
  const QuickActions({super.key});

  @override
  Widget build(BuildContext context) {
    final c = context.vc;
    final tileHeight = 78 + MediaQuery.textScalerOf(context).scale(12) * 2.6;
    return Padding(
      padding:
          const EdgeInsets.fromLTRB(VSpace.gutter, VSpace.lg, VSpace.gutter, 0),
      child: GridView(
        gridDelegate: SliverGridDelegateWithFixedCrossAxisCount(
          crossAxisCount: 3,
          mainAxisSpacing: 10,
          crossAxisSpacing: 10,
          mainAxisExtent: tileHeight,
        ),
        shrinkWrap: true,
        // without this the grid adds the status and nav bar insets as blank space
        padding: EdgeInsets.zero,
        physics: const NeverScrollableScrollPhysics(),
        children: [
          for (var i = 0; i < _actions.length; i++)
            VCard(
              padding: const EdgeInsets.all(10),
              shadow: false,
              radius: VRadius.md,
              onTap: () => context.push(_actions[i].route),
              child: Column(
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: [
                    Container(
                      width: 42,
                      height: 42,
                      decoration: BoxDecoration(
                          color: _actions[i].color.withValues(alpha: 0.15),
                          shape: BoxShape.circle),
                      child: Icon(_actions[i].icon,
                          color: _actions[i].color, size: 22),
                    ),
                    const SizedBox(height: 8),
                    Text(_actions[i].label,
                        textAlign: TextAlign.center,
                        maxLines: 2,
                        overflow: TextOverflow.ellipsis,
                        style: context.tt.labelMedium
                            ?.copyWith(color: c.text, height: 1.15)),
                  ]),
            )
                .animate(delay: (60 * i).ms)
                .fadeIn(duration: 260.ms)
                .slideY(begin: .08),
        ],
      ),
    );
  }
}

// ---------------------------------------------------------------------------
// Everything below the quick actions
// ---------------------------------------------------------------------------

class HomeSections extends StatelessWidget {
  const HomeSections({super.key});

  @override
  Widget build(BuildContext context) =>
      Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        CatalogCarousel(
          title: 'Điểm đến nổi bật',
          subtitle: 'Được cộng đồng yêu thích nhất',
          query: const CatalogQuery(type: CatalogType.place, limit: 10),
          onSeeAll: () => context.go('/explore?type=PLACE'),
        ),
        const CityCards(),
        CatalogCarousel(
          title: 'Lưu trú gợi ý',
          subtitle: 'Khách sạn, homestay, resort…',
          query: const CatalogQuery(type: CatalogType.accommodation, limit: 8),
          onSeeAll: () => context.push('/stays'),
        ),
        CatalogCarousel(
          title: 'Ẩm thực địa phương',
          subtitle: 'Quán ngon đáng thử',
          query: const CatalogQuery(type: CatalogType.restaurant, limit: 8),
          onSeeAll: () => context.go('/explore?type=RESTAURANT'),
        ),
        const WhyUsSection(),
        const MapFeatureCard(),
        const TestimonialsSection(),
        const DataSourcesSection(),
        const CtaCard(),
      ]);
}

/// Horizontal carousel of real catalog items. Hidden when empty.
class CatalogCarousel extends ConsumerWidget {
  const CatalogCarousel(
      {super.key,
      required this.title,
      required this.query,
      this.subtitle,
      this.onSeeAll});
  final String title;
  final String? subtitle;
  final CatalogQuery query;
  final VoidCallback? onSeeAll;

  static const double _height = 272;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final value = ref.watch(catalogListProvider(query));
    final header =
        SectionHeader(title: title, subtitle: subtitle, onAction: onSeeAll);
    return value.when(
      skipLoadingOnRefresh: true,
      loading: () =>
          Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        header,
        SizedBox(
          height: _height,
          child: ListView.separated(
            scrollDirection: Axis.horizontal,
            physics: const NeverScrollableScrollPhysics(),
            padding: const EdgeInsets.symmetric(horizontal: VSpace.gutter),
            itemCount: 3,
            separatorBuilder: (_, __) => const SizedBox(width: 12),
            itemBuilder: (_, __) =>
                const Skeleton(width: 240, radius: VRadius.lg),
          ),
        ),
      ]),
      error: (e, _) =>
          Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        header,
        ErrorView(
            error: e,
            compact: true,
            onRetry: () => ref.invalidate(catalogListProvider(query))),
      ]),
      data: (items) {
        if (items.isEmpty) return const SizedBox.shrink();
        return Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          header,
          SingleChildScrollView(
            scrollDirection: Axis.horizontal,
            padding: const EdgeInsets.fromLTRB(
                VSpace.gutter, 0, VSpace.gutter, VSpace.xs),
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                for (var i = 0; i < items.length; i++)
                  Padding(
                    padding:
                        EdgeInsets.only(right: i == items.length - 1 ? 0 : 12),
                    child: _card(items[i], i),
                  ),
              ],
            ),
          ),
        ]);
      },
    );
  }

  Widget _card(CatalogItem item, int i) {
    final card = ImpressionTracker(
      entityType: item.type.api,
      entityId: item.id,
      surface: 'home',
      city: item.city,
      position: i,
      child: CatalogCard(item: item, width: 240, imageHeight: 150),
    );
    return i < 4
        ? card
            .animate(delay: (70 * i).ms)
            .fadeIn(duration: 260.ms)
            .slideX(begin: .06)
        : card;
  }
}

// ---------------------------------------------------------------------------
// City cards (static marketing photos from the web Timeline section)
// ---------------------------------------------------------------------------

class CityCards extends StatelessWidget {
  const CityCards({super.key});

  static const _cities =
      <({String label, String tag, String api, String image})>[
    (
      label: 'Đà Nẵng',
      tag: 'Biểu tượng Cầu Rồng',
      api: 'Da Nang',
      image:
          'https://images.unsplash.com/photo-1509042239860-f550ce710b93?auto=format&fit=crop&w=800&q=80',
    ),
    (
      label: 'Hội An',
      tag: 'Phố cổ di sản',
      api: 'Hoi An',
      image:
          'https://images.unsplash.com/photo-1583417319070-4a69db38a482?auto=format&fit=crop&w=800&q=80',
    ),
    (
      label: 'Huế',
      tag: 'Kinh thành cố đô',
      api: 'Hue',
      image:
          'https://images.unsplash.com/photo-1544077960-604201fe74bc?auto=format&fit=crop&w=800&q=80',
    ),
  ];

  @override
  Widget build(BuildContext context) =>
      Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        const SectionHeader(
            title: 'Chọn thành phố', subtitle: 'Bắt đầu từ ba điểm đến di sản'),
        SizedBox(
          height: 190,
          child: ListView.separated(
            scrollDirection: Axis.horizontal,
            padding: const EdgeInsets.symmetric(horizontal: VSpace.gutter),
            itemCount: _cities.length,
            separatorBuilder: (_, __) => const SizedBox(width: 12),
            itemBuilder: (_, i) {
              final city = _cities[i];
              return TapScale(
                onTap: () => context.go(
                    Uri(path: '/explore', queryParameters: {'city': city.api})
                        .toString()),
                child: ClipRRect(
                  borderRadius: BorderRadius.circular(VRadius.lg),
                  child: SizedBox(
                    width: 220,
                    child: Stack(fit: StackFit.expand, children: [
                      NetImage(city.image, showPlaceholderLabel: false),
                      const DecoratedBox(
                          decoration:
                              BoxDecoration(gradient: VBrand.heroScrim)),
                      Positioned(
                        left: 14,
                        right: 14,
                        bottom: 14,
                        child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              Text(city.label,
                                  style: context.tt.titleLarge?.copyWith(
                                      color: Colors.white,
                                      fontWeight: FontWeight.w800)),
                              Text(city.tag,
                                  style: context.tt.bodySmall
                                      ?.copyWith(color: Colors.white70)),
                            ]),
                      ),
                    ]),
                  ),
                ),
              );
            },
          ),
        ),
      ]);
}

// ---------------------------------------------------------------------------
// Why us / map feature (static marketing copy from the web, no numbers)
// ---------------------------------------------------------------------------

class WhyUsSection extends StatelessWidget {
  const WhyUsSection({super.key});

  static const _items = <({IconData icon, String title, String desc})>[
    (
      icon: Icons.bolt_rounded,
      title: 'Nhanh chóng',
      desc: 'Kế hoạch chi tiết cho chuyến đi nhiều ngày chỉ trong vài giây.'
    ),
    (
      icon: Icons.track_changes_rounded,
      title: 'Cá nhân hóa',
      desc: 'Lịch trình may đo theo sở thích và ngân sách của riêng bạn.'
    ),
    (
      icon: Icons.savings_rounded,
      title: 'Tối ưu chi phí',
      desc: 'AI đề xuất lộ trình với chi phí hợp lý nhất.'
    ),
  ];

  @override
  Widget build(BuildContext context) {
    final c = context.vc;
    return Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      const SectionHeader(
          title: 'Tại sao chọn VivuGo?',
          subtitle: 'AI kết hợp dữ liệu du lịch thật'),
      for (final item in _items)
        Padding(
          padding:
              const EdgeInsets.fromLTRB(VSpace.gutter, 0, VSpace.gutter, 10),
          child: VCard(
            shadow: false,
            child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Container(
                width: 44,
                height: 44,
                decoration: BoxDecoration(
                    gradient: VBrand.gradient,
                    borderRadius: BorderRadius.circular(VRadius.md)),
                child: Icon(item.icon, color: VBrand.onPrimary),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(item.title, style: context.tt.titleSmall),
                      const SizedBox(height: 2),
                      Text(item.desc,
                          style: context.tt.bodyMedium
                              ?.copyWith(color: c.textMuted)),
                    ]),
              ),
            ]),
          ),
        ),
    ]);
  }
}

class MapFeatureCard extends StatelessWidget {
  const MapFeatureCard({super.key});

  static const _checks = [
    'Tối ưu hóa quãng đường di chuyển',
    'Cảnh báo thời tiết theo thời gian thực',
    'Chia sẻ lịch trình với bạn bè dễ dàng',
  ];

  @override
  Widget build(BuildContext context) {
    final c = context.vc;
    return Padding(
      padding:
          const EdgeInsets.fromLTRB(VSpace.gutter, VSpace.lg, VSpace.gutter, 0),
      child: VCard(
        gradient: LinearGradient(
            colors: [c.primarySoft, c.surface],
            begin: Alignment.topLeft,
            end: Alignment.bottomRight),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Row(children: [
            Icon(Icons.route_rounded, color: c.primaryText),
            const SizedBox(width: 8),
            Expanded(
                child: Text('Bản đồ tương tác, định hình chuyến đi',
                    style: context.tt.titleMedium)),
          ]),
          const SizedBox(height: VSpace.sm),
          Text(
              'Kéo thả địa điểm yêu thích vào lộ trình; AI tính thời gian di chuyển và gợi ý điểm dừng chân dọc đường.',
              style: context.tt.bodyMedium?.copyWith(color: c.textMuted)),
          const SizedBox(height: VSpace.sm),
          for (final text in _checks)
            Padding(
              padding: const EdgeInsets.symmetric(vertical: 3),
              child: Row(children: [
                Icon(Icons.check_circle_rounded,
                    size: 18, color: c.primaryText),
                const SizedBox(width: 8),
                Expanded(child: Text(text, style: context.tt.bodyMedium)),
              ]),
            ),
        ]),
      ),
    );
  }
}

// ---------------------------------------------------------------------------
// Testimonials (real feedback; hidden when none)
// ---------------------------------------------------------------------------

class TestimonialsSection extends ConsumerWidget {
  const TestimonialsSection({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final items =
        ref.watch(testimonialsProvider).valueOrNull ?? const <Testimonial>[];
    if (items.isEmpty) return const SizedBox.shrink();
    return Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      const SectionHeader(
          title: 'Khách hàng nói gì?',
          subtitle: 'Đánh giá thật từ người dùng VivuGo'),
      SizedBox(
        height: 184,
        child: ListView.separated(
          scrollDirection: Axis.horizontal,
          padding: const EdgeInsets.symmetric(horizontal: VSpace.gutter),
          itemCount: items.length,
          separatorBuilder: (_, __) => const SizedBox(width: 12),
          itemBuilder: (_, i) => _TestimonialCard(item: items[i]),
        ),
      ),
    ]);
  }
}

class _TestimonialCard extends StatelessWidget {
  const _TestimonialCard({required this.item});
  final Testimonial item;

  @override
  Widget build(BuildContext context) {
    final c = context.vc;
    final initial =
        item.name.isEmpty ? 'V' : item.name.characters.first.toUpperCase();
    return SizedBox(
      width: 280,
      child: VCard(
        shadow: false,
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Row(children: [
            for (var s = 1; s <= 5; s++)
              Icon(
                  s <= item.rating
                      ? Icons.star_rounded
                      : Icons.star_outline_rounded,
                  size: 18,
                  color: s <= item.rating ? VBrand.star : c.border),
          ]),
          const SizedBox(height: 8),
          Expanded(
              child: Text('“${item.body}”',
                  maxLines: 4,
                  overflow: TextOverflow.ellipsis,
                  style: context.tt.bodyMedium)),
          const SizedBox(height: 8),
          Row(children: [
            if (item.avatarUrl != null)
              ClipOval(
                  child: NetImage(item.avatarUrl,
                      width: 32, height: 32, showPlaceholderLabel: false))
            else
              CircleAvatar(
                radius: 16,
                backgroundColor: c.primarySoft,
                child: Text(initial,
                    style:
                        context.tt.labelLarge?.copyWith(color: c.primaryText)),
              ),
            const SizedBox(width: 8),
            Expanded(
                child: Text(item.name,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: context.tt.labelLarge)),
          ]),
        ]),
      ),
    );
  }
}

// ---------------------------------------------------------------------------
// Data sources + CTA
// ---------------------------------------------------------------------------

class DataSourcesSection extends StatelessWidget {
  const DataSourcesSection({super.key});

  static const _sources = [
    'Google Maps',
    'SerpApi',
    'Cloudinary',
    'Firebase',
    'OpenStreetMap',
    'Open-Meteo'
  ];

  @override
  Widget build(BuildContext context) =>
      Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        const SectionHeader(
            title: 'Vận hành bằng dữ liệu thật',
            subtitle: 'Nguồn dữ liệu & hạ tầng đang sử dụng'),
        Padding(
          padding: const EdgeInsets.symmetric(horizontal: VSpace.gutter),
          child: Wrap(spacing: 8, runSpacing: 8, children: [
            for (final s in _sources) VBadge(s, icon: Icons.verified_outlined)
          ]),
        ),
      ]);
}

class CtaCard extends StatelessWidget {
  const CtaCard({super.key});

  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.fromLTRB(
            VSpace.gutter, VSpace.xl, VSpace.gutter, 0),
        child: Container(
          padding: const EdgeInsets.all(VSpace.xl),
          decoration: BoxDecoration(
            gradient: const LinearGradient(
                colors: [Color(0xFF0B6E69), Color(0xFF14B8A6)],
                begin: Alignment.topLeft,
                end: Alignment.bottomRight),
            borderRadius: BorderRadius.circular(VRadius.xl),
          ),
          child:
              Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text('Bắt đầu hành trình\ncủa riêng bạn.',
                style: context.tt.headlineSmall?.copyWith(color: Colors.white)),
            const SizedBox(height: 8),
            Text(
                'Hãy để AI đồng hành và tạo nên những chuyến đi đáng nhớ nhất.',
                style: context.tt.bodyMedium
                    ?.copyWith(color: Colors.white.withValues(alpha: 0.9))),
            const SizedBox(height: VSpace.lg),
            Wrap(spacing: 10, runSpacing: 10, children: [
              VButton(
                  label: 'Lên kế hoạch ngay',
                  icon: Icons.rocket_launch_rounded,
                  onPressed: () => context.push('/planner')),
              TapScale(
                onTap: () => context.push('/community'),
                child: Container(
                  height: 52,
                  padding: const EdgeInsets.symmetric(horizontal: 22),
                  alignment: Alignment.center,
                  decoration: BoxDecoration(
                    borderRadius: BorderRadius.circular(VRadius.pill),
                    border: Border.all(color: Colors.white70, width: 1.5),
                  ),
                  child: Text('Khám phá cộng đồng',
                      style:
                          context.tt.labelLarge?.copyWith(color: Colors.white)),
                ),
              ),
            ]),
          ]),
        ),
      );
}
