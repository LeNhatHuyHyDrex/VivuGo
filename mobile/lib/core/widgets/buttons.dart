import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../theme/tokens.dart';

/// Scales its child down slightly while pressed, like the web hover/press
/// micro-interaction. Wrap any tappable card with it.
class TapScale extends StatefulWidget {
  const TapScale(
      {super.key,
      required this.child,
      this.onTap,
      this.onLongPress,
      this.scale = 0.97,
      this.haptic = false});

  final Widget child;
  final VoidCallback? onTap;
  final VoidCallback? onLongPress;
  final double scale;
  final bool haptic;

  @override
  State<TapScale> createState() => _TapScaleState();
}

class _TapScaleState extends State<TapScale> {
  bool _down = false;

  void _set(bool value) {
    if (widget.onTap == null || _down == value) return;
    setState(() => _down = value);
  }

  @override
  Widget build(BuildContext context) => GestureDetector(
        behavior: HitTestBehavior.opaque,
        onTapDown: (_) => _set(true),
        onTapUp: (_) => _set(false),
        onTapCancel: () => _set(false),
        onLongPress: widget.onLongPress,
        onTap: widget.onTap == null
            ? null
            : () {
                if (widget.haptic) HapticFeedback.selectionClick();
                widget.onTap!();
              },
        child: AnimatedScale(
          scale: _down ? widget.scale : 1,
          duration: const Duration(milliseconds: 120),
          curve: Curves.easeOut,
          child: widget.child,
        ),
      );
}

enum VButtonVariant { primary, secondary, outline, ghost, danger }

/// The VivuGo pill button. `primary` uses the teal brand gradient (web
/// `.ctaBtn`). Shows a spinner and ignores taps while [loading].
class VButton extends StatelessWidget {
  const VButton({
    super.key,
    required this.label,
    this.onPressed,
    this.icon,
    this.variant = VButtonVariant.primary,
    this.loading = false,
    this.expand = false,
    this.compact = false,
  });

  final String label;
  final VoidCallback? onPressed;
  final IconData? icon;
  final VButtonVariant variant;
  final bool loading;
  final bool expand;

  /// 40px tall instead of 52px, for inline actions.
  final bool compact;

  @override
  Widget build(BuildContext context) {
    final c = context.vc;
    final enabled = onPressed != null && !loading;
    final height = compact ? 40.0 : 52.0;

    final (Color? bg, Gradient? gradient, Color fg, BorderSide? side) =
        switch (variant) {
      VButtonVariant.primary => (null, VBrand.gradient, VBrand.onPrimary, null),
      VButtonVariant.secondary => (c.primarySoft, null, c.primaryText, null),
      VButtonVariant.outline => (
          Colors.transparent,
          null,
          c.text,
          BorderSide(color: c.border)
        ),
      VButtonVariant.ghost => (Colors.transparent, null, c.primaryText, null),
      VButtonVariant.danger => (
          VBrand.danger.withValues(alpha: 0.12),
          null,
          VBrand.danger,
          null
        ),
    };

    final content = Row(
      mainAxisSize: expand ? MainAxisSize.max : MainAxisSize.min,
      mainAxisAlignment: MainAxisAlignment.center,
      children: [
        if (loading)
          SizedBox(
              width: 18,
              height: 18,
              child: CircularProgressIndicator(strokeWidth: 2.2, color: fg))
        else if (icon != null)
          Icon(icon, size: compact ? 18 : 20, color: fg),
        if (loading || icon != null) const SizedBox(width: 8),
        Flexible(
          child: Text(
            label,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: context.tt.labelLarge
                ?.copyWith(color: fg, fontSize: compact ? 13.5 : 15),
          ),
        ),
      ],
    );

    return Opacity(
      opacity: enabled || loading ? 1 : 0.5,
      child: TapScale(
        onTap: enabled ? onPressed : null,
        haptic: true,
        child: Container(
          height: height,
          width: expand ? double.infinity : null,
          padding: EdgeInsets.symmetric(horizontal: compact ? 16 : 22),
          decoration: BoxDecoration(
            color: bg,
            gradient: gradient,
            borderRadius: BorderRadius.circular(VRadius.pill),
            border: side == null ? null : Border.fromBorderSide(side),
            boxShadow: variant == VButtonVariant.primary && enabled
                ? [
                    BoxShadow(
                        color: VBrand.primary.withValues(alpha: 0.35),
                        blurRadius: 18,
                        offset: const Offset(0, 8))
                  ]
                : null,
          ),
          child: Semantics(
              button: true, enabled: enabled, child: Center(child: content)),
        ),
      ),
    );
  }
}

/// Round icon button on a glass/surface disc (favourite, back over images…).
class VIconButton extends StatelessWidget {
  const VIconButton({
    super.key,
    required this.icon,
    this.onPressed,
    this.tooltip,
    this.size = 40,
    this.onImage = false,
    this.color,
    this.badge,
  });

  final IconData icon;
  final VoidCallback? onPressed;
  final String? tooltip;
  final double size;

  /// Use a dark translucent disc so the icon stays readable over photos.
  final bool onImage;
  final Color? color;

  /// Small count bubble (notifications).
  final int? badge;

  @override
  Widget build(BuildContext context) {
    final c = context.vc;
    final disc = TapScale(
      onTap: onPressed,
      scale: 0.9,
      haptic: true,
      child: Container(
        width: size,
        height: size,
        decoration: BoxDecoration(
          shape: BoxShape.circle,
          color: onImage ? Colors.black.withValues(alpha: 0.35) : c.surface,
          border: onImage ? null : Border.all(color: c.border),
        ),
        child: Icon(icon,
            size: size * 0.5,
            color: color ?? (onImage ? Colors.white : c.text)),
      ),
    );
    final withBadge = (badge ?? 0) > 0
        ? Stack(clipBehavior: Clip.none, children: [
            disc,
            Positioned(
              right: -2,
              top: -2,
              child: Container(
                padding: const EdgeInsets.symmetric(horizontal: 5, vertical: 1),
                decoration: BoxDecoration(
                    color: VBrand.danger,
                    borderRadius: BorderRadius.circular(10)),
                child: Text(badge! > 99 ? '99+' : '$badge',
                    style: const TextStyle(
                        color: Colors.white,
                        fontSize: 10,
                        fontWeight: FontWeight.w800)),
              ),
            ),
          ])
        : disc;
    return tooltip == null
        ? withBadge
        : Tooltip(message: tooltip!, child: withBadge);
  }
}
