import 'package:flutter/cupertino.dart' show CupertinoPageTransitionsBuilder;
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import 'tokens.dart';

const _fontFamily = 'PlusJakartaSans';

/// Material themes built from the web design tokens. Screens should read
/// colours through `context.vc` and text styles through `context.tt`.
abstract final class AppTheme {
  static ThemeData light() => _build(Brightness.light, VColors.light);
  static ThemeData dark() => _build(Brightness.dark, VColors.dark);

  static ThemeData _build(Brightness brightness, VColors c) {
    final isDark = brightness == Brightness.dark;
    final scheme = ColorScheme.fromSeed(
      seedColor: VBrand.primary,
      brightness: brightness,
    ).copyWith(
      primary: isDark ? VBrand.primary : VBrand.primaryDeep,
      onPrimary: isDark ? VBrand.onPrimary : Colors.white,
      secondary: VBrand.accent,
      surface: c.surface,
      onSurface: c.text,
      surfaceContainerHighest: c.surface2,
      outline: c.border,
      outlineVariant: c.border,
      error: VBrand.danger,
    );

    final base = ThemeData(
      useMaterial3: true,
      brightness: brightness,
      colorScheme: scheme,
      fontFamily: _fontFamily,
      scaffoldBackgroundColor: c.bg,
      extensions: [c],
      splashFactory: InkSparkle.splashFactory,
      visualDensity: VisualDensity.standard,
    );

    final text = base.textTheme.apply(bodyColor: c.text, displayColor: c.text);
    final textTheme = text.copyWith(
      displaySmall: text.displaySmall
          ?.copyWith(fontWeight: FontWeight.w800, letterSpacing: -0.5),
      headlineMedium: text.headlineMedium
          ?.copyWith(fontWeight: FontWeight.w800, letterSpacing: -0.4),
      headlineSmall: text.headlineSmall?.copyWith(
          fontWeight: FontWeight.w800, letterSpacing: -0.3, fontSize: 22),
      titleLarge:
          text.titleLarge?.copyWith(fontWeight: FontWeight.w700, fontSize: 19),
      titleMedium:
          text.titleMedium?.copyWith(fontWeight: FontWeight.w700, fontSize: 16),
      titleSmall:
          text.titleSmall?.copyWith(fontWeight: FontWeight.w700, fontSize: 14),
      bodyLarge: text.bodyLarge?.copyWith(fontSize: 15, height: 1.5),
      bodyMedium: text.bodyMedium?.copyWith(fontSize: 14, height: 1.45),
      bodySmall: text.bodySmall
          ?.copyWith(fontSize: 12.5, color: c.textMuted, height: 1.4),
      labelLarge: text.labelLarge
          ?.copyWith(fontWeight: FontWeight.w700, fontSize: 14.5),
      labelMedium: text.labelMedium
          ?.copyWith(fontWeight: FontWeight.w600, fontSize: 12.5),
      labelSmall: text.labelSmall?.copyWith(
          fontWeight: FontWeight.w700, fontSize: 11, letterSpacing: 0.4),
    );

    OutlineInputBorder border(Color color, [double width = 1]) =>
        OutlineInputBorder(
          borderRadius: BorderRadius.circular(VRadius.md),
          borderSide: BorderSide(color: color, width: width),
        );

    return base.copyWith(
      textTheme: textTheme,
      appBarTheme: AppBarTheme(
        backgroundColor: c.bg,
        foregroundColor: c.text,
        elevation: 0,
        scrolledUnderElevation: 0,
        centerTitle: false,
        titleTextStyle: textTheme.titleLarge,
        systemOverlayStyle:
            isDark ? SystemUiOverlayStyle.light : SystemUiOverlayStyle.dark,
      ),
      cardTheme: CardThemeData(
        color: c.surface,
        elevation: 0,
        margin: EdgeInsets.zero,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(VRadius.lg),
          side: BorderSide(color: c.border),
        ),
      ),
      dividerTheme: DividerThemeData(color: c.border, thickness: 1, space: 1),
      inputDecorationTheme: InputDecorationTheme(
        filled: true,
        fillColor: c.surface2,
        contentPadding:
            const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
        hintStyle: TextStyle(color: c.textMuted, fontSize: 14),
        labelStyle: TextStyle(color: c.textMuted),
        prefixIconColor: c.textMuted,
        suffixIconColor: c.textMuted,
        border: border(Colors.transparent),
        enabledBorder: border(Colors.transparent),
        focusedBorder: border(scheme.primary, 1.5),
        errorBorder: border(VBrand.danger),
        focusedErrorBorder: border(VBrand.danger, 1.5),
      ),
      filledButtonTheme: FilledButtonThemeData(
        style: FilledButton.styleFrom(
          minimumSize: const Size(64, 50),
          textStyle: textTheme.labelLarge,
          shape: const StadiumBorder(),
        ),
      ),
      outlinedButtonTheme: OutlinedButtonThemeData(
        style: OutlinedButton.styleFrom(
          minimumSize: const Size(64, 50),
          foregroundColor: c.text,
          side: BorderSide(color: c.border),
          textStyle: textTheme.labelLarge,
          shape: const StadiumBorder(),
        ),
      ),
      textButtonTheme: TextButtonThemeData(
        style: TextButton.styleFrom(
          foregroundColor: c.primaryText,
          textStyle: textTheme.labelLarge,
        ),
      ),
      chipTheme: ChipThemeData(
        backgroundColor: c.surface,
        selectedColor: scheme.primary,
        side: BorderSide(color: c.border),
        shape: const StadiumBorder(),
        labelStyle: WidgetStateTextStyle.resolveWith((states) =>
            textTheme.labelMedium!.copyWith(
                color: states.contains(WidgetState.selected)
                    ? scheme.onPrimary
                    : c.text)),
        secondaryLabelStyle:
            textTheme.labelMedium?.copyWith(color: scheme.onPrimary),
        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
        showCheckmark: false,
      ),
      bottomSheetTheme: BottomSheetThemeData(
        backgroundColor: c.surface,
        modalBackgroundColor: c.surface,
        surfaceTintColor: Colors.transparent,
        showDragHandle: true,
        dragHandleColor: c.border,
        shape: const RoundedRectangleBorder(
          borderRadius: BorderRadius.vertical(top: Radius.circular(VRadius.xl)),
        ),
      ),
      dialogTheme: DialogThemeData(
        backgroundColor: c.surface,
        surfaceTintColor: Colors.transparent,
        shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(VRadius.lg)),
      ),
      snackBarTheme: SnackBarThemeData(
        behavior: SnackBarBehavior.floating,
        backgroundColor:
            isDark ? const Color(0xFF1F3033) : const Color(0xFF1E293B),
        contentTextStyle: textTheme.bodyMedium?.copyWith(color: Colors.white),
        shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(VRadius.md)),
      ),
      tabBarTheme: TabBarThemeData(
        labelColor: c.primaryText,
        unselectedLabelColor: c.textMuted,
        labelStyle: textTheme.labelLarge,
        unselectedLabelStyle:
            textTheme.labelLarge?.copyWith(fontWeight: FontWeight.w600),
        indicatorColor: scheme.primary,
        indicatorSize: TabBarIndicatorSize.label,
        dividerColor: c.border,
      ),
      switchTheme: SwitchThemeData(
        thumbColor: WidgetStateProperty.resolveWith(
          (s) => s.contains(WidgetState.selected) ? Colors.white : null,
        ),
        trackColor: WidgetStateProperty.resolveWith(
          (s) => s.contains(WidgetState.selected) ? VBrand.primary : null,
        ),
      ),
      progressIndicatorTheme:
          const ProgressIndicatorThemeData(color: VBrand.primary),
      pageTransitionsTheme: const PageTransitionsTheme(
        builders: {
          TargetPlatform.android: FadeForwardsPageTransitionsBuilder(),
          TargetPlatform.iOS: CupertinoPageTransitionsBuilder(),
        },
      ),
    );
  }
}
