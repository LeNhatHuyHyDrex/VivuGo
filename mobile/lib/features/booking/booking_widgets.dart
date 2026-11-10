import 'dart:async';

import 'package:flutter/material.dart';

import '../../core/widgets/widgets.dart';

/// Coloured pill used for booking / reservation statuses.
class StatusChip extends StatelessWidget {
  const StatusChip(
      {super.key, required this.label, required this.color, this.icon});
  final String label;
  final Color color;
  final IconData? icon;

  @override
  Widget build(BuildContext context) {
    final fg = context.isDark ? Color.lerp(color, Colors.white, 0.25)! : color;
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
      decoration: BoxDecoration(
        color: color.withValues(alpha: context.isDark ? 0.2 : 0.12),
        borderRadius: BorderRadius.circular(VRadius.pill),
      ),
      child: Row(mainAxisSize: MainAxisSize.min, children: [
        if (icon != null) ...[
          Icon(icon, size: 13, color: fg),
          const SizedBox(width: 4)
        ],
        Flexible(
            child: Text(label,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: context.tt.labelSmall
                    ?.copyWith(color: fg, letterSpacing: 0.1))),
      ]),
    );
  }
}

/// Live "Còn mm:ss" countdown for a payment hold; calls [onExpired] once at zero.
class HoldCountdown extends StatefulWidget {
  const HoldCountdown(
      {super.key, required this.expiresAt, this.onExpired, this.style});
  final DateTime expiresAt;
  final VoidCallback? onExpired;
  final TextStyle? style;

  @override
  State<HoldCountdown> createState() => _HoldCountdownState();
}

class _HoldCountdownState extends State<HoldCountdown> {
  Timer? _timer;
  bool _fired = false;

  Duration get _left => widget.expiresAt.difference(DateTime.now());

  @override
  void initState() {
    super.initState();
    if (!_left.isNegative && _left > Duration.zero) {
      _timer = Timer.periodic(const Duration(seconds: 1), (_) => _tick());
    }
  }

  void _tick() {
    if (!mounted) return;
    if (_left <= Duration.zero) {
      _timer?.cancel();
      if (!_fired) {
        _fired = true;
        widget.onExpired?.call();
      }
    }
    setState(() {});
  }

  @override
  void dispose() {
    _timer?.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final left = _left;
    if (left <= Duration.zero) {
      return Text('Hết hạn giữ phòng', style: widget.style);
    }
    String two(int n) => n.toString().padLeft(2, '0');
    final h = left.inHours;
    final text = h > 0
        ? '$h:${two(left.inMinutes % 60)}:${two(left.inSeconds % 60)}'
        : '${two(left.inMinutes)}:${two(left.inSeconds % 60)}';
    return Text('Còn $text để thanh toán', style: widget.style);
  }
}

/// "Label ............ value" row for summaries and price breakdowns.
class InfoRow extends StatelessWidget {
  const InfoRow(this.label, this.value,
      {super.key, this.strong = false, this.valueColor, this.icon});
  final String label;
  final String value;
  final bool strong;
  final Color? valueColor;
  final IconData? icon;

  @override
  Widget build(BuildContext context) {
    final c = context.vc;
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 5),
      child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
        if (icon != null) ...[
          Icon(icon, size: 18, color: c.textMuted),
          const SizedBox(width: 8)
        ],
        Expanded(
          child: Text(label,
              style: strong
                  ? context.tt.titleSmall
                  : context.tt.bodyMedium?.copyWith(color: c.textMuted)),
        ),
        const SizedBox(width: 12),
        Flexible(
          child: Text(
            value,
            textAlign: TextAlign.right,
            style: (strong ? context.tt.titleMedium : context.tt.bodyMedium)
                ?.copyWith(
                    color: valueColor ?? c.text,
                    fontWeight: strong ? FontWeight.w800 : FontWeight.w600),
          ),
        ),
      ]),
    );
  }
}

/// Small titled card section.
class SectionCard extends StatelessWidget {
  const SectionCard(
      {super.key,
      required this.title,
      required this.child,
      this.trailing,
      this.icon});
  final String title;
  final Widget child;
  final Widget? trailing;
  final IconData? icon;

  @override
  Widget build(BuildContext context) => VCard(
        shadow: false,
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Row(children: [
            if (icon != null) ...[
              Icon(icon, size: 18, color: context.vc.primaryText),
              const SizedBox(width: 8)
            ],
            Expanded(child: Text(title, style: context.tt.titleSmall)),
            if (trailing != null) trailing!,
          ]),
          const SizedBox(height: VSpace.sm),
          child,
        ]),
      );
}

/// "Thứ 2, 14/10 → Thứ 4, 16/10 · 2 đêm"
String stayRangeLabel(DateTime? checkIn, DateTime? checkOut, {int? nights}) {
  if (checkIn == null || checkOut == null) return 'Chưa có ngày';
  final n = nights ?? checkOut.difference(checkIn).inDays;
  return '${formatWeekday(checkIn)} → ${formatWeekday(checkOut)} · $n đêm';
}

/// Simple confirm dialog; resolves to true when confirmed.
Future<bool> confirmDialog(
  BuildContext context, {
  required String title,
  required String message,
  String confirmLabel = 'Đồng ý',
  bool danger = false,
}) async {
  final result = await showDialog<bool>(
    context: context,
    builder: (ctx) => AlertDialog(
      title: Text(title),
      content: Text(message),
      actions: [
        TextButton(
            onPressed: () => Navigator.pop(ctx, false),
            child: const Text('Không')),
        TextButton(
          onPressed: () => Navigator.pop(ctx, true),
          style: danger
              ? TextButton.styleFrom(foregroundColor: VBrand.danger)
              : null,
          child: Text(confirmLabel),
        ),
      ],
    ),
  );
  return result ?? false;
}
