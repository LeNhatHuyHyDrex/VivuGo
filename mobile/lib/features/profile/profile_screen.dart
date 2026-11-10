import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/auth/session.dart';
import '../../core/providers.dart';
import '../../core/widgets/widgets.dart';
import 'profile_repository.dart';

const _roleLabels = <String, String>{
  'USER': 'Du khách',
  'TRAVELER': 'Du khách',
  'PARTNER': 'Đối tác',
  'ADMIN': 'Quản trị viên',
  'MODERATOR': 'Kiểm duyệt viên',
};

/// Tài khoản tab: guest landing or the signed-in account hub.
class ProfileScreen extends ConsumerWidget {
  const ProfileScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final session = ref.watch(sessionProvider);
    return Scaffold(
      body: session.isAuthenticated
          ? const _SignedInView()
          : session.status == SessionStatus.loading
              ? const Center(child: CircularProgressIndicator())
              : const _GuestView(),
    );
  }
}

// ---------------------------------------------------------------- guest

class _GuestView extends StatelessWidget {
  const _GuestView();

  @override
  Widget build(BuildContext context) {
    final top = MediaQuery.paddingOf(context).top;
    return ListView(
      padding: EdgeInsets.zero,
      children: [
        Container(
          padding: EdgeInsets.fromLTRB(VSpace.xl, top + 36, VSpace.xl, 44),
          decoration: const BoxDecoration(
            gradient: VBrand.gradient,
            borderRadius:
                BorderRadius.vertical(bottom: Radius.circular(VRadius.xl)),
          ),
          child: Column(children: [
            Container(
              width: 76,
              height: 76,
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(
                  color: Colors.white, borderRadius: BorderRadius.circular(24)),
              child: Image.asset('assets/images/logo.png',
                  errorBuilder: (_, __, ___) => const Icon(
                      Icons.travel_explore_rounded,
                      color: VBrand.primaryDeep)),
            ),
            const SizedBox(height: VSpace.md),
            Text('Chào mừng đến VivuGo',
                textAlign: TextAlign.center,
                style: context.tt.headlineSmall?.copyWith(
                    color: VBrand.onPrimary, fontWeight: FontWeight.w800)),
            const SizedBox(height: 6),
            Text(
                'Đăng nhập để lưu chuyến đi, đặt chỗ và nhận gợi ý riêng cho bạn.',
                textAlign: TextAlign.center,
                style: context.tt.bodyMedium
                    ?.copyWith(color: const Color(0xFF0B3B39))),
            const SizedBox(height: VSpace.lg),
            Row(children: [
              Expanded(
                  child: _OnBrandButton(
                      label: 'Đăng nhập',
                      filled: true,
                      onTap: () => context.push('/auth'))),
              const SizedBox(width: VSpace.sm),
              Expanded(
                  child: _OnBrandButton(
                      label: 'Đăng ký',
                      filled: false,
                      onTap: () => context.push('/auth?mode=register'))),
            ]),
          ]),
        ),
        const SizedBox(height: VSpace.md),
        const _Group(title: 'Khám phá', children: [
          _MenuTile(
              icon: Icons.smart_toy_outlined,
              label: 'Trợ lý AI',
              route: '/chat'),
          _MenuTile(
              icon: Icons.newspaper_rounded,
              label: 'Tin tức du lịch',
              route: '/news'),
          _MenuTile(
              icon: Icons.groups_outlined,
              label: 'Cộng đồng',
              route: '/community'),
        ]),
        const _Group(title: 'Ứng dụng', children: [
          _ThemeTile(),
          _MenuTile(
              icon: Icons.settings_outlined,
              label: 'Cài đặt',
              route: '/settings'),
        ]),
        const SizedBox(height: VSpace.navClearance),
      ],
    );
  }
}

class _OnBrandButton extends StatelessWidget {
  const _OnBrandButton(
      {required this.label, required this.filled, required this.onTap});
  final String label;
  final bool filled;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    const ink = VBrand.onPrimary;
    return TapScale(
      onTap: onTap,
      haptic: true,
      child: Container(
        height: 48,
        alignment: Alignment.center,
        decoration: BoxDecoration(
          color: filled ? Colors.white : Colors.transparent,
          borderRadius: BorderRadius.circular(VRadius.pill),
          border: filled
              ? null
              : Border.all(color: ink.withValues(alpha: 0.6), width: 1.5),
        ),
        child: Text(label, style: context.tt.labelLarge?.copyWith(color: ink)),
      ),
    );
  }
}

// ------------------------------------------------------------ signed in

class _SignedInView extends ConsumerWidget {
  const _SignedInView();

