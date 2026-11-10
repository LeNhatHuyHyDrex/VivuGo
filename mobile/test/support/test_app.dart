import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:intl/date_symbol_data_local.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:vivugo/core/api/api_client.dart';
import 'package:vivugo/core/auth/session.dart';
import 'package:vivugo/core/providers.dart';
import 'package:vivugo/core/theme/app_theme.dart';

import 'fake_auth.dart';

/// Fake backend: map "METHOD /path" (path without the /v1 prefix, no query)
/// to a JSON body or a handler. Unmatched requests answer `{data: []}`.
///
/// ```dart
/// final api = FakeBackend({
///   'GET /catalog/items': {'data': [...]},
///   'POST /trips': (req) => {'data': {'id': 't1'}},
/// });
/// ```
class FakeBackend {
  FakeBackend([Map<String, Object?> routes = const {}]) : routes = {...routes};

  final Map<String, Object?> routes;
  final List<http.Request> requests = [];

  ApiClient client() => ApiClient(
        baseUrl: 'http://localhost:3000',
        tokenProvider: ({bool forceRefresh = false}) async => 'test-token',
        httpClient: MockClient((request) async {
          requests.add(request);
          final path = request.url.path.replaceFirst('/v1', '');
          final key = '${request.method} $path';
          Object? body = routes.containsKey(key)
              ? routes[key]
              : (key.endsWith('/auth/session')
                  ? {'data': demoProfileJson}
                  : {'data': []});
          var status = 200;
          if (body is Object? Function(http.Request)) body = body(request);
          if (body is FakeError) {
            status = body.status;
            body = {
              'error': {'code': body.code, 'message': body.message}
            };
          }
          return http.Response(jsonEncode(body), status,
              headers: {'content-type': 'application/json; charset=utf-8'});
        }),
      );

  /// Requests sent as "METHOD /path".
  List<String> get calls => requests
      .map((r) => '${r.method} ${r.url.path.replaceFirst('/v1', '')}')
      .toList();
}

class FakeError {
  const FakeError(this.status, [this.message = 'Lỗi', this.code = 'ERROR']);
  final int status;
  final String message;
  final String code;
}

/// Pumps [child] inside the app theme + providers (no router).
/// Set [signedIn] to start with an authenticated session.
Future<FakeAuthGateway> pumpScreen(
  WidgetTester tester,
  Widget child, {
  FakeBackend? backend,
  bool signedIn = false,
  ThemeMode themeMode = ThemeMode.light,
  List<RouteBase> extraRoutes = const [],
}) async {
  await initializeDateFormatting('vi_VN');
  SharedPreferences.setMockInitialValues({});
  final prefs = await SharedPreferences.getInstance();
  final auth = FakeAuthGateway(
      user: signedIn
          ? const AuthUser(uid: 'user-1', email: 'traveler@vivugo.test')
          : null);
  final api = (backend ?? FakeBackend()).client();

  final router = GoRouter(routes: [
    GoRoute(path: '/', builder: (_, __) => child),
    ...extraRoutes,
    // Swallow pushes to routes the test does not care about.
    GoRoute(
        path: '/:rest(.*)',
        builder: (_, s) => Scaffold(body: Text('route:${s.uri}'))),
  ]);

  await tester.pumpWidget(ProviderScope(
    overrides: [
      sharedPrefsProvider.overrideWithValue(prefs),
      authGatewayProvider.overrideWithValue(auth),
      apiClientProvider.overrideWithValue(api),
    ],
    child: MaterialApp.router(
      theme: AppTheme.light(),
      darkTheme: AppTheme.dark(),
      themeMode: themeMode,
      routerConfig: router,
    ),
  ));
  // Subscribe the session before emitting so every screen sees the state.
  ProviderScope.containerOf(tester.element(find.byType(MaterialApp)))
      .read(sessionProvider);
  auth.emit(auth.currentUser); // signed-out emits null → unauthenticated
  await tester.pump();
  return auth;
}
