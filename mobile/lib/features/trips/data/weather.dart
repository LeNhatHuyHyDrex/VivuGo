import 'package:flutter/material.dart';

import '../../../core/api/json.dart';

/// Normalized forecast from `GET /v1/weather` (backend `NormalizedWeather`).
@immutable
class DayWeather {
  const DayWeather({
    required this.condition,
    required this.temperatureC,
    this.minC,
    this.maxC,
    this.rainChance,
    this.humidity,
    this.windKph,
    this.fallback = false,
  });

  final String condition;
  final double temperatureC;
  final double? minC;
  final double? maxC;
  final int? rainChance;
  final int? humidity;
  final double? windKph;

  /// Provider fallback/stale data: label it honestly.
  final bool fallback;

  static DayWeather? tryParse(Map<String, dynamic> j) {
    final body =
        j['temperatureC'] == null && j['data'] is Map ? asMap(j['data']) : j;
    final temp = numOrNull(body['temperatureC']);
    if (temp == null) return null;
    return DayWeather(
      condition: str(body['condition']),
      temperatureC: temp,
      minC: numOrNull(body['minTemperatureC']),
      maxC: numOrNull(body['maxTemperatureC']),
      rainChance: intOrNull(body['precipitationProbability']),
      humidity: intOrNull(body['humidity']),
      windKph: numOrNull(body['windKph']),
      fallback: body['fallbackUsed'] == true,
    );
  }

  String get label => weatherLabel(condition);
  IconData get icon => weatherIcon(condition);
}

String weatherLabel(String? condition) => switch (condition) {
      'clear' => 'Trời quang',
      'partly_cloudy' => 'Có mây rải rác',
      'cloudy' => 'Nhiều mây',
      'fog' => 'Sương mù',
      'drizzle' => 'Mưa phùn',
      'rain' => 'Có mưa',
      'showers' => 'Mưa rào',
      'thunderstorm' => 'Có dông',
      'snow' => 'Có tuyết',
      _ => 'Chưa rõ',
    };

IconData weatherIcon(String? condition) => switch (condition) {
      'clear' => Icons.wb_sunny_rounded,
      'partly_cloudy' => Icons.wb_cloudy_outlined,
      'cloudy' || 'fog' => Icons.cloud_rounded,
      'drizzle' || 'rain' || 'showers' => Icons.water_drop_rounded,
      'thunderstorm' => Icons.thunderstorm_rounded,
      'snow' => Icons.ac_unit_rounded,
      _ => Icons.cloud_queue_rounded,
    };

/// Icon from a planned rain probability (planner forecast has no code).
IconData rainIcon(int rain) => rain >= 60
    ? Icons.water_drop_rounded
    : (rain >= 30 ? Icons.wb_cloudy_outlined : Icons.wb_sunny_rounded);

/// City centres used when a trip has no stop with coordinates.
({double lat, double lng})? cityCenter(String destination) {
  final d = destination.toLowerCase();
  if (d.contains('hội an') || d.contains('hoi an') || d.contains('quảng nam')) {
    return (lat: 15.8801, lng: 108.3380);
  }
  if (d.contains('huế') || d.contains('hue')) {
    return (lat: 16.4637, lng: 107.5909);
  }
  if (d.contains('đà nẵng') || d.contains('da nang')) {
    return (lat: 16.0544, lng: 108.2022);
  }
  return null;
}