  Future<void> _confirmSignOut(BuildContext context, WidgetRef ref) async {
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Đăng xuất?'),
        content:
            const Text('Bạn sẽ cần đăng nhập lại để xem chuyến đi và đặt chỗ.'),
        actions: [
          TextButton(
              onPressed: () => Navigator.pop(ctx, false),
              child: const Text('Ở lại')),
          TextButton(
            onPressed: () => Navigator.pop(ctx, true),
            child:
                const Text('Đăng xuất', style: TextStyle(color: VBrand.danger)),
          ),
        ],
      ),
    );
    if (ok == true) await ref.read(sessionProvider).signOut();
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final session = ref.watch(sessionProvider);
    final me = ref.watch(meProfileProvider).valueOrNull;
    final top = MediaQuery.paddingOf(context).top;
    final roles = session.profile?.roles ?? const <String>[];
    final name = me?.displayName ??
        session.profile?.displayName ??
        me?.email ??
        session.profile?.email ??
        'Bạn';
    final email = me?.email ?? session.profile?.email;

    return RefreshIndicator(
      onRefresh: () async {
        ref.invalidate(meProfileProvider);
        await ref
            .read(meProfileProvider.future)
            .catchError((_) => const MeProfile(id: ''));
      },
      child: ListView(
        padding: EdgeInsets.zero,
        physics: const AlwaysScrollableScrollPhysics(),
        children: [
          Container(
            padding: EdgeInsets.fromLTRB(
                VSpace.gutter + 4, top + 28, VSpace.gutter + 4, VSpace.xl),
            decoration: const BoxDecoration(
              gradient: VBrand.gradient,
              borderRadius:
                  BorderRadius.vertical(bottom: Radius.circular(VRadius.xl)),
            ),
            child: Row(children: [
              ProfileAvatar(
                  url: me?.avatarUrl, name: name, size: 72, ring: true),
              const SizedBox(width: VSpace.md),
              Expanded(
                child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(name,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: context.tt.titleLarge?.copyWith(
                              color: VBrand.onPrimary,
                              fontWeight: FontWeight.w800)),
                      if (email != null)
                        Text(email,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: context.tt.bodySmall
                                ?.copyWith(color: const Color(0xFF0B3B39))),
                      const SizedBox(height: 8),
                      Wrap(spacing: 6, runSpacing: 4, children: [
                        for (final r in roles.toSet())
                          VBadge(_roleLabels[r] ?? r,
                              color: VBrand.onPrimary,
                              background: Colors.white.withValues(alpha: 0.75)),
                      ]),
                    ]),
              ),
            ]),
          ),
          const SizedBox(height: VSpace.md),
          const _Group(title: 'Tài khoản', children: [
            _MenuTile(
                icon: Icons.edit_outlined,
                label: 'Chỉnh sửa hồ sơ',
                route: '/profile/edit'),
            _MenuTile(
                icon: Icons.favorite_border_rounded,
                label: 'Yêu thích',
                route: '/favorites'),
            _MenuTile(
                icon: Icons.tune_rounded,
                label: 'Sở thích du lịch',
                route: '/preferences'),
            _MenuTile(
                icon: Icons.fact_check_outlined,
                label: 'Khảo sát sở thích',
                route: '/survey'),
            _MenuTile(
                icon: Icons.notifications_none_rounded,
                label: 'Thông báo',
                route: '/notifications'),
          ]),
          const _Group(title: 'Hoạt động', children: [
            _MenuTile(
                icon: Icons.luggage_outlined,
                label: 'Chuyến đi của tôi',
                route: '/trips',
                go: true),
            _MenuTile(
                icon: Icons.hotel_outlined,
                label: 'Đặt phòng của tôi',
                route: '/bookings'),
            _MenuTile(
                icon: Icons.restaurant_menu_rounded,
                label: 'Đặt bàn của tôi',
                route: '/reservations'),
            _MenuTile(
                icon: Icons.rate_review_outlined,
                label: 'Đánh giá của tôi',
                route: '/reviews/mine'),
            _MenuTile(
                icon: Icons.smart_toy_outlined,
                label: 'Trợ lý AI',
                route: '/chat'),
            _MenuTile(
                icon: Icons.storefront_outlined,
                label: 'Trở thành đối tác',
                route: '/partner'),
          ]),
          _Group(title: 'Ứng dụng', children: [
            const _ThemeTile(),
            const _MenuTile(
                icon: Icons.settings_outlined,
                label: 'Cài đặt',
                route: '/settings'),
            _MenuTile(
              icon: Icons.logout_rounded,
              label: 'Đăng xuất',
              danger: true,
              onTap: () => _confirmSignOut(context, ref),
            ),
          ]),
          const SizedBox(height: VSpace.navClearance),
        ],
      ),
    );
  }
}

/// Circular avatar with an initial fallback (never a fake photo).
class ProfileAvatar extends StatelessWidget {
  const ProfileAvatar(
      {super.key,
      required this.url,
      required this.name,
      this.size = 56,
      this.ring = false});

  final String? url;
  final String name;
  final double size;
  final bool ring;

