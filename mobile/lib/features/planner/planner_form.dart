import '../../data/catalog.dart';
import '../trips/data/trip_models.dart';
import '../trips/data/trips_repository.dart';

/// Interests of the web planner (`INTEREST_OPTIONS`), sent as `preferences`.
const plannerInterests = <({String id, String label})>[
  (id: 'history', label: 'Lịch sử'),
  (id: 'food', label: 'Ẩm thực'),
  (id: 'culture', label: 'Văn hóa'),
  (id: 'nature', label: 'Thiên nhiên'),
  (id: 'shopping', label: 'Mua sắm'),
  (id: 'adventure', label: 'Khám phá'),
];

/// Budget presets of the web hero search (`getInitialBudget`).
const budgetPresets = <({String label, int value})>[
  (label: 'Dưới 5 triệu', value: 4000000),
  (label: '5 – 10 triệu', value: 7500000),
  (label: '10 – 20 triệu', value: 15000000),
  (label: 'Trên 20 triệu', value: 25000000),
];

/// Backend `PlannerRequest.transport` (affects travel minutes between stops).
const transportOptions = <({String id, String label})>[
  (id: 'MOTORBIKE', label: 'Xe máy'),
  (id: 'CAR', label: 'Ô tô'),
  (id: 'WALK', label: 'Đi bộ'),
  (id: 'PUBLIC_TRANSIT', label: 'Xe buýt'),
];

const maxPlanDays = 14;

String _fold(String s) => s
    .toLowerCase()
    .replaceAll(RegExp('[àáạảãâầấậẩẫăằắặẳẵ]'), 'a')
    .replaceAll(RegExp('[èéẹẻẽêềếệểễ]'), 'e')
    .replaceAll(RegExp('[ìíịỉĩ]'), 'i')
    .replaceAll(RegExp('[òóọỏõôồốộổỗơờớợởỡ]'), 'o')
    .replaceAll(RegExp('[ùúụủũưừứựửữ]'), 'u')
    .replaceAll(RegExp('[ỳýỵỷỹ]'), 'y')
    .replaceAll('đ', 'd')
    .trim();

/// Maps a route `destination` (label, API key or web province) to a city label.
String? matchCity(String? raw) {
  if (raw == null || raw.trim().isEmpty) return null;
  final v = _fold(raw);
  if (v.contains('quang nam') || v.contains('hoi an')) return 'Hội An';
  if (v.contains('hue')) return 'Huế';
  for (final c in supportedCities) {
    if (_fold(c.label) == v || _fold(c.api) == v) return c.label;
  }
  return null;
}

/// Form state of the planner. Pure, so validation is unit-testable.
class PlannerForm {
  PlannerForm({
    this.city,
    this.start,
    this.end,
    this.travelers = 2,
    this.budget,
    Set<String>? interests,
    this.transport = 'MOTORBIKE',
  }) : interests = interests ?? {'food', 'nature'};

  String? city;
  DateTime? start;
  DateTime? end;
  int travelers;
  int? budget;
  Set<String> interests;
  String transport;

  /// Inclusive number of days the traveller picked.
  int get days =>
      start == null ? 0 : (end ?? start)!.difference(start!).inDays + 1;

  /// Error per step (0: where/when, 1: budget/people, 2: style), null = ok.
  String? errorFor(int step) => switch (step) {
        0 => city == null
            ? 'Hãy chọn điểm đến.'
            : (start == null ? 'Hãy chọn ngày đi và ngày về.' : null),
        1 => (budget ?? 0) <= 0
            ? 'Hãy nhập ngân sách dự kiến.'
            : (travelers < 1 || travelers > 20
                ? 'Số người từ 1 đến 20.'
                : null),
        _ => interests.isEmpty ? 'Hãy chọn ít nhất một sở thích.' : null,
      };

  /// First step with an error, or null when the form is complete.
  int? get firstInvalidStep {
    for (var i = 0; i < 3; i++) {
      if (errorFor(i) != null) return i;
    }
    return null;
  }

  PlannerRequest toRequest() {
    final s = start!;
    final startIso = todayIso(s);
    return PlannerRequest(
      destination: city!,
      startDate: startIso,
      // The backend plans [startDate, endDate): endDate = start + days (web).
      endDate: dateOfDay(startIso, days + 1),
      travelers: travelers,
      budgetMinor: budget!,
      preferences:
          plannerInterests.map((i) => i.id).where(interests.contains).toList(),
      transport: transport,
    );
  }
}
