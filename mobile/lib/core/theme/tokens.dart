import 'package:flutter/material.dart';

/// Brand palette shared with the web client (`web/src/index.css`).
///
/// Keep these values in sync with the web CSS variables so both clients read
/// as one product. Light and dark variants live in [VColors].
abstract final class VBrand {
  static const primary = Color(0xFF33D7D1);
  static const primaryHover = Color(0xFF2DD4BF);
  static const primaryDeep = Color(0xFF0F9D96);
  static const primaryInk = Color(0xFF0B6E69);
  static const accent = Color(0xFFFF8A4C);
  static const success = Color(0xFF22C55E);

  /// Text/icons drawn on the teal primary gradient or fill.
  static const onPrimary = Color(0xFF04201F);
  static const warning = Color(0xFFF59E0B);

  /// Soft red for errors drawn on dark surfaces (snackbars).
  static const dangerSoft = Color(0xFFFCA5A5);
  static const danger = Color(0xFFEF4444);
  static const star = Color(0xFFFBBF24);

  static const gradient = LinearGradient(
    colors: [Color(0xFF33D7D1), Color(0xFF14B8A6)],
    begin: Alignment.topLeft,
    end: Alignment.bottomRight,
  );

  static const heroScrim = LinearGradient(
    colors: [Color(0x33000000), Color(0x00000000), Color(0xCC000000)],
    stops: [0, 0.35, 1],
    begin: Alignment.topCenter,
    end: Alignment.bottomCenter,
  );
}

/// Spacing scale (4pt grid). Use these instead of magic numbers.
abstract final class VSpace {
  static const xxs = 4.0;
  static const xs = 8.0;
  static const sm = 12.0;
  static const md = 16.0;
  static const lg = 20.0;
  static const xl = 24.0;
  static const xxl = 32.0;

  /// Horizontal page gutter for every screen.
  static const gutter = 16.0;

  /// Bottom padding so content clears the floating bottom navigation bar.
  static const navClearance = 104.0;
}

abstract final class VRadius {
  static const sm = 10.0;
  static const md = 14.0;
  static const lg = 20.0;
  static const xl = 28.0;
  static const pill = 999.0;
}

/// Semantic surface/text tokens, resolved per brightness.
@immutable
class VColors extends ThemeExtension<VColors> {
  const VColors({
    required this.bg,
    required this.surface,
    required this.surface2,
    required this.text,
    required this.textMuted,
    required this.border,
    required this.glass,
    required this.shadow,
    required this.primarySoft,
    required this.primaryText,
  });

  final Color bg;
  final Color surface;
  final Color surface2;
  final Color text;
  final Color textMuted;
  final Color border;

  /// Translucent fill for glass panels (nav bar, overlays on images).
  final Color glass;
  final Color shadow;

  /// Tinted background for primary chips/badges.
  final Color primarySoft;

  /// Primary colour readable as text on [bg]/[surface].
  final Color primaryText;

  static const light = VColors(
    bg: Color(0xFFF8FAFC),
    surface: Color(0xFFFFFFFF),
    surface2: Color(0xFFF1F5F9),
    text: Color(0xFF1E293B),
    textMuted: Color(0xFF64748B),
    border: Color(0xFFE2E8F0),
    glass: Color(0xD9FFFFFF),
    shadow: Color(0x14000000),
    primarySoft: Color(0xFFE6FAF9),
    primaryText: Color(0xFF0F9D96),
  );

  static const dark = VColors(
    bg: Color(0xFF0B1416),
    surface: Color(0xFF111C1F),
    surface2: Color(0xFF172628),
    text: Color(0xFFE6F1F1),
    textMuted: Color(0xFF94A3A8),
    border: Color(0xFF243639),
    glass: Color(0xD9111C1F),
    shadow: Color(0x66000000),
    primarySoft: Color(0xFF123134),
    primaryText: Color(0xFF33D7D1),
  );

  @override
  VColors copyWith({
    Color? bg,
    Color? surface,
    Color? surface2,
    Color? text,
    Color? textMuted,
    Color? border,
    Color? glass,
    Color? shadow,
    Color? primarySoft,
    Color? primaryText,
  }) =>
      VColors(
        bg: bg ?? this.bg,
        surface: surface ?? this.surface,
        surface2: surface2 ?? this.surface2,
        text: text ?? this.text,
        textMuted: textMuted ?? this.textMuted,
        border: border ?? this.border,
        glass: glass ?? this.glass,
        shadow: shadow ?? this.shadow,
        primarySoft: primarySoft ?? this.primarySoft,
        primaryText: primaryText ?? this.primaryText,
      );

  @override
  VColors lerp(ThemeExtension<VColors>? other, double t) {
    if (other is! VColors) return this;
    return VColors(
      bg: Color.lerp(bg, other.bg, t)!,
      surface: Color.lerp(surface, other.surface, t)!,
      surface2: Color.lerp(surface2, other.surface2, t)!,
      text: Color.lerp(text, other.text, t)!,
      textMuted: Color.lerp(textMuted, other.textMuted, t)!,
      border: Color.lerp(border, other.border, t)!,
      glass: Color.lerp(glass, other.glass, t)!,
      shadow: Color.lerp(shadow, other.shadow, t)!,
      primarySoft: Color.lerp(primarySoft, other.primarySoft, t)!,
      primaryText: Color.lerp(primaryText, other.primaryText, t)!,
    );
  }
}

extension VThemeContext on BuildContext {
  /// Semantic colours for the current brightness: `context.vc.surface`.
  VColors get vc => Theme.of(this).extension<VColors>() ?? VColors.light;
  TextTheme get tt => Theme.of(this).textTheme;
  bool get isDark => Theme.of(this).brightness == Brightness.dark;
}
