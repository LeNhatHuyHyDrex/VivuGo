import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../core/providers.dart';
import '../../core/widgets/widgets.dart';
import 'site_contact.dart';

/// "Cài đặt": theme, public contact links, app info and sign-out.
class SettingsScreen extends ConsumerWidget {
  const SettingsScreen({super.key});

  static const _themeOptions = [
    (mode: ThemeMode.light, label: 'Sáng', icon: Icons.light_mode_outlined),
    (mode: ThemeMode.dark, label: 'Tối', icon: Icons.dark_mode_outlined),
    (
      mode: ThemeMode.system,
      label: 'Theo hệ thống',
      icon: Icons.brightness_auto_outlined
    ),
  ];

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final themeMode = ref.watch(themeModeProvider);
    final signedIn = ref.watch(sessionProvider).isAuthenticated;
    final c = context.vc;

    return Scaffold(
      appBar: const VAppBar(title: 'Cài đặt'),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(
            VSpace.gutter, VSpace.md, VSpace.gutter, VSpace.xxl),
        children: [
          _Section(
            title: 'Giao diện',
            child: Column(
              children: _divided(c, [
                for (final option in _themeOptions)
                  ListTile(
                    leading: Icon(option.icon, color: c.textMuted),
                    title: Text(option.label),
                    trailing: option.mode == themeMode
                        ? Icon(Icons.check_rounded, color: c.primaryText)
                        : null,
                    onTap: () =>
                        ref.read(themeModeProvider.notifier).set(option.mode),
                  ),
              ]),
            ),
          ),
          const SizedBox(height: VSpace.lg),
          _Section(
            title: 'Liên hệ & mạng xã hội',
            child: AsyncView<SiteContact>(
              value: ref.watch(siteContactProvider),
              compactError: true,
              onRetry: () => ref.invalidate(siteContactProvider),
              data: (contact) => _ContactRows(contact: contact),
            ),
          ),
          const SizedBox(height: VSpace.lg),
          _Section(
            title: 'Về VivuGo',
            child: Padding(
              padding: const EdgeInsets.all(VSpace.md),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text('VivuGo 0.1.0', style: context.tt.titleMedium),
                  const SizedBox(height: VSpace.xxs),
                  Text(
                    'Đồng hành cùng mọi hành trình: lên lịch trình bằng AI, tìm chỗ ở, xem thời tiết và đặt chỗ ngay trong chuyến đi.',
                    style: context.tt.bodySmall?.copyWith(color: c.textMuted),
                  ),
                ],
              ),
            ),
          ),
          if (signedIn) ...[
            const SizedBox(height: VSpace.lg),
            _Section(
              title: 'Gợi ý cá nhân hoá',
              child: ListTile(
                leading: Icon(Icons.fact_check_outlined, color: c.textMuted),
                title: const Text('Khảo sát sở thích'),
                trailing: const Icon(Icons.chevron_right_rounded),
                onTap: () => context.push('/survey'),
              ),
            ),
            const SizedBox(height: VSpace.lg),
            _Section(
              title: 'Tài khoản',
              child: ListTile(
                leading: const Icon(Icons.logout_rounded, color: VBrand.danger),
                title: Text('Đăng xuất',
                    style: context.tt.bodyLarge?.copyWith(
                        color: VBrand.danger, fontWeight: FontWeight.w600)),
                onTap: () => _confirmSignOut(context, ref),
              ),
            ),
          ],
        ],
      ),
    );
  }

  static Future<void> _confirmSignOut(
      BuildContext context, WidgetRef ref) async {
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: const Text('Đăng xuất?'),
        content: const Text('Bạn có chắc muốn đăng xuất khỏi VivuGo?'),
        actions: [
          TextButton(
              onPressed: () => Navigator.pop(dialogContext, false),
              child: const Text('Hủy')),
          TextButton(
            onPressed: () => Navigator.pop(dialogContext, true),
            child:
                const Text('Đăng xuất', style: TextStyle(color: VBrand.danger)),
          ),
        ],
      ),
    );
    if (confirmed != true) return;
    try {
      await ref.read(sessionProvider).signOut();
      if (context.mounted) showSnack(context, 'Đã đăng xuất.');
    } catch (_) {
      if (context.mounted) {
        showSnack(context, 'Không thể đăng xuất. Vui lòng thử lại.',
            error: true);
      }
    }
  }
}

