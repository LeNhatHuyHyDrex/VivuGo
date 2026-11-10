import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:http/http.dart' as http;

/// Compile-time API base URL injected through `--dart-define-from-file`
/// (`mobile/dart_define.dev.json`, key `API_BASE_URL`).
const configuredApiUrl = String.fromEnvironment('API_BASE_URL');

/// Raw backend root (no `/v1` prefix), used for un-prefixed routes such as
/// `/health/ready`.
String get apiRootUrl => configuredApiUrl.isNotEmpty
    ? configuredApiUrl
    : (kIsWeb ? 'http://localhost:3000' : 'http://10.0.2.2:3000');

/// Normalizes a raw base URL so it always carries the backend global `/v1`
/// prefix (`backend/src/main.ts` -> `setGlobalPrefix('v1')`).
String normalizeApiBase(String raw) {
  final trimmed = raw.trim().replaceAll(RegExp(r'/+$'), '');
  if (trimmed.isEmpty) return 'http://localhost:3000/v1';
  return trimmed.endsWith('/v1') ? trimmed : '$trimmed/v1';
}

/// Supplies the Firebase ID token used for authenticated requests.
typedef AuthTokenProvider = Future<String?> Function({bool forceRefresh});

/// Error raised for any non-2xx response or transport failure.
///
/// Mirrors the backend envelope documented in `docs/api/API_CONTRACT.md` §1.6.
class ApiException implements Exception {
  ApiException(
    this.statusCode, {
    this.code = 'UNKNOWN',
    String? message,
    this.retryable,
  }) : message = message ?? 'Yêu cầu thất bại (HTTP $statusCode)';

  final int statusCode;
  final String code;
  final String message;
  final bool? retryable;

  bool get isUnauthorized => statusCode == 401;

  @override
  String toString() => message;
}

/// Thin authenticated wrapper around the VivuGo backend.
///
/// - Targets the backend `/v1` prefix
/// - Injects the Firebase ID token through an injectable [AuthTokenProvider]
/// - Refreshes the token once and retries on HTTP 401
/// - Parses the backend error envelope into [ApiException]
///
/// Mirrors `admin/src/lib/api-client.ts` so every client shares one contract.
class ApiClient {
  ApiClient({
    String? baseUrl,
    http.Client? httpClient,
    AuthTokenProvider? tokenProvider,
    this.timeout = const Duration(seconds: 15),
  })  : baseUrl = normalizeApiBase(baseUrl ?? apiRootUrl),
        _http = httpClient ?? http.Client(),
        _tokenProvider = tokenProvider;

  final String baseUrl;
  final Duration timeout;

  /// Same client with a longer/shorter timeout, e.g. for AI planner calls:
  /// `api.withTimeout(const Duration(seconds: 90)).post(...)`.
  ApiClient withTimeout(Duration value) => ApiClient(
        baseUrl: baseUrl,
        httpClient: _http,
        tokenProvider: _tokenProvider,
        timeout: value,
      );
  final http.Client _http;
  final AuthTokenProvider? _tokenProvider;

  Future<Map<String, dynamic>> get(String path, {Map<String, String>? query}) =>
      _send('GET', path, query: query);

  Future<Map<String, dynamic>> post(
    String path, [
    Map<String, dynamic>? body,
    Map<String, String>? headers,
  ]) =>
      _send('POST', path, body: body, extraHeaders: headers);

  Future<Map<String, dynamic>> patch(String path,
          [Map<String, dynamic>? body]) =>
      _send('PATCH', path, body: body);

  Future<Map<String, dynamic>> put(String path, [Map<String, dynamic>? body]) =>
      _send('PUT', path, body: body);

  Future<Map<String, dynamic>> delete(String path) => _send('DELETE', path);

  Future<Map<String, dynamic>> _send(
    String method,
    String path, {
    Map<String, dynamic>? body,
    Map<String, String>? query,
    bool forceRefresh = false,
    bool retried = false,
    Map<String, String>? extraHeaders,
  }) async {
    final response = await _dispatch(
      method,
      _uri(path, query),
      {...await _headers(forceRefresh), ...?extraHeaders},
      body,
    );

    if (response.statusCode == 401 && !retried && _tokenProvider != null) {
      return _send(
        method,
        path,
        body: body,
        query: query,
        forceRefresh: true,
        retried: true,
        extraHeaders: extraHeaders,
      );
    }

    final payload = _decode(response);
    if (response.statusCode < 200 || response.statusCode >= 300) {
      throw _error(response.statusCode, payload);
    }
    return payload;
  }

  Uri _uri(String path, Map<String, String>? query) {
    final normalizedPath = path.startsWith('/') ? path : '/$path';
    final uri = Uri.parse('$baseUrl$normalizedPath');
    if (query == null) return uri;
    return uri.replace(queryParameters: {...uri.queryParameters, ...query});
  }

  Future<Map<String, String>> _headers(bool forceRefresh) async {
    final headers = <String, String>{
      'content-type': 'application/json',
      'accept': 'application/json',
    };
    final provider = _tokenProvider;
    if (provider != null) {
      final token = await provider(forceRefresh: forceRefresh);
      if (token != null && token.isNotEmpty) {
        headers['authorization'] = 'Bearer $token';
      }
    }
    return headers;
  }

  Future<http.Response> _dispatch(
    String method,
    Uri uri,
    Map<String, String> headers,
    Map<String, dynamic>? body,
  ) async {
    final request = switch (method) {
      'GET' => _http.get(uri, headers: headers),
      'POST' => _http.post(uri,
          headers: headers,
          body: jsonEncode(body ?? const <String, dynamic>{})),
      'PATCH' => _http.patch(uri,
          headers: headers,
          body: jsonEncode(body ?? const <String, dynamic>{})),
      'PUT' => _http.put(uri,
          headers: headers,
          body: jsonEncode(body ?? const <String, dynamic>{})),
      'DELETE' => _http.delete(uri, headers: headers),
      _ => throw ArgumentError.value(method, 'method', 'Unsupported method'),
    };
    try {
      return await request.timeout(timeout);
    } catch (_) {
      throw ApiException(
        0,
        code: 'NETWORK_ERROR',
        message: 'Không thể kết nối backend. Kiểm tra kết nối mạng.',
      );
    }
  }

  Map<String, dynamic> _decode(http.Response response) {
    if (response.body.isEmpty) return <String, dynamic>{};
    try {
      final decoded = jsonDecode(response.body);
      if (decoded is Map<String, dynamic>) return decoded;
      return <String, dynamic>{'data': decoded};
    } on FormatException {
      return <String, dynamic>{};
    }
  }

  ApiException _error(int statusCode, Map<String, dynamic> payload) {
    final envelope = payload['error'];
    if (envelope is Map) {
      final code = envelope['code'];
      final message = envelope['message'];
      final retryable = envelope['retryable'];
      return ApiException(
        statusCode,
        code: code is String ? code : 'HTTP_$statusCode',
        message:
            message is String ? message : 'Yêu cầu thất bại (HTTP $statusCode)',
        retryable: retryable is bool ? retryable : null,
      );
    }
    return ApiException(statusCode);
  }
}
