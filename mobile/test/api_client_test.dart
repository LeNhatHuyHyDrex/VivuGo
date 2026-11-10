import 'dart:convert';

import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:vivugo/core/api/api_client.dart';

const _jsonHeaders = {'content-type': 'application/json; charset=utf-8'};

ApiClient _client({
  required MockClient httpClient,
  AuthTokenProvider? tokenProvider,
}) =>
    ApiClient(
      baseUrl: 'http://localhost:3000',
      httpClient: httpClient,
      tokenProvider: tokenProvider,
    );

void main() {
  group('normalizeApiBase', () {
    test('appends the /v1 prefix exactly once', () {
      expect(normalizeApiBase('http://localhost:3000'),
          'http://localhost:3000/v1');
      expect(normalizeApiBase('http://localhost:3000/'),
          'http://localhost:3000/v1');
      expect(normalizeApiBase('http://localhost:3000/v1'),
          'http://localhost:3000/v1');
      expect(normalizeApiBase('http://localhost:3000/v1/'),
          'http://localhost:3000/v1');
    });

    test('falls back to localhost when blank', () {
      expect(normalizeApiBase('   '), 'http://localhost:3000/v1');
    });
  });

  test('injects the bearer token and targets the /v1 prefix', () async {
    http.Request? captured;
    final client = _client(
      tokenProvider: ({bool forceRefresh = false}) async => 'token-abc',
      httpClient: MockClient((request) async {
        captured = request;
        return http.Response(jsonEncode({'data': <dynamic>[]}), 200,
            headers: _jsonHeaders);
      }),
    );

    await client.get('/trips');

    expect(captured!.headers['authorization'], 'Bearer token-abc');
    expect(captured!.url.toString(), 'http://localhost:3000/v1/trips');
  });

  test('omits the authorization header when no token is available', () async {
    http.Request? captured;
    final client = _client(
      tokenProvider: ({bool forceRefresh = false}) async => null,
      httpClient: MockClient((request) async {
        captured = request;
        return http.Response(jsonEncode({'data': <dynamic>[]}), 200,
            headers: _jsonHeaders);
      }),
    );

    await client.get('/catalog/items', query: const {'limit': '50'});

    expect(captured!.headers.containsKey('authorization'), isFalse);
    expect(captured!.url.queryParameters['limit'], '50');
  });

  test('posts a JSON body to the session endpoint', () async {
    http.Request? captured;
    final client = _client(
      httpClient: MockClient((request) async {
        captured = request;
        return http.Response(jsonEncode({'data': <String, dynamic>{}}), 200,
            headers: _jsonHeaders);
      }),
    );

    await client.post('/auth/session', const <String, dynamic>{});

    expect(captured!.method, 'POST');
    expect(captured!.url.path, '/v1/auth/session');
    expect(captured!.body, '{}');
  });

  test('maps the backend error envelope to ApiException', () async {
    final client = _client(
      httpClient: MockClient((_) async => http.Response(
            jsonEncode({
              'error': {'code': 'FORBIDDEN', 'message': 'Không có quyền'},
            }),
            403,
            headers: _jsonHeaders,
          )),
    );

    await expectLater(
      client.get('/trips'),
      throwsA(isA<ApiException>()
          .having((error) => error.statusCode, 'statusCode', 403)
          .having((error) => error.code, 'code', 'FORBIDDEN')
          .having((error) => error.message, 'message', 'Không có quyền')
          .having((error) => error.isUnauthorized, 'isUnauthorized', isFalse)),
    );
  });

  test('refreshes the token once and retries on HTTP 401', () async {
    var calls = 0;
    final refreshes = <bool>[];
    final client = _client(
      tokenProvider: ({bool forceRefresh = false}) async {
        refreshes.add(forceRefresh);
        return 'token';
      },
      httpClient: MockClient((_) async {
        calls++;
        if (calls == 1) return http.Response('', 401);
        return http.Response(jsonEncode({'data': <dynamic>[]}), 200,
            headers: _jsonHeaders);
      }),
    );

    final payload = await client.get('/trips');

    expect(calls, 2);
    expect(refreshes, <bool>[false, true]);
    expect(payload['data'], isEmpty);
  });

  test('gives up after a single retry and surfaces the 401', () async {
    var calls = 0;
    final client = _client(
      tokenProvider: ({bool forceRefresh = false}) async => 'token',
      httpClient: MockClient((_) async {
        calls++;
        return http.Response(
          jsonEncode({
            'error': {'code': 'UNAUTHORIZED', 'message': 'Hết hạn'},
          }),
          401,
          headers: _jsonHeaders,
        );
      }),
    );

    await expectLater(
      client.get('/trips'),
      throwsA(isA<ApiException>()
          .having((error) => error.statusCode, 'statusCode', 401)
          .having((error) => error.isUnauthorized, 'isUnauthorized', isTrue)),
    );
    expect(calls, 2);
  });

  test('surfaces a transport failure as a network ApiException', () async {
    final client = _client(
      httpClient: MockClient((_) async => throw Exception('offline')),
    );

    await expectLater(
      client.get('/trips'),
      throwsA(isA<ApiException>()
          .having((error) => error.statusCode, 'statusCode', 0)
          .having((error) => error.code, 'code', 'NETWORK_ERROR')),
    );
  });
}