  @override
  Widget build(BuildContext context) {
    final trimmed = name.trim();
    final initial =
        trimmed.isEmpty ? '?' : trimmed.characters.first.toUpperCase();
    final hasPhoto = (url ?? '').isNotEmpty;
    return Container(
      width: size,
      height: size,
      padding: ring ? const EdgeInsets.all(3) : EdgeInsets.zero,
      decoration: BoxDecoration(
          shape: BoxShape.circle, color: ring ? Colors.white : null),
      child: ClipOval(
        child: hasPhoto
            ? NetImage(url,
                width: size,
                height: size,
                showPlaceholderLabel: false,
                placeholderIcon: Icons.person_rounded)
            : Container(
                color: context.vc.primarySoft,
                alignment: Alignment.center,
                child: Text(initial,
                    style: context.tt.titleLarge?.copyWith(
                        color: context.vc.primaryText, fontSize: size * 0.4)),
              ),
      ),
    );
  }
}

// -------------------------------------------------------------- pieces

class _Group extends StatelessWidget {
  const _Group({required this.title, required this.children});
  final String title;
  final List<Widget> children;

  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.fromLTRB(
            VSpace.gutter, VSpace.xs, VSpace.gutter, VSpace.sm),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(4, VSpace.sm, 0, VSpace.xs),
            child: Text(title.toUpperCase(),
                style: context.tt.labelSmall?.copyWith(
                    color: context.vc.textMuted, letterSpacing: 0.8)),
          ),
          VCard(
            padding: EdgeInsets.zero,
            shadow: false,
            child: Column(children: [
              for (var i = 0; i < children.length; i++) ...[
                if (i > 0)
                  Divider(height: 1, indent: 56, color: context.vc.border),
                children[i],
              ],
            ]),
          ),
        ]),
      );
}

class _MenuTile extends StatelessWidget {
  const _MenuTile({
    required this.icon,
    required this.label,
    this.route,
    this.go = false,
    this.onTap,
    this.danger = false,
  });

  final IconData icon;
  final String label;
  final String? route;
  final bool go;
  final VoidCallback? onTap;
  final bool danger;

  @override
  Widget build(BuildContext context) {
    final c = context.vc;
    final color = danger ? VBrand.danger : c.text;
    return InkWell(
      onTap: onTap ??
          () {
            if (route == null) return;
            go ? context.go(route!) : context.push(route!);
          },
      child: ConstrainedBox(
        constraints: const BoxConstraints(minHeight: 54),
        child: Padding(
          padding:
              const EdgeInsets.symmetric(horizontal: VSpace.md, vertical: 8),
          child: Row(children: [
            Container(
              width: 34,
              height: 34,
              decoration: BoxDecoration(
                color: danger
                    ? VBrand.danger.withValues(alpha: 0.1)
                    : c.primarySoft,
                borderRadius: BorderRadius.circular(VRadius.sm),
              ),
              child: Icon(icon,
                  size: 19, color: danger ? VBrand.danger : c.primaryText),
            ),
            const SizedBox(width: VSpace.sm),
            Expanded(
                child: Text(label,
                    style: context.tt.titleSmall?.copyWith(color: color))),
            if (!danger) Icon(Icons.chevron_right_rounded, color: c.textMuted),
          ]),
        ),
      ),
    );
  }
}

class _ThemeTile extends ConsumerWidget {
  const _ThemeTile();

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final c = context.vc;
    final mode = ref.watch(themeModeProvider);
    Widget seg(ThemeMode value, IconData icon, String label) {
      final selected = mode == value;
      return Expanded(
        child: Semantics(
          button: true,
          selected: selected,
          label: label,
          child: GestureDetector(
            behavior: HitTestBehavior.opaque,
            onTap: () => ref.read(themeModeProvider.notifier).set(value),
            child: AnimatedContainer(
              duration: const Duration(milliseconds: 160),
              height: 40,
              decoration: BoxDecoration(
                gradient: selected ? VBrand.gradient : null,
                borderRadius: BorderRadius.circular(VRadius.pill),
              ),
              child:
                  Row(mainAxisAlignment: MainAxisAlignment.center, children: [
                Icon(icon,
                    size: 16, color: selected ? VBrand.onPrimary : c.textMuted),
                const SizedBox(width: 4),
                Flexible(
                  child: Text(label,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: context.tt.labelMedium?.copyWith(
                          color: selected ? VBrand.onPrimary : c.textMuted)),
                ),
              ]),
            ),
          ),
        ),
      );
    }

    return Padding(
      padding: const EdgeInsets.all(VSpace.md),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Row(children: [
          Icon(Icons.brightness_6_outlined, size: 20, color: c.primaryText),
          const SizedBox(width: VSpace.sm),
          Text('Giao diện', style: context.tt.titleSmall),
        ]),
        const SizedBox(height: VSpace.sm),
        Container(
          padding: const EdgeInsets.all(3),
          decoration: BoxDecoration(
              color: c.surface2,
              borderRadius: BorderRadius.circular(VRadius.pill)),
          child: Row(children: [
            seg(ThemeMode.light, Icons.light_mode_outlined, 'Sáng'),
            seg(ThemeMode.dark, Icons.dark_mode_outlined, 'Tối'),
            seg(ThemeMode.system, Icons.phone_android_rounded, 'Hệ thống'),
          ]),
        ),
      ]),
    );
  }
}
