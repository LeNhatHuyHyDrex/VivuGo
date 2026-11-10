/// Defensive JSON readers. Backend payloads are `{data: ...}` envelopes and
/// optional fields are often absent, so never cast blindly.
library;

Map<String, dynamic> asMap(Object? value) => value is Map<String, dynamic>
    ? value
    : (value is Map ? Map<String, dynamic>.from(value) : <String, dynamic>{});

List<Map<String, dynamic>> asMapList(Object? value) => value is List
    ? value.whereType<Map>().map((e) => Map<String, dynamic>.from(e)).toList()
    : const [];

List<String> asStringList(Object? value) => value is List
    ? value.where((e) => e != null).map((e) => '$e').toList()
    : const [];

/// Trimmed string or '' (never "null").
String str(Object? value) =>
    value is String ? value.trim() : (value is num ? '$value' : '');

/// Trimmed non-empty string or null.
String? strOrNull(Object? value) {
  final s = str(value);
  return s.isEmpty ? null : s;
}

double? numOrNull(Object? value) {
  if (value is num && value.isFinite) return value.toDouble();
  if (value is String) return double.tryParse(value);
  return null;
}

int? intOrNull(Object? value) => numOrNull(value)?.round();

bool boolOr(Object? value, [bool fallback = false]) =>
    value is bool ? value : fallback;

DateTime? dateOrNull(Object? value) =>
    value is String ? DateTime.tryParse(value)?.toLocal() : null;

/// `payload['data']` as a list of maps (list endpoints).
List<Map<String, dynamic>> dataList(Map<String, dynamic> payload) {
  final data = payload['data'];
  if (data is List) return asMapList(data);
  // Some endpoints nest: {data: {items: [...]}}
  final nested = asMap(data);
  for (final key in const ['items', 'results', 'rows']) {
    if (nested[key] is List) return asMapList(nested[key]);
  }
  return const [];
}

/// `payload['data']` as a map (detail endpoints).
Map<String, dynamic> dataMap(Map<String, dynamic> payload) =>
    asMap(payload['data']);
