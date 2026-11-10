import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_animate/flutter_animate.dart';

import '../../core/widgets/widgets.dart';

/// Round avatar with the first letter as fallback (never a fake photo).
class UserAvatar extends StatelessWidget {
  const UserAvatar({super.key, this.name, this.url, this.size = 32});
  final String? name;
  final String? url;
  final double size;

  @override
  Widget build(BuildContext context) {
    final c = context.vc;
    final initial = (name?.trim().isNotEmpty ?? false)
        ? name!.trim().characters.first.toUpperCase()
        : '?';
    final hasUrl = url != null && url!.trim().isNotEmpty;
    return Container(
      width: size,
      height: size,
      clipBehavior: Clip.antiAlias,
      decoration: BoxDecoration(shape: BoxShape.circle, color: c.primarySoft),
      alignment: Alignment.center,
      child: hasUrl
          ? NetImage(url,
              width: size,
              height: size,
              showPlaceholderLabel: false,
              placeholderIcon: Icons.person_rounded)
          : Text(initial,
              style: context.tt.labelLarge
                  ?.copyWith(color: c.primaryText, fontSize: size * 0.42)),
    );
  }
}

/// Heart that pops when switched on. Tap target is >= 44 px.
class AnimatedHeart extends StatelessWidget {
  const AnimatedHeart(
      {super.key,
      required this.liked,
      required this.count,
      this.onTap,
      this.busy = false,
      this.onImage = false});
  final bool liked;
  final int count;
  final VoidCallback? onTap;
  final bool busy;
  final bool onImage;

  @override
  Widget build(BuildContext context) {
    final c = context.vc;
    final color =
        liked ? VBrand.danger : (onImage ? Colors.white : c.textMuted);
    final icon = Icon(
        liked ? Icons.favorite_rounded : Icons.favorite_border_rounded,
        size: 22,
        color: color);
    return Semantics(
      button: true,
      toggled: liked,
      label: liked ? 'Bỏ thích' : 'Thích',
      child: TapScale(
        onTap: busy || onTap == null
            ? null
            : () {
                HapticFeedback.lightImpact();
                onTap!();
              },
        scale: 0.88,
        child: ConstrainedBox(
          constraints: const BoxConstraints(minHeight: 44, minWidth: 44),
          child: Row(
              mainAxisSize: MainAxisSize.min,
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                TweenAnimationBuilder<double>(
                  key: ValueKey(liked),
                  tween: Tween(begin: liked ? 0.5 : 1.0, end: 1.0),
                  duration: const Duration(milliseconds: 420),
                  curve: Curves.elasticOut,
                  builder: (_, v, child) =>
                      Transform.scale(scale: v, child: child),
                  child: icon,
                ),
                const SizedBox(width: 4),
                Text('$count',
                    style: context.tt.labelLarge?.copyWith(color: color)),
              ]),
        ),
      ),
    );
  }
}

/// Read-only star row; half values round to the nearest star.
class StarsRow extends StatelessWidget {
  const StarsRow({super.key, required this.value, this.size = 16});
  final double value;
  final double size;

  @override
  Widget build(BuildContext context) {
    final c = context.vc;
    final filled = value.round().clamp(0, 5);
    return Row(mainAxisSize: MainAxisSize.min, children: [
      for (var i = 1; i <= 5; i++)
        Icon(Icons.star_rounded,
            size: size, color: i <= filled ? VBrand.star : c.border),
    ]);
  }
}

/// Tappable 1–5 star input.
class StarPicker extends StatelessWidget {
  const StarPicker(
      {super.key,
      required this.value,
      required this.onChanged,
      this.size = 38});
  final int value;
  final ValueChanged<int> onChanged;
  final double size;

  static const labels = [
    '',
    'Rất tệ',
    'Chưa tốt',
    'Bình thường',
    'Tốt',
    'Tuyệt vời!'
  ];

  @override
  Widget build(BuildContext context) {
    final c = context.vc;
    return Row(mainAxisSize: MainAxisSize.min, children: [
      for (var i = 1; i <= 5; i++)
        Semantics(
          button: true,
          label: '$i sao',
          child: TapScale(
            scale: 0.8,
            onTap: () {
              HapticFeedback.selectionClick();
              onChanged(i);
            },
            child: SizedBox(
              width: 44,
              height: 44,
              child: Icon(Icons.star_rounded,
                  size: size, color: i <= value ? VBrand.star : c.border),
            ),
          ),
        ),
      if (value > 0) ...[
        const SizedBox(width: 6),
        Flexible(
            child: Text(labels[value],
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: context.tt.labelLarge)),
      ],
    ]);
  }
}

/// Average + distribution bars. [distribution] maps star (1..5) to count.
class ScoreSummaryCard extends StatelessWidget {
  const ScoreSummaryCard(
      {super.key,
      required this.avg,
      required this.count,
      required this.distribution,
      required this.noun});
  final double avg;
  final int count;
  final Map<int, int> distribution;
  final String noun;

  @override
  Widget build(BuildContext context) {
    final c = context.vc;
    if (count <= 0) {
      return VCard(
        child: Row(children: [
          Icon(Icons.star_border_rounded, color: c.textMuted, size: 30),
          const SizedBox(width: 12),
          Expanded(
              child: Text('Chưa có $noun nào',
                  style: context.tt.bodyMedium?.copyWith(color: c.textMuted))),
        ]),
      );
    }
    final maxCount = distribution.values.fold<int>(1, (a, b) => b > a ? b : a);
    return VCard(
      child: Row(crossAxisAlignment: CrossAxisAlignment.center, children: [
        Column(mainAxisSize: MainAxisSize.min, children: [
          Text(formatRating(avg),
              style: context.tt.displaySmall
                  ?.copyWith(fontWeight: FontWeight.w800)),
          StarsRow(value: avg, size: 15),
          const SizedBox(height: 4),
          Text('$count $noun', style: context.tt.bodySmall),
        ]),
        const SizedBox(width: 20),
        Expanded(
          child: Column(children: [
            for (var s = 5; s >= 1; s--)
              Padding(
                padding: const EdgeInsets.symmetric(vertical: 2),
                child: Row(children: [
                  SizedBox(
                      width: 14,
                      child: Text('$s', style: context.tt.labelSmall)),
                  const Icon(Icons.star_rounded, size: 12, color: VBrand.star),
                  const SizedBox(width: 6),
                  Expanded(
                    child: ClipRRect(
                      borderRadius: BorderRadius.circular(4),
                      child: LinearProgressIndicator(
                        value: (distribution[s] ?? 0) / maxCount,
                        minHeight: 6,
                        backgroundColor: c.surface2,
                        color: VBrand.star,
                      ),
                    ),
                  ),
                  SizedBox(
                      width: 26,
                      child: Text('${distribution[s] ?? 0}',
                          textAlign: TextAlign.end,
                          style: context.tt.labelSmall)),
                ]),
              ),
          ]),
        ),
      ]),
    );
  }
}

/// Entrance animation for the first few list items only.
extension StaggerIn on Widget {
  Widget staggerIn(int index) => index > 5
      ? this
      : animate(delay: (45 * index).ms)
          .fadeIn(duration: 260.ms)
          .slideY(begin: 0.05, end: 0, duration: 260.ms, curve: Curves.easeOut);
}
