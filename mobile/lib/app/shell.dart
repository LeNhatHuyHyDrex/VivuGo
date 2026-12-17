import 'package:connectivity_plus/connectivity_plus.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../core/widgets/widgets.dart';

/// True while the device has no network. Defaults to online when the plugin
/// is unavailable (tests, unsupported platforms).
final isOfflineProvider = StreamProvider.autoDispose<bool>((ref) async* {
  bool offline(List<ConnectivityResult> r) =>
      r.isEmpty || r.every((e) => e == ConnectivityResult.none);
  try {
    yield offline(await Connectivity().checkConnectivity());
    yield* Connectivity().onConnectivityChanged.map(offline);
  } catch (_) {
    yield false;
  }
});

/// Root scaffold for the 4 tab branches + the centre "AI" planner button.
///
/// Tab screens draw edge-to-edge behind the floating glass bar, so their
/// scrollables must end with `VSpace.navClearance` bottom padding.
class AppShell extends ConsumerWidget {
  const AppShell({super.key, required this.shell});
  final StatefulNavigationShell shell;

  static const _tabs = <({IconData icon, IconData active, String label})>[
    (icon: Icons.home_outlined, active: Icons.home_rounded, label: 'Trang chủ'),
    (
      icon: Icons.explore_outlined,
      active: Icons.explore_rounded,
      label: 'Khám phá'
    ),
    (
      icon: Icons.luggage_outlined,
      active: Icons.luggage_rounded,
      label: 'Chuyến đi'
    ),
    (
      icon: Icons.person_outline_rounded,
      active: Icons.person_rounded,
      label: 'Tài khoản'
    ),
  ];

  void _go(int index) {
    HapticFeedback.selectionClick();
    shell.goBranch(index, initialLocation: index == shell.currentIndex);
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final bottomInset = MediaQuery.paddingOf(context).bottom;
    final offline = ref.watch(isOfflineProvider).valueOrNull ?? false;
    return Scaffold(
      extendBody: true,
      body: Column(children: [
        if (offline) const _OfflineBanner(),
        // The banner already covers the status bar, so the tab content must not pad for it again.
        Expanded(
            child: offline
                ? MediaQuery.removePadding(
                    context: context, removeTop: true, child: shell)
                : shell),
      ]),
      bottomNavigationBar: Padding(
        padding:
            EdgeInsets.fromLTRB(12, 0, 12, bottomInset > 0 ? bottomInset : 12),
        child: GlassPanel(
          radius: VRadius.xl,
          child: MediaQuery.withClampedTextScaling(
            maxScaleFactor: 1.3,
            child: ConstrainedBox(
              constraints: const BoxConstraints(minHeight: 68),
              child: IntrinsicHeight(
                child: Row(children: [
                  _NavItem(
                      tab: _tabs[0],
                      selected: shell.currentIndex == 0,
                      onTap: () => _go(0)),
                  _NavItem(
                      tab: _tabs[1],
                      selected: shell.currentIndex == 1,
                      onTap: () => _go(1)),
                  const _PlannerButton(),
                  _NavItem(
                      tab: _tabs[2],
                      selected: shell.currentIndex == 2,
                      onTap: () => _go(2)),
                  _NavItem(
                      tab: _tabs[3],
                      selected: shell.currentIndex == 3,
                      onTap: () => _go(3)),
                ]),
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class _OfflineBanner extends StatelessWidget {
  const _OfflineBanner();

  @override
  Widget build(BuildContext context) {
    final c = context.vc;
    final dark = context.isDark;
    return Semantics(
      liveRegion: true,
      child: Container(
        width: double.infinity,
        color: dark ? c.surface2 : const Color(0xFFFEF3C7),
        padding: EdgeInsets.fromLTRB(VSpace.gutter,
            MediaQuery.paddingOf(context).top + 6, VSpace.gutter, 6),
        child: Row(mainAxisAlignment: MainAxisAlignment.center, children: [
          Icon(Icons.cloud_off_rounded,
              size: 16, color: dark ? VBrand.warning : const Color(0xFF92400E)),
          const SizedBox(width: 8),
          Flexible(
            child: Text(
              'Đang ngoại tuyến — hiển thị dữ liệu đã lưu',
              style: context.tt.labelMedium?.copyWith(
                  color: dark ? c.text : const Color(0xFF92400E),
                  fontWeight: FontWeight.w700),
            ),
          ),
        ]),
      ),
    );
  }
}

class _NavItem extends StatelessWidget {
  const _NavItem(
      {required this.tab, required this.selected, required this.onTap});
  final ({IconData icon, IconData active, String label}) tab;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final c = context.vc;
    final color = selected ? c.primaryText : c.textMuted;
    return Expanded(
      child: Semantics(
        button: true,
        selected: selected,
        label: tab.label,
        child: TapScale(
          onTap: onTap,
          scale: 0.92,
          child: Column(mainAxisAlignment: MainAxisAlignment.center, children: [
            AnimatedContainer(
              duration: const Duration(milliseconds: 220),
              curve: Curves.easeOutCubic,
              padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 4),
              decoration: BoxDecoration(
                color: selected ? c.primarySoft : Colors.transparent,
                borderRadius: BorderRadius.circular(VRadius.pill),
              ),
              child: Icon(selected ? tab.active : tab.icon,
                  color: color, size: 24),
            ),
            const SizedBox(height: 3),
            Text(tab.label,
                maxLines: 1,
                overflow: TextOverflow.fade,
                softWrap: false,
                style: context.tt.labelSmall?.copyWith(
                  color: color,
                  fontWeight: selected ? FontWeight.w800 : FontWeight.w600,
                  letterSpacing: 0,
                )),
          ]),
        ),
      ),
    );
  }
}

class _PlannerButton extends StatelessWidget {
  const _PlannerButton();

  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.symmetric(horizontal: 6),
        child: Semantics(
          button: true,
          label: 'Lập kế hoạch với AI',
          child: TapScale(
            onTap: () => context.push('/planner'),
            haptic: true,
            scale: 0.9,
            child: Container(
              width: 56,
              height: 56,
              decoration: BoxDecoration(
                gradient: VBrand.gradient,
                shape: BoxShape.circle,
                boxShadow: [
                  BoxShadow(
                      color: VBrand.primary.withValues(alpha: 0.45),
                      blurRadius: 18,
                      offset: const Offset(0, 6))
                ],
              ),
              child: const Icon(Icons.auto_awesome_rounded,
                  color: VBrand.onPrimary, size: 26),
            ),
          ),
        ),
      );
}
