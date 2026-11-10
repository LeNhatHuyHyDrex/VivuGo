import 'package:flutter_test/flutter_test.dart';
import 'package:vivugo/features/trips/data/trip_models.dart';

import 'fixtures.dart';

void main() {
  group('planToState', () {
    final s = planToState(plannerPlanJson());

    test('maps days, stops, lodging and honest prices', () {
      expect(s.meta.title, 'Lộ trình Đà Nẵng');
      expect(s.meta.dayCount, 2);
      expect(s.meta.travelers, 2);
      expect(s.meta.budget, 5000000);
      expect(s.meta.dayThemes[1], 'Biển và bán đảo');
      expect(s.meta.dayWeather[1]!.rain, 70);
      expect(s.points, hasLength(2));
      final sight = s.points.first;
      expect(sight.estimatedCost, 0);
      expect(sight.costSource, CostSource.unknown);
      expect(sight.provider, 'Google Maps');
      expect(sight.note, 'Ngắm toàn cảnh buổi sáng.');
      final food = s.points[1];
      expect(food.type, StopType.restaurant);
      expect(food.estimatedCost, 120000);
      expect(food.travelMinutes, 18);
      expect(s.lodging!.total, 900000);
      expect(s.lodging!.canBook, isTrue);
      expect(totalTripCost(s), 1020000);
    });

    test('buildTripPayload round-trips through tripToState', () {
      final payload = buildTripPayload(s);
      expect(payload['startDate'], '2026-11-02');
      expect(payload['endDate'], '2026-11-03');
      final items = payload['items'] as List;
      expect(items.first['kind'], 'ACCOMMODATION');
      expect(items.first['lodging']['pricePerNightMinor'], 900000);
      final back =
          tripToState({...payload, 'id': 'x', 'visibility': 'PRIVATE'});
      expect(back.points.map((p) => p.name),
          ['Bán đảo Sơn Trà', 'Mì Quảng Bà Mua']);
      expect(back.lodging!.name, 'Khách sạn Biển Xanh');
      expect(totalTripCost(back), totalTripCost(s));
      expect(back.meta.dayThemes[1], 'Biển và bán đảo');
    });
  });

  test('reorderDay swaps time slots and keeps other days', () {
    final s = planToState(plannerPlanJson());
    final out = reorderDay(s.points, 1, 1, 0);
    final day1 = out.where((p) => p.day == 1).toList()
      ..sort((a, b) => a.time.compareTo(b.time));
    expect(day1.first.name, 'Mì Quảng Bà Mua');
    expect(day1.first.time, '09:00');
  });

  test('resolveOverlaps pushes overlapping stops later', () {
    const a = RoutePoint(
        id: 'a',
        name: 'A',
        time: '09:00',
        endTime: '11:00',
        durationMinutes: 120,
        type: StopType.attraction,
        day: 1);
    const b = RoutePoint(
        id: 'b',
        name: 'B',
        time: '10:00',
        durationMinutes: 60,
        type: StopType.attraction,
        day: 1);
    final out = resolveOverlaps([a, b]);
    expect(out[1].time, '11:10');
  });

  test('reviewBudgetLocally mirrors backend arithmetic', () {
    final r = reviewBudgetLocally(1000000, [
      (
        type: 'ACCOMMODATION',
        estimatedCostMinor: 600000,
        costSource: 'VND_CATALOG'
      ),
      (type: 'RESTAURANT', estimatedCostMinor: 300000, costSource: 'MANUAL'),
      (type: 'PLACE', estimatedCostMinor: 0, costSource: 'UNKNOWN'),
    ]);
    expect(r.totalMinor, 900000);
    expect(r.contingencyPct, 15);
    expect(r.withBufferMinor, 1035000);
    expect(r.overBudget, isTrue);
    expect(r.accommodationPct + r.foodPct + r.activitiesPct, 100);
  });

  test('TripSummary phase and checklist', () {
    final t = TripSummary.fromSaved(savedTripJson(), const [], '2026-11-02');
    expect(t.phase, TripPhase.ongoing);
    expect(t.totalCost, 900000);
    expect(t.checklist.map((c) => c.id),
        containsAll(['lodging', 'prices', 'budget']));
    expect(t.checklist.firstWhere((c) => c.id == 'prices').done, isFalse);
    expect(
        phaseOf('2026-11-02', '2026-11-03', '2026-10-01'), TripPhase.upcoming);
    expect(
        phaseOf('2026-11-02', '2026-11-03', '2026-12-01'), TripPhase.completed);
  });
}
