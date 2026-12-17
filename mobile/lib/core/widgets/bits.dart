import 'package:flutter/material.dart';

import '../theme/tokens.dart';
import '../utils/format.dart';
import 'buttons.dart';

/// Section title row with an optional "Xem tất cả" action.
class SectionHeader extends StatelessWidget {
  const SectionHeader(
      {super.key,
      required this.title,
      this.subtitle,
      this.actionLabel = 'Xem tất cả',
      this.onAction,
      this.padding});
  final String title;
  final String? subtitle;
  final String actionLabel;
  final VoidCallback? onAction;
  final EdgeInsetsGeometry? padding;

  @override
  Widget build(BuildContext context) => Padding(
        padding: padding ??
            const EdgeInsets.fromLTRB(
                VSpace.gutter, VSpace.lg, VSpace.gutter, VSpace.sm),
        child: Row(crossAxisAlignment: CrossAxisAlignment.end, children: [
          Expanded(
            child:
                Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(title, style: context.tt.titleLarge),
              if (subtitle != null) ...[
                const SizedBox(height: 2),
                Text(subtitle!, style: context.tt.bodySmall),
              ],
            ]),
          ),
          if (onAction != null)
            TapScale(
              onTap: onAction,
              child: Padding(
                padding: const EdgeInsets.only(left: 8, bottom: 2),
                child: Row(mainAxisSize: MainAxisSize.min, children: [
                  Text(actionLabel,
                      style: context.tt.labelMedium
                          ?.copyWith(color: context.vc.primaryText)),
                  Icon(Icons.chevron_right_rounded,
                      size: 18, color: context.vc.primaryText),
                ]),
              ),
            ),
        ]),
      );
}

/// Pill filter chip (web `.chip`): teal filled when selected.
class VChip extends StatelessWidget {
  const VChip(
      {super.key,
      required this.label,
      this.selected = false,
      this.onTap,
      this.icon});
  final String label;
  final bool selected;
  final VoidCallback? onTap;
  final IconData? icon;

  @override
  Widget build(BuildContext context) {
    final c = context.vc;
    final fg = selected ? VBrand.onPrimary : c.text;
    return TapScale(
      onTap: onTap,
      haptic: true,
      child: AnimatedContainer(
        duration: const Duration(milliseconds: 180),
        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 9),
        decoration: BoxDecoration(
          gradient: selected ? VBrand.gradient : null,
          color: selected ? null : c.surface,
          borderRadius: BorderRadius.circular(VRadius.pill),
          border: Border.all(color: selected ? Colors.transparent : c.border),
        ),
        child: Row(mainAxisSize: MainAxisSize.min, children: [
          if (icon != null) ...[
            Icon(icon, size: 16, color: fg),
            const SizedBox(width: 6)
          ],
          Flexible(
            child: Text(label,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: context.tt.labelMedium?.copyWith(color: fg)),
          ),
        ]),
      ),
    );
  }
}

/// Horizontal scrolling row of [VChip]s with gutter padding.
class ChipRow extends StatelessWidget {
  const ChipRow(
      {super.key,
      required this.children,
      this.padding = const EdgeInsets.symmetric(horizontal: VSpace.gutter)});
  final List<Widget> children;
  final EdgeInsetsGeometry padding;

  @override
  Widget build(BuildContext context) => SingleChildScrollView(
        scrollDirection: Axis.horizontal,
        padding: padding,
        child: Row(children: [
          for (var i = 0; i < children.length; i++) ...[
            if (i > 0) const SizedBox(width: 8),
            children[i],
          ],
        ]),
      );
}

/// Small rounded label (tags such as "Đặt được", "Chỉ tham khảo").
class VBadge extends StatelessWidget {
  const VBadge(this.label,
      {super.key,
      this.color,
      this.background,
      this.icon,
      this.onImage = false});
  final String label;
  final Color? color;
  final Color? background;
  final IconData? icon;
  final bool onImage;

