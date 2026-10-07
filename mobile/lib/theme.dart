import 'package:flutter/cupertino.dart';
import 'package:flutter/material.dart';

/// VivuGo's mobile visual language. Keep product colors semantic here so
/// feature screens do not grow their own near-duplicate palettes.
abstract final class VivuColors {
  static const teal700 = Color(0xFF0B5C46);
  static const teal800 = Color(0xFF084534);
  static const teal50 = Color(0xFFEAF4F1);
  static const purple500 = Color(0xFF7C5CB4);
  static const purple50 = Color(0xFFF5F0FB);
  static const sky50 = Color(0xFFEFF7FD);
  static const mint50 = Color(0xFFE7F5EF);
  static const mint700 = Color(0xFF126B45);
  static const amber50 = Color(0xFFFFF6E5);
  static const amber700 = Color(0xFF9C6B08);
  static const red50 = Color(0xFFFDECEC);
  static const neutral50 = Color(0xFFF7F7F5);
  static const sand50 = Color(0xFFFFFBF3);
  static const coral500 = Color(0xFFE87961);
  static const ocean500 = Color(0xFF2D8FA3);
  static const neutral100 = Color(0xFFEFEFEC);
  static const neutral200 = Color(0xFFE0E0DB);
  static const neutral500 = Color(0xFF6E6E66);
  static const neutral700 = Color(0xFF3A3A35);
  static const neutral900 = Color(0xFF1C1E1C);
}

abstract final class VivuSpacing {
  static const xs = 8.0;
  static const sm = 12.0;
  static const md = 16.0;
  static const lg = 24.0;
  static const xl = 32.0;
}

ThemeData buildVivuTheme() {
  final scheme = ColorScheme.fromSeed(
    seedColor: VivuColors.teal700,
    brightness: Brightness.light,
  ).copyWith(
    primary: VivuColors.teal700,
    onPrimary: Colors.white,
    secondary: VivuColors.purple500,
    surface: Colors.white,
    onSurface: VivuColors.neutral900,
    error: const Color(0xFFA32E2E),
  );
  return ThemeData(
    useMaterial3: true,
    colorScheme: scheme,
    scaffoldBackgroundColor: VivuColors.sand50,
    fontFamily: 'sans',
    pageTransitionsTheme: const PageTransitionsTheme(
      builders: <TargetPlatform, PageTransitionsBuilder>{
        TargetPlatform.android: FadeForwardsPageTransitionsBuilder(),
        TargetPlatform.iOS: CupertinoPageTransitionsBuilder(),
      },
    ),
    visualDensity: VisualDensity.standard,
    appBarTheme: const AppBarTheme(
      backgroundColor: VivuColors.sand50,
      foregroundColor: VivuColors.neutral900,
      elevation: 0,
      scrolledUnderElevation: 0,
      centerTitle: false,
      titleTextStyle: TextStyle(
        color: VivuColors.neutral900,
        fontSize: 20,
        height: 1.4,
        fontWeight: FontWeight.w700,
      ),
    ),
    cardTheme: CardThemeData(
      color: Colors.white,
      elevation: 0,
      margin: EdgeInsets.zero,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(16),
        side: const BorderSide(color: VivuColors.neutral200),
      ),
    ),
    inputDecorationTheme: InputDecorationTheme(
      filled: true,
      fillColor: Colors.white,
      contentPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 15),
      border: OutlineInputBorder(
        borderRadius: BorderRadius.circular(12),
        borderSide: const BorderSide(color: VivuColors.neutral200),
      ),
      enabledBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(12),
        borderSide: const BorderSide(color: VivuColors.neutral200),
      ),
      focusedBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(12),
        borderSide: const BorderSide(color: VivuColors.teal700, width: 2),
      ),
    ),
    navigationBarTheme: const NavigationBarThemeData(
      backgroundColor: Colors.white,
      indicatorColor: VivuColors.teal50,
      height: 72,
      labelTextStyle: WidgetStatePropertyAll(
        TextStyle(fontSize: 12, fontWeight: FontWeight.w700),
      ),
    ),
    filledButtonTheme: FilledButtonThemeData(
      style: FilledButton.styleFrom(
        minimumSize: const Size.fromHeight(48),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
        textStyle: const TextStyle(fontWeight: FontWeight.w700),
      ),
    ),
    outlinedButtonTheme: OutlinedButtonThemeData(
      style: OutlinedButton.styleFrom(
        minimumSize: const Size.fromHeight(48),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
      ),
    ),
  );
}

bool shouldReduceMotion(BuildContext context) =>
    MediaQuery.maybeOf(context)?.disableAnimations ?? false;
