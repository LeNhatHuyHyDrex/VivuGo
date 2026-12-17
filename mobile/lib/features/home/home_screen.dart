import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_animate/flutter_animate.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/providers.dart';
import '../../core/widgets/widgets.dart';
import '../../data/catalog.dart';
import 'home_data.dart';
import 'featured_section.dart';
import 'for_you_section.dart';
import 'home_search_sheet.dart';
import 'home_sections.dart';

const heroImageUrl =
    'https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?auto=format&fit=crop&q=80&w=1200';

/// Home tab: full-bleed hero with the trip search card, then real catalog
/// carousels and compact marketing sections (web `pages/Home`).
class HomeScreen extends ConsumerStatefulWidget {
  const HomeScreen({super.key});

  @override
  ConsumerState<HomeScreen> createState() => _HomeScreenState();
}

class _HomeScreenState extends ConsumerState<HomeScreen> {
  final _scroll = ScrollController();
  final _offset = ValueNotifier<double>(0);
  TripSearch _search = const TripSearch();

  @override
  void initState() {
    super.initState();
    _scroll.addListener(
        () => _offset.value = _scroll.hasClients ? _scroll.offset : 0);
  }

  @override
  void dispose() {
    _scroll.dispose();
    _offset.dispose();
    super.dispose();
  }

  Future<void> _openSearch() async {
    final result = await showTripSearchSheet(context, _search);
    if (result == null || !mounted) return;
    setState(() => _search = result);
    context.push(result.plannerLocation);
  }

  Future<void> _refresh() async {
    ref.invalidate(siteSettingsProvider);
    ref.invalidate(testimonialsProvider);
    ref.invalidate(catalogListProvider);
    ref.invalidate(forYouProvider);
    ref.invalidate(featuredProvider);
    await ref
        .read(siteSettingsProvider.future)
        .catchError((_) => const SiteSettings());
  }

  @override
  Widget build(BuildContext context) {
    final c = context.vc;
    final settings =
        ref.watch(siteSettingsProvider).valueOrNull ?? const SiteSettings();
    final name = ref.watch(sessionProvider).profile?.displayName;
    final top = MediaQuery.paddingOf(context).top;

    return ValueListenableBuilder<double>(
      valueListenable: _offset,
      builder: (context, offset, child) {
        final t = ((offset - 140) / 100).clamp(0.0, 1.0);
        final lightIcons = t < 0.5 || context.isDark;
        return AnnotatedRegion<SystemUiOverlayStyle>(
          value: lightIcons
              ? SystemUiOverlayStyle.light
              : SystemUiOverlayStyle.dark,
          child: Stack(children: [
            child!,
            Positioned(
                left: 0,
                right: 0,
                top: 0,
                child: _TopBar(progress: t, topInset: top)),
          ]),
        );
      },
      child: ColoredBox(
        color: c.bg,
        child: RefreshIndicator(
          edgeOffset: top + 56,
          onRefresh: _refresh,
          child: CustomScrollView(
            controller: _scroll,
            physics: const AlwaysScrollableScrollPhysics(
                parent: BouncingScrollPhysics()),
            slivers: [
              SliverToBoxAdapter(
                child: _Hero(
                  settings: settings,
                  search: _search,
                  userName: name,
                  offset: _offset,
                  topInset: top,
                  onSearch: _openSearch,
                ),
              ),
              if (settings.hasAnnouncement)
                SliverToBoxAdapter(
                    child: AnnouncementBanner(settings: settings)),
              const SliverToBoxAdapter(child: QuickActions()),
              const SliverToBoxAdapter(child: FeaturedSection()),
              const SliverToBoxAdapter(child: ForYouSection()),
              const SliverToBoxAdapter(child: HomeSections()),
              const SliverToBoxAdapter(
                  child: SizedBox(height: VSpace.navClearance)),
            ],
          ),
        ),
      ),
    );
  }
}