  @override
  Widget build(BuildContext context) {
    final c = context.vc;
    final fg = color ?? (onImage ? Colors.white : c.primaryText);
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
      decoration: BoxDecoration(
        color: background ??
            (onImage ? Colors.black.withValues(alpha: 0.45) : c.primarySoft),
        borderRadius: BorderRadius.circular(VRadius.pill),
      ),
      child: Row(mainAxisSize: MainAxisSize.min, children: [
        if (icon != null) ...[
          Icon(icon, size: 12, color: fg),
          const SizedBox(width: 4)
        ],
        Flexible(
          child: Text(label,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: context.tt.labelSmall
                  ?.copyWith(color: fg, letterSpacing: 0.1)),
        ),
      ]),
    );
  }
}

/// "★ 4,6 (120)" — hidden entirely when there is no rating (honest UI).
class RatingPill extends StatelessWidget {
  const RatingPill(
      {super.key, required this.rating, this.count, this.onImage = false});
  final double? rating;
  final int? count;
  final bool onImage;

  @override
  Widget build(BuildContext context) {
    if (rating == null || rating! <= 0) return const SizedBox.shrink();
    final c = context.vc;
    return Row(mainAxisSize: MainAxisSize.min, children: [
      const Icon(Icons.star_rounded, size: 16, color: VBrand.star),
      const SizedBox(width: 2),
      Text(formatRating(rating),
          style: context.tt.labelMedium?.copyWith(
              color: onImage ? Colors.white : c.text,
              fontWeight: FontWeight.w800)),
      if (count != null && count! > 0)
        Text(' ($count)',
            style: context.tt.labelMedium
                ?.copyWith(color: onImage ? Colors.white70 : c.textMuted)),
    ]);
  }
}

/// Labelled numeric stepper (guests, rooms…).
class Stepper2 extends StatelessWidget {
  const Stepper2(
      {super.key,
      required this.value,
      required this.onChanged,
      this.min = 1,
      this.max = 20});
  final int value;
  final ValueChanged<int> onChanged;
  final int min;
  final int max;

  @override
  Widget build(BuildContext context) =>
      Row(mainAxisSize: MainAxisSize.min, children: [
        VIconButton(
            icon: Icons.remove_rounded,
            size: 34,
            onPressed: value > min ? () => onChanged(value - 1) : null),
        SizedBox(
            width: 36,
            child: Text('$value',
                textAlign: TextAlign.center, style: context.tt.titleMedium)),
        VIconButton(
            icon: Icons.add_rounded,
            size: 34,
            onPressed: value < max ? () => onChanged(value + 1) : null),
      ]);
}

/// Thin top app bar used by pushed (non-tab) screens.
class VAppBar extends StatelessWidget implements PreferredSizeWidget {
  const VAppBar({super.key, this.title, this.actions, this.bottom});
  final String? title;
  final List<Widget>? actions;
  final PreferredSizeWidget? bottom;

  @override
  Size get preferredSize =>
      Size.fromHeight(56 + (bottom?.preferredSize.height ?? 0));

  @override
  Widget build(BuildContext context) => AppBar(
        title: title == null ? null : Text(title!),
        actions: [...?actions, const SizedBox(width: 8)],
        bottom: bottom,
      );
}

/// A bottom-docked action area (Book / Save buttons) that respects the
/// system gesture inset.
class BottomActionBar extends StatelessWidget {
  const BottomActionBar({super.key, required this.child});
  final Widget child;

  @override
  Widget build(BuildContext context) {
    final c = context.vc;
    return Container(
      padding: EdgeInsets.fromLTRB(VSpace.gutter, VSpace.sm, VSpace.gutter,
          VSpace.sm + MediaQuery.paddingOf(context).bottom),
      decoration: BoxDecoration(
        color: c.surface,
        border: Border(top: BorderSide(color: c.border)),
        boxShadow: [
          BoxShadow(
              color: c.shadow, blurRadius: 20, offset: const Offset(0, -6))
        ],
      ),
      child: child,
    );
  }
}
