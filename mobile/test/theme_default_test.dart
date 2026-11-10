import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:vivugo/core/providers.dart';

void main() {
  Future<ThemeModeController> controller(Map<String, Object> stored) async {
    SharedPreferences.setMockInitialValues(stored);
    return ThemeModeController(await SharedPreferences.getInstance());
  }

  test('defaults to light mode when nothing is stored', () async {
    expect((await controller({})).state, ThemeMode.light);
  });

  test('keeps the user choice (dark / system) and persists changes', () async {
    expect((await controller({'vivugo-theme': 'dark'})).state, ThemeMode.dark);
    expect(
        (await controller({'vivugo-theme': 'system'})).state, ThemeMode.system);
    final c = await controller({});
    c.set(ThemeMode.dark);
    expect((await SharedPreferences.getInstance()).getString('vivugo-theme'),
        'dark');
  });
}
