import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/api/api_client.dart';
import '../../../core/api/json.dart';
import '../../../core/providers.dart';
import 'trip_models.dart';
import 'weather.dart';

/// Body of `POST /v1/ai/planner/generate` (backend `PlannerRequest`).
class PlannerRequest {
  const PlannerRequest({
    required this.destination,
    required this.startDate,
    required this.endDate,
    required this.travelers,
    required this.budgetMinor,
    required this.preferences,
    this.transport = 'MOTORBIKE',
  });

  final String destination;
  final String startDate;

  /// Exclusive: the backend plans `endDate - startDate` days.
  final String endDate;
  final int travelers;
  final int budgetMinor;
  final List<String> preferences;
  final String transport;

  Map<String, dynamic> toJson() => {
        'destination': destination,
        'startDate': startDate,
        'endDate': endDate,
        'travelers': travelers,
        'budgetMinor': budgetMinor,
        'currency': 'VND',
        'preferences': preferences,
        'transport': transport,
      };
}

/// All trip / planner / plan-tool calls (web `itineraryService` + `planToolService`).
class TripsRepository {
  TripsRepository(this._api);
  final ApiClient _api;

  /// Raw saved trips of the signed-in user, archived ones excluded.
  Future<List<Map<String, dynamic>>> listRaw() async {
    final payload = await _api.get('/trips');
    return dataList(payload).where((t) => t['status'] != 'ARCHIVED').toList();
  }

  Future<Map<String, dynamic>> get(String id) async {
    final trip = dataMap(await _api.get('/trips/${Uri.encodeComponent(id)}'));
    if (str(trip['id']).isEmpty) {
      throw ApiException(404,
          code: 'NOT_FOUND', message: 'Không tìm thấy lịch trình.');
    }
    return trip;
  }

  Future<Map<String, dynamic>> create(Map<String, dynamic> payload) async {
    final trip = dataMap(await _api.post('/trips', payload));
    if (str(trip['id']).isEmpty) {
      throw ApiException(500,
          message: 'Máy chủ không trả về lịch trình đã lưu.');
    }
    return trip;
  }

  Future<Map<String, dynamic>> customize(
      String id, Map<String, dynamic> payload) async {
    final trip = dataMap(await _api.patch('/trips/$id/customize', payload));
    if (str(trip['id']).isEmpty) {
      throw ApiException(500,
          message: 'Máy chủ không trả về lịch trình đã lưu.');
    }
    return trip;
  }

  Future<Map<String, dynamic>> transition(String id, String status) async =>
      dataMap(await _api.patch('/trips/$id/status', {'status': status}));

  /// DRAFT -> PLANNED after the first save. Best effort, never fails the save.
  Future<void> markPlanned(String id) async {
    try {
      await transition(id, 'PLANNED');
    } catch (_) {}
  }

  Future<void> publish(String id, {String visibility = 'PUBLIC'}) =>
      _api.post('/trips/$id/publish', {'visibility': visibility});

  /// AI planner — can take long, so it gets a 120 s timeout.
  Future<Map<String, dynamic>> generate(PlannerRequest request) async {
    final payload = await _api
        .withTimeout(const Duration(seconds: 120))
        .post('/ai/planner/generate', request.toJson());
    final plan = dataMap(payload);
    if (!isPlannerPlan(plan)) {
      throw ApiException(502, message: 'AI chưa trả về lịch trình hợp lệ.');
    }
    return plan;
  }

  /// `{data: {tool, data, provenance, traceId}}` → inner data.
  Object? _tool(Map<String, dynamic> payload) {
    final outer = payload['data'];
    if (outer is Map && outer.containsKey('data')) return outer['data'];
    return outer;
  }

  Future<List<ReplacementCandidate>> suggestReplacements({
    required String entityId,
    required String type,
    String? city,
    int limit = 5,
  }) async {
    final payload = await _api.post('/ai/tools/plan.suggest_replacements', {
      'entityId': entityId,
      'type': type,
      if (city != null && city.isNotEmpty) 'city': city,
      'limit': limit,
    });
    return asMapList(_tool(payload))
        .map(ReplacementCandidate.tryParse)
        .whereType<ReplacementCandidate>()
        .toList();
  }

  Future<PriceEstimate> estimatePrice(
      {required String entityId, required String type, String? city}) async {
    final payload = await _api.post('/ai/tools/plan.estimate_price', {
      'entityId': entityId,
      'type': type,
      if (city != null && city.isNotEmpty) 'city': city,
    });
    return PriceEstimate.fromJson(asMap(_tool(payload)));
  }

  /// Server review; falls back to the same arithmetic locally only when the
  /// server cannot be reached (a real HTTP error is surfaced).
  Future<BudgetReview> reviewBudget(ItineraryState state) async {
    final items = budgetItemsOf(state);
    try {
      final payload = await _api.post('/ai/tools/plan.review_budget', {
        'budgetMinor': state.meta.budget,
        'items': [
          for (final i in items)
            {
              'type': i.type,
              'estimatedCostMinor': i.estimatedCostMinor,
              'costSource': i.costSource
            },
        ],
      });
      return BudgetReview.fromJson(asMap(_tool(payload)));
    } on ApiException catch (e) {
      if (e.statusCode != 0) rethrow;
      return reviewBudgetLocally(state.meta.budget, items);
    }
  }

  Future<List<MyBooking>> myBookings() async =>
      dataList(await _api.get('/bookings')).map(MyBooking.fromJson).toList();

  /// `GET /weather?lat&lng&date` (not enveloped).
  Future<DayWeather?> weather(double lat, double lng, String date) async {
    final payload = await _api
        .get('/weather', query: {'lat': '$lat', 'lng': '$lng', 'date': date});
    return DayWeather.tryParse(payload);
  }
}

final tripsRepositoryProvider =
    Provider((ref) => TripsRepository(ref.watch(apiClientProvider)));

/// "Chuyến đi" tab: my saved trips with readiness + booking state.
final myTripsProvider =
    FutureProvider.autoDispose<List<TripSummary>>((ref) async {
  final repo = ref.watch(tripsRepositoryProvider);
  final results = await Future.wait<Object>([
    repo.listRaw(),
    repo.myBookings().catchError((_) => <MyBooking>[]),
  ]);
  final trips = results[0] as List<Map<String, dynamic>>;
  final bookings = results[1] as List<MyBooking>;
  return trips.map((t) => TripSummary.fromSaved(t, bookings)).toList()
    ..sort((a, b) => b.startDate.compareTo(a.startDate));
});

final tripDetailProvider =
    FutureProvider.autoDispose.family<Map<String, dynamic>, String>(
  (ref, id) => ref.watch(tripsRepositoryProvider).get(id),
);

typedef WeatherKey = ({double lat, double lng, String date});

/// Forecast for one place/date. Null when the provider has nothing.
final weatherProvider =
    FutureProvider.autoDispose.family<DayWeather?, WeatherKey>((ref, k) async {
  final link = ref.keepAlive();
  final timer = Timer(const Duration(minutes: 10), link.close);
  ref.onDispose(timer.cancel);
  return ref.watch(tripsRepositoryProvider).weather(k.lat, k.lng, k.date);
});

/// Live bookings, used to show the stay's booking status.
final myBookingsProvider = FutureProvider.autoDispose<List<MyBooking>>(
  (ref) => ref
      .watch(tripsRepositoryProvider)
      .myBookings()
      .catchError((_) => <MyBooking>[]),
);