class _TopBar extends ConsumerWidget {
  const _TopBar({required this.progress, required this.topInset});
  final double progress;
  final double topInset;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final c = context.vc;
    final solid = progress > 0.5;
    return Container(
      padding:
          EdgeInsets.fromLTRB(VSpace.gutter, topInset + 8, VSpace.gutter, 8),
      decoration: BoxDecoration(
        color: c.bg.withValues(alpha: progress),
        border: Border(
            bottom: BorderSide(color: c.border.withValues(alpha: progress))),
      ),
      child: Row(children: [
        if (ref.watch(siteSettingsProvider).valueOrNull?.logoUrl case final String logoUrl)
          SizedBox(width: 72, height: 36, child: Image.network(logoUrl,
              fit: BoxFit.contain, errorBuilder: (_, __, ___) => Text('VivuGo',
                  style: context.tt.titleMedium?.copyWith(color: Color.lerp(Colors.white, c.text, progress), fontWeight: FontWeight.w800))))
        else
          Text('VivuGo', style: context.tt.titleMedium?.copyWith(
              color: Color.lerp(Colors.white, c.text, progress), fontWeight: FontWeight.w800)),
        const Spacer(),
        VIconButton(
          icon: context.isDark
              ? Icons.light_mode_rounded
              : Icons.dark_mode_rounded,
          tooltip: 'Đổi giao diện sáng/tối',
          onImage: !solid,
          onPressed: () => ref
              .read(themeModeProvider.notifier)
              .toggle(Theme.of(context).brightness),
        ),
        const SizedBox(width: 8),
        VIconButton(
          icon: Icons.notifications_none_rounded,
          tooltip: 'Thông báo',
          onImage: !solid,
          onPressed: () => context.push('/notifications'),
        ),
        const SizedBox(width: 8),
        VIconButton(
          icon: Icons.auto_awesome_rounded,
          tooltip: 'Trợ lý AI',
          onImage: !solid,
          onPressed: () => context.push('/chat'),
        ),
      ]),
    );
  }
}

class _Hero extends StatelessWidget {
  const _Hero({
    required this.settings,
    required this.search,
    required this.userName,
    required this.offset,
    required this.topInset,
    required this.onSearch,
  });

  final SiteSettings settings;
  final TripSearch search;
  final String? userName;
  final ValueNotifier<double> offset;
  final double topInset;
  final VoidCallback onSearch;