/// Section title above a rounded card.
class _Section extends StatelessWidget {
  const _Section({required this.title, required this.child});

  final String title;
  final Widget child;

  @override
  Widget build(BuildContext context) => Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Padding(
            padding: const EdgeInsets.only(left: VSpace.xs, bottom: VSpace.xs),
            child: Text(title,
                style: context.tt.labelLarge
                    ?.copyWith(color: context.vc.textMuted)),
          ),
          VCard(
            padding: const EdgeInsets.symmetric(vertical: VSpace.xs),
            // ListTile needs a Material ancestor below the card's decoration.
            child: Material(type: MaterialType.transparency, child: child),
          ),
        ],
      );
}

List<Widget> _divided(VColors c, List<Widget> rows) {
  final out = <Widget>[];
  for (var i = 0; i < rows.length; i++) {
    if (i > 0) {
      out.add(Divider(
          height: 1, indent: VSpace.md, endIndent: VSpace.md, color: c.border));
    }
    out.add(rows[i]);
  }
  return out;
}

class _ContactRows extends StatelessWidget {
  const _ContactRows({required this.contact});

  final SiteContact contact;

  @override
  Widget build(BuildContext context) {
    final c = context.vc;
    final email = contact.email;
    final phone = contact.phone;
    final rows = <Widget>[
      if (email != null)
        _InfoRow(
          icon: Icons.mail_outline_rounded,
          label: 'Email',
          value: email,
          onTap: () => _open(context, Uri(scheme: 'mailto', path: email)),
        ),
      if (phone != null)
        _InfoRow(
          icon: Icons.call_outlined,
          label: 'Hotline',
          value: phone,
          onTap: () => _open(
              context,
              Uri(
                  scheme: 'tel',
                  path: phone.replaceAll(RegExp(r'[\s.-]'), ''))),
        ),
      if (contact.address != null)
        _InfoRow(
            icon: Icons.place_outlined,
            label: 'Địa chỉ',
            value: contact.address!),
      if (contact.workingHours != null)
        _InfoRow(
            icon: Icons.schedule_rounded,
            label: 'Giờ làm việc',
            value: contact.workingHours!),
      for (final social in contact.socials)
        _InfoRow(
          icon: Icons.link_rounded,
          label: social.label,
          value: social.url,
          onTap: () {
            final raw = social.url.trim();
            final parsed = Uri.tryParse(raw);
            final uri = (parsed != null && parsed.hasScheme)
                ? parsed
                : Uri.tryParse('https://$raw');
            if (uri != null &&
                (uri.scheme == 'https' || uri.scheme == 'http') &&
                uri.host.isNotEmpty) {
              _open(context, uri);
            } else {
              showSnack(context, 'Không mở được liên kết.', error: true);
            }
          },
        ),
    ];

    if (rows.isEmpty) {
      return Padding(
        padding: const EdgeInsets.all(VSpace.md),
        child: Text('Chưa cập nhật thông tin liên hệ.',
            style: context.tt.bodyMedium?.copyWith(color: c.textMuted)),
      );
    }
    return Column(children: _divided(c, rows));
  }

  static Future<void> _open(BuildContext context, Uri uri) async {
    try {
      final opened = await launchUrl(uri, mode: LaunchMode.externalApplication);
      if (!opened && context.mounted) {
        showSnack(context, 'Không mở được liên kết.', error: true);
      }
    } catch (_) {
      if (context.mounted) {
        showSnack(context, 'Không mở được liên kết.', error: true);
      }
    }
  }
}

class _InfoRow extends StatelessWidget {
  const _InfoRow(
      {required this.icon,
      required this.label,
      required this.value,
      this.onTap});

  final IconData icon;
  final String label;
  final String value;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final c = context.vc;
    return ListTile(
      leading: Icon(icon, color: c.textMuted),
      title: Text(label,
          style: context.tt.labelMedium?.copyWith(color: c.textMuted)),
      subtitle: Text(value,
          style: context.tt.bodyMedium
              ?.copyWith(color: onTap == null ? c.text : c.primaryText)),
      trailing: onTap == null
          ? null
          : Icon(Icons.open_in_new_rounded, size: 18, color: c.textMuted),
      onTap: onTap,
    );
  }
}
