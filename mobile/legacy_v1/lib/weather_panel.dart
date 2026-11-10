import 'package:flutter/material.dart';

import 'location.dart';

const _conditionLabels = <String, String>{
  'clear': 'Trời quang',
  'partly_cloudy': 'Ít mây',
  'cloudy': 'Nhiều mây',
  'fog': 'Có sương mù',
  'drizzle': 'Mưa phùn',
  'rain': 'Có mưa',
  'snow': 'Có tuyết',
  'showers': 'Mưa rào',
  'thunderstorm': 'Có giông',
  'unknown': 'Chưa xác định',
};

/// Weather panel wired to the backend `/v1/weather` endpoint.
///
/// Renders explicit loading, error, stale and fallback states so a provider
/// outage is never presented as live data.
class WeatherPanel extends StatefulWidget {
  const WeatherPanel({required this.load, this.locationLabel, super.key});

  final Future<WeatherSnapshot> Function() load;
  final String? locationLabel;

  @override
  State<WeatherPanel> createState() => _WeatherPanelState();
}

class _WeatherPanelState extends State<WeatherPanel> {
  bool _loading = true;
  String? _error;
  WeatherSnapshot? _weather;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final result = await widget.load();
      if (!mounted) return;
      setState(() {
        _weather = result;
        _loading = false;
      });
    } catch (exception) {
      if (!mounted) return;
      setState(() {
        _weather = null;
        _error = exception.toString();
        _loading = false;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    if (_loading) {
      return const Card(
        key: Key('weather-loading'),
        child: ListTile(
          leading: SizedBox(
            width: 20,
            height: 20,
            child: CircularProgressIndicator(strokeWidth: 2),
          ),
          title: Text('Đang tải thời tiết…'),
        ),
      );
    }

    final weather = _weather;
    if (_error != null || weather == null) {
      return Card(
        key: const Key('weather-error'),
        color: const Color(0xFFFFF7E6),
        child: Padding(
          padding: const EdgeInsets.all(16),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const Text('Thời tiết tạm thời chưa khả dụng.',
                  style: TextStyle(fontWeight: FontWeight.w700)),
              const SizedBox(height: 4),
              Text(_error ?? 'Không có dữ liệu thời tiết.',
                  style: const TextStyle(fontSize: 12, color: Color(0xFF6E6E66))),
              const SizedBox(height: 8),
              OutlinedButton(
                  key: const Key('weather-retry'),
                  onPressed: _load,
                  child: const Text('Thử lại')),
            ],
          ),
        ),
      );
    }

    return Card(
      key: const Key('weather-data'),
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            if (widget.locationLabel != null)
              Text(widget.locationLabel!,
                  style: const TextStyle(fontWeight: FontWeight.w700)),
            if (weather.isStale)
              const Padding(
                padding: EdgeInsets.only(top: 6),
                child: Text(
                  'Dữ liệu có thể đã cũ, hãy kiểm tra lại trước khi lên đường.',
                  style: TextStyle(fontSize: 12, color: Color(0xFFB45309)),
                ),
              ),
            if (weather.fallbackUsed)
              Padding(
                padding: const EdgeInsets.only(top: 6),
                child: Text(
                  'Đang dùng provider dự phòng'
                  '${weather.providerUsed != null ? ': ${weather.providerUsed}' : ''}.',
                  style: const TextStyle(fontSize: 12, color: Color(0xFFB45309)),
                ),
              ),
            const SizedBox(height: 10),
            Row(children: [
              const Icon(Icons.thermostat, size: 20),
              const SizedBox(width: 8),
              Text(
                '${_format(weather.temperatureC)}°C'
                '${weather.feelsLikeC != null ? ' · cảm giác ${_format(weather.feelsLikeC!)}°C' : ''}',
                style: const TextStyle(fontWeight: FontWeight.w700),
              ),
            ]),
            const SizedBox(height: 6),
            Text(weather.conditionText ??
                _conditionLabels[weather.condition] ??
                _conditionLabels['unknown']!),
            Text('Khả năng mưa: ${weather.precipitationProbability}%'),
            if (weather.humidity != null) Text('Độ ẩm: ${weather.humidity}%'),
            if (weather.windKph != null)
              Text('Gió: ${_format(weather.windKph!)} km/h'),
            const SizedBox(height: 8),
            Text(
              'Nguồn: ${weather.providerUsed ?? weather.source} · ${weather.freshness}'
              '${weather.cacheHit ? ' · cache' : ''}',
              style: const TextStyle(fontSize: 12, color: Color(0xFF6E6E66)),
            ),
          ],
        ),
      ),
    );
  }

  static String _format(double value) =>
      value == value.roundToDouble() ? value.toStringAsFixed(0) : value.toStringAsFixed(1);
}
