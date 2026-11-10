import 'dart:ui';

import 'package:cached_network_image/cached_network_image.dart';
import 'package:flutter/material.dart';
import 'package:shimmer/shimmer.dart';

import '../theme/tokens.dart';
import 'buttons.dart';

/// Rounded surface card with the web's soft border + shadow.
class VCard extends StatelessWidget {
  const VCard({
    super.key,
    required this.child,
    this.padding = const EdgeInsets.all(VSpace.md),
    this.onTap,
    this.radius = VRadius.lg,
    this.color,
    this.gradient,
    this.border = true,
    this.shadow = true,
  });

  final Widget child;
  final EdgeInsetsGeometry padding;
  final VoidCallback? onTap;
  final double radius;
  final Color? color;
  final Gradient? gradient;
  final bool border;
  final bool shadow;

  @override
  Widget build(BuildContext context) {
    final c = context.vc;
    final box = Container(
      padding: padding,
      clipBehavior: Clip.antiAlias,
      decoration: BoxDecoration(
        color: gradient == null ? (color ?? c.surface) : null,
        gradient: gradient,
        borderRadius: BorderRadius.circular(radius),
        border: border ? Border.all(color: c.border) : null,
        boxShadow: shadow
            ? [
                BoxShadow(
                    color: c.shadow, blurRadius: 24, offset: const Offset(0, 8))
              ]
            : null,
      ),
      child: child,
    );
    return onTap == null ? box : TapScale(onTap: onTap, child: box);
  }
}

/// Frosted glass panel (bottom nav, sticky headers, overlays on photos).
class GlassPanel extends StatelessWidget {
  const GlassPanel(
      {super.key,
      required this.child,
      this.radius = VRadius.xl,
      this.padding = EdgeInsets.zero,
      this.blur = 18});

  final Widget child;
  final double radius;
  final EdgeInsetsGeometry padding;
  final double blur;

  @override
  Widget build(BuildContext context) {
    final c = context.vc;
    return ClipRRect(
      borderRadius: BorderRadius.circular(radius),
      child: BackdropFilter(
        filter: ImageFilter.blur(sigmaX: blur, sigmaY: blur),
        child: Container(
          padding: padding,
          decoration: BoxDecoration(
            color: c.glass,
            borderRadius: BorderRadius.circular(radius),
            border: Border.all(color: c.border.withValues(alpha: 0.7)),
          ),
          child: child,
        ),
      ),
    );
  }
}

/// Network image with shimmer while loading and an honest "Chưa có ảnh"
/// placeholder when the URL is empty or fails (never a fake stock photo).
class NetImage extends StatelessWidget {
  const NetImage(
    this.url, {
    super.key,
    this.width,
    this.height,
    this.fit = BoxFit.cover,
    this.radius = 0,
    this.placeholderIcon = Icons.image_outlined,
    this.showPlaceholderLabel = true,
  });

  final String? url;
  final double? width;
  final double? height;
  final BoxFit fit;
  final double radius;
  final IconData placeholderIcon;
  final bool showPlaceholderLabel;

  @override
  Widget build(BuildContext context) {
    final u = url?.trim() ?? '';
    final dpr = MediaQuery.devicePixelRatioOf(context);
    final Widget image = u.isEmpty
        ? _Placeholder(icon: placeholderIcon, label: showPlaceholderLabel)
        : CachedNetworkImage(
            imageUrl: u,
            width: width,
            height: height,
            fit: fit,
            fadeInDuration: const Duration(milliseconds: 220),
            memCacheWidth: width != null && width!.isFinite
                ? (width! * dpr).round()
                : null,
            placeholder: (_, __) => const Skeleton(),
            errorWidget: (_, __, ___) => _Placeholder(
                icon: placeholderIcon, label: showPlaceholderLabel),
          );
    final sized = SizedBox(width: width, height: height, child: image);
    return radius == 0
        ? sized
        : ClipRRect(borderRadius: BorderRadius.circular(radius), child: sized);
  }
}

class _Placeholder extends StatelessWidget {
  const _Placeholder({required this.icon, required this.label});
  final IconData icon;
  final bool label;

  @override
  Widget build(BuildContext context) {
    final c = context.vc;
    return Container(
      color: c.surface2,
      alignment: Alignment.center,
      child: Column(mainAxisSize: MainAxisSize.min, children: [
        Icon(icon, color: c.textMuted, size: 28),
        if (label) ...[
          const SizedBox(height: 4),
          Text('Chưa có ảnh',
              style: context.tt.labelSmall?.copyWith(color: c.textMuted)),
        ],
      ]),
    );
  }
}

/// Shimmering placeholder block. Size it with a parent or [width]/[height].
class Skeleton extends StatelessWidget {
  const Skeleton({super.key, this.width, this.height, this.radius = 0});
  final double? width;
  final double? height;
  final double radius;

  @override
  Widget build(BuildContext context) {
    final c = context.vc;
    return Shimmer.fromColors(
      baseColor: c.surface2,
      highlightColor: context.isDark ? const Color(0xFF22363A) : Colors.white,
      child: Container(
        width: width,
        height: height,
        decoration: BoxDecoration(
            color: c.surface2, borderRadius: BorderRadius.circular(radius)),
      ),
    );
  }
}

/// A list of skeleton cards for list screens while loading.
class SkeletonList extends StatelessWidget {
  const SkeletonList(
      {super.key,
      this.count = 4,
      this.itemHeight = 220,
      this.padding = const EdgeInsets.all(VSpace.gutter)});
  final int count;
  final double itemHeight;
  final EdgeInsetsGeometry padding;

  @override
  Widget build(BuildContext context) => ListView.separated(
        padding: padding,
        physics: const NeverScrollableScrollPhysics(),
        shrinkWrap: true,
        itemCount: count,
        separatorBuilder: (_, __) => const SizedBox(height: VSpace.md),
        itemBuilder: (_, __) =>
            Skeleton(height: itemHeight, radius: VRadius.lg),
      );
}