  @override
  Widget build(BuildContext context) {
    final h = MediaQuery.sizeOf(context).height;
    final title =
        settings.heroTitle.replaceAll(RegExp(r'\s*\n\s*'), ' ').toUpperCase();
    final greeting = (userName ?? '').trim();

    return ClipRect(
      child: ConstrainedBox(
        constraints: BoxConstraints(minHeight: (h * 0.78).clamp(520.0, 760.0)),
        child: Stack(children: [
          Positioned.fill(
            child: ValueListenableBuilder<double>(
              valueListenable: offset,
              builder: (_, o, child) => Transform.translate(
                offset: Offset(0, o.clamp(0.0, 600.0) * 0.35),
                child: child,
              ),
              child: Stack(fit: StackFit.expand, children: [
                const NetImage(heroImageUrl, showPlaceholderLabel: false),
                const DecoratedBox(
                    decoration: BoxDecoration(gradient: VBrand.heroScrim)),
                DecoratedBox(
                    decoration: BoxDecoration(
                        color: Colors.black.withValues(alpha: 0.18))),
              ]),
            ),
          ),
          ValueListenableBuilder<double>(
            valueListenable: offset,
            builder: (_, o, child) =>
                Opacity(opacity: (1 - o / 420).clamp(0.0, 1.0), child: child),
            child: Padding(
              padding: EdgeInsets.fromLTRB(
                  VSpace.gutter, topInset + 88, VSpace.gutter, VSpace.xl),
              child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  mainAxisAlignment: MainAxisAlignment.end,
                  children: [
                    if (greeting.isNotEmpty)
                      Text('Xin chào, $greeting',
                              style: context.tt.titleSmall
                                  ?.copyWith(color: Colors.white70))
                          .animate()
                          .fadeIn(duration: 300.ms),
                    const SizedBox(height: 6),
                    Text(
                      title,
                      style: context.tt.displaySmall?.copyWith(
                        color: Colors.white,
                        fontSize: 32,
                        height: 1.12,
                        fontWeight: FontWeight.w800,
                        shadows: const [
                          Shadow(color: Color(0x66000000), blurRadius: 12)
                        ],
                      ),
                    )
                        .animate()
                        .fadeIn(duration: 400.ms)
                        .slideY(begin: .08, curve: Curves.easeOutCubic),
                    const SizedBox(height: VSpace.sm),
                    Text(settings.heroSubtitle,
                            style: context.tt.bodyLarge?.copyWith(
                                color: Colors.white.withValues(alpha: 0.9)))
                        .animate(delay: 120.ms)
                        .fadeIn(duration: 400.ms),
                    const SizedBox(height: VSpace.lg),
                    _SearchCard(search: search, onTap: onSearch)
                        .animate(delay: 220.ms)
                        .fadeIn(duration: 400.ms)
                        .slideY(begin: .1),
                    const SizedBox(height: VSpace.sm),
                    SizedBox(
                      width: double.infinity,
                      child: TapScale(
                        onTap: () => context.go('/explore'),
                        haptic: true,
                        child: Container(
                          height: 48,
                          alignment: Alignment.center,
                          decoration: BoxDecoration(
                            borderRadius: BorderRadius.circular(VRadius.pill),
                            border: Border.all(
                                color: Colors.white.withValues(alpha: 0.7),
                                width: 1.5),
                          ),
                          child: Row(mainAxisSize: MainAxisSize.min, children: [
                            const Icon(Icons.explore_rounded,
                                color: Colors.white, size: 20),
                            const SizedBox(width: 8),
                            Text('Khám phá ngay',
                                style: context.tt.labelLarge
                                    ?.copyWith(color: Colors.white)),
                          ]),
                        ),
                      ),
                    ).animate(delay: 300.ms).fadeIn(duration: 400.ms),
                  ]),
            ),
          ),
        ]),
      ),
    );
  }
}

class _SearchCard extends StatelessWidget {
  const _SearchCard({required this.search, required this.onTap});
  final TripSearch search;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final c = context.vc;
    final dest = search.destination.trim();
    return GlassPanel(
      radius: VRadius.lg,
      padding: const EdgeInsets.all(VSpace.sm),
      child: Column(mainAxisSize: MainAxisSize.min, children: [
        TapScale(
          onTap: onTap,
          child: Row(children: [
            Expanded(
                child: _Cell(
                    icon: Icons.place_outlined,
                    label: 'Điểm đến',
                    value: dest.isEmpty ? 'Chọn nơi đến' : dest,
                    filled: dest.isNotEmpty)),
            Container(width: 1, height: 32, color: c.border),
            Expanded(
                child: _Cell(
                    icon: Icons.account_balance_wallet_outlined,
                    label: 'Ngân sách',
                    value: search.budgetLabel ?? 'Chọn mức',
                    filled: search.budgetLabel != null)),
            Container(width: 1, height: 32, color: c.border),
            Expanded(
                child: _Cell(
                    icon: Icons.group_outlined,
                    label: 'Số khách',
                    value: '${search.guests} khách',
                    filled: true)),
          ]),
        ),
        const SizedBox(height: VSpace.sm),
        VButton(
            label: 'Tìm kiếm',
            icon: Icons.search_rounded,
            expand: true,
            onPressed: onTap),
      ]),
    );
  }
}

class _Cell extends StatelessWidget {
  const _Cell(
      {required this.icon,
      required this.label,
      required this.value,
      required this.filled});
  final IconData icon;
  final String label;
  final String value;
  final bool filled;

  @override
  Widget build(BuildContext context) {
    final c = context.vc;
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Row(children: [
          Icon(icon, size: 14, color: c.primaryText),
          const SizedBox(width: 4),
          Flexible(
              child: Text(label,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: context.tt.labelSmall?.copyWith(color: c.textMuted))),
        ]),
        const SizedBox(height: 2),
        Text(value,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: context.tt.labelLarge
                ?.copyWith(fontSize: 13, color: filled ? c.text : c.textMuted)),
      ]),
    );
  }
}
