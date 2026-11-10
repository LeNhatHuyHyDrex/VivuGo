import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'api/api_client.dart';
import 'auth/session.dart';
import 'push/push_service.dart';

/// Overridden in `main()` with the instance loaded before `runApp`.
final sharedPrefsProvider = Provider<SharedPreferences>(
  (ref) => throw UnimplementedError('sharedPrefsProvider must be overridden'),
);

/// Overridden in `main()` (Firebase) and in tests (fake gateway).
final authGatewayProvider = Provider<AuthGateway>(
  (ref) => throw UnimplementedError('authGatewayProvider must be overridden'),
);

final apiClientProvider = Provider<ApiClient>((ref) {
  final auth = ref.watch(authGatewayProvider);
  return ApiClient(tokenProvider: auth.idToken);
});

/// The VivuGo session (Firebase user + backend profile). Listen to it to
/// react to sign-in/out: `ref.watch(sessionProvider).isAuthenticated`.
final sessionProvider = ChangeNotifierProvider<SessionController>((ref) {
  final controller = SessionController(
    auth: ref.watch(authGatewayProvider),
    api: ref.watch(apiClientProvider),
    beforeSignOut: () => ref.read(pushServiceProvider).unregister(),
  )..start();
  return controller;
});

/// Light / dark / system, persisted under `vivugo-theme` (same key name as web).
class ThemeModeController extends StateNotifier<ThemeMode> {
  ThemeModeController(this._prefs) : super(_read(_prefs));

  static const _key = 'vivugo-theme';
  final SharedPreferences _prefs;

  static ThemeMode _read(SharedPreferences prefs) =>
      switch (prefs.getString(_key)) {
        'light' => ThemeMode.light,
        'dark' => ThemeMode.dark,
        'system' => ThemeMode.system,
        _ => ThemeMode
            .light, // light is the default until the user chooses otherwise
      };

  void set(ThemeMode mode) {
    state = mode;
    _prefs.setString(_key, mode.name);
  }

  /// Flips between light and dark based on what is currently shown.
  void toggle(Brightness current) =>
      set(current == Brightness.dark ? ThemeMode.light : ThemeMode.dark);
}

final themeModeProvider = StateNotifierProvider<ThemeModeController, ThemeMode>(
  (ref) => ThemeModeController(ref.watch(sharedPrefsProvider)),
);
