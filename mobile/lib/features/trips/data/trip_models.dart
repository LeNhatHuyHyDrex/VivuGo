/// Itinerary model shared by the planner and the trips feature.
///
/// Dart port of web `pages/ItineraryDetail/itineraryModel.ts` + `types.ts`:
/// one place that converts between the three shapes of an itinerary —
/// planner plan (`POST /v1/ai/planner/generate`) ⇄ editor state ⇄ saved trip
/// (`/v1/trips`). Money is whole VND everywhere (never divide by 100) and
/// unknown prices stay unknown ("Chưa có giá"), never invented.
library;

import 'dart:math' as math;

import 'package:flutter/foundation.dart';

import '../../../core/api/json.dart';

final _dateRe = RegExp(r'^\d{4}-\d{2}-\d{2}$');
const _keep = Object();

bool isIsoDate(Object? value) => value is String && _dateRe.hasMatch(value);

/// `YYYY-MM-DD` of today in the device timezone.
String todayIso([DateTime? now]) {
  final d = now ?? DateTime.now();
  return '${d.year.toString().padLeft(4, '0')}-${d.month.toString().padLeft(2, '0')}-${d.day.toString().padLeft(2, '0')}';
}

DateTime _utc(String iso) {
  final p = iso.split('-').map(int.parse).toList();
  return DateTime.utc(p[0], p[1], p[2]);
}

String _isoOf(DateTime d) =>
    '${d.year.toString().padLeft(4, '0')}-${d.month.toString().padLeft(2, '0')}-${d.day.toString().padLeft(2, '0')}';

/// Date of trip day [day] (1-based).
String dateOfDay(String startDate, int day) {
  if (!isIsoDate(startDate)) return startDate;
  return _isoOf(_utc(startDate).add(Duration(days: math.max(day - 1, 0))));
}

/// 1-based day number of [date] inside a trip starting on [startDate].
int dayNumberOf(String? date, String startDate) {
  if (!isIsoDate(date) || !isIsoDate(startDate)) return 1;
  final diff = _utc(date!).difference(_utc(startDate)).inDays;
  return math.max(diff, 0) + 1;
}

/// Local [DateTime] (midnight) for an ISO date, for display.
DateTime? localDate(String? iso) {
  if (!isIsoDate(iso)) return null;
  final p = iso!.split('-').map(int.parse).toList();
  return DateTime(p[0], p[1], p[2]);
}

/// "14/10" from `2026-10-14`.
String shortDate(String iso) {
  final p = iso.split('-');
  return p.length == 3 ? '${p[2]}/${p[1]}' : iso;
}

/// "14/10/2026" from `2026-10-14`.
String longDate(String iso) {
  final p = iso.split('-');
  return p.length == 3 ? '${p[2]}/${p[1]}/${p[0]}' : iso;
}

int toMinutes(String time) {
  final parts = time.split(':');
  if (parts.length < 2) return 9 * 60;
  final h = int.tryParse(parts[0]);
  final m = int.tryParse(parts[1]);
  return h != null && m != null ? h * 60 + m : 9 * 60;
}

String toClock(num minutes) {
  final clamped = math.max(0, math.min(minutes.round(), 23 * 60 + 59));
  return '${(clamped ~/ 60).toString().padLeft(2, '0')}:${(clamped % 60).toString().padLeft(2, '0')}';
}

// ─── Types ───

enum StopType {
  hotel('Chỗ ở'),
  restaurant('Ăn uống'),
  attraction('Tham quan'),
  shopping('Hoạt động'),
  other('Khác');

  const StopType(this.label);
  final String label;
}

StopType toStopType(Object? kind) => switch (str(kind).toUpperCase()) {
      'ACCOMMODATION' || 'HOTEL' => StopType.hotel,
      'RESTAURANT' => StopType.restaurant,
      'ACTIVITY' => StopType.shopping,
      'NOTE' || 'TRANSPORT' => StopType.other,
      _ => StopType.attraction,
    };

String toKind(StopType t) => switch (t) {
      StopType.hotel => 'ACCOMMODATION',
      StopType.restaurant => 'RESTAURANT',
      StopType.shopping => 'ACTIVITY',
      StopType.other => 'NOTE',
      StopType.attraction => 'PLACE',
    };

/// Catalog type used by the plan tools (`plan.*`).
String toolType(StopType t) => switch (t) {
      StopType.hotel => 'ACCOMMODATION',
      StopType.restaurant => 'RESTAURANT',
      _ => 'PLACE',
    };

/// Cost provenance: VND catalog price, manual user edit, or unknown.
enum CostSource {
  catalog('VND_CATALOG'),
  manual('MANUAL'),
  unknown('UNKNOWN');

  const CostSource(this.api);
  final String api;

  static CostSource parse(Object? v) => switch (v) {
        'VND_CATALOG' => CostSource.catalog,
        'MANUAL' => CostSource.manual,
        _ => CostSource.unknown,
      };
}

String? providerLabel(Object? source) => switch (source) {
      'GOOGLE_PLACES' => 'Google Maps',
      'VIVUGO' => 'VivuGo',
      'MANUAL_IMPORT' => 'Nhập tay',
      _ => null,
    };

double? _coord(Object? v) {
  final n = numOrNull(v);
  return n == null || !n.isFinite ? null : n;
}

bool hasRealCoords(double? lat, double? lng) =>
    lat != null &&
    lng != null &&
    lat.isFinite &&
    lng.isFinite &&
    !(lat == 0 && lng == 0);

/// One stop of the itinerary.
@immutable
class RoutePoint {
  const RoutePoint({
    required this.id,
    required this.name,
    required this.time,
    required this.type,
    required this.day,
    this.entityId,
    this.lat,
    this.lng,
    this.endTime,
    this.durationMinutes,
    this.address = '',
    this.city,
    this.imageUrl,
    this.rating,
    this.estimatedCost = 0,
    this.unitCost,
    this.quantity,
    this.costSource = CostSource.unknown,
    this.costNote,
    this.note,
    this.travelMinutes,
    this.travelMeters,
    this.slug,
    this.hours,
    this.openStatus,
    this.provider,
  });

  final String id;
  final String? entityId;
  final String name;
  final double? lat;
  final double? lng;

  /// `HH:mm`.
  final String time;
  final String? endTime;
  final int? durationMinutes;
  final StopType type;
  final int day;
  final String address;
  final String? city;
  final String? imageUrl;
  final double? rating;

  /// Total for the whole party in VND; 0 = unknown.
  final int estimatedCost;
  final int? unitCost;
  final int? quantity;
  final CostSource costSource;
  final String? costNote;

  /// Why the AI placed it here (rationale) or the user's note.
  final String? note;
  final int? travelMinutes;
  final int? travelMeters;
  final String? slug;

  /// Provider opening hours for that day (only when known).
  final String? hours;

  /// `OPEN` / `CLOSED` only when certain.
  final String? openStatus;

  /// Data source label, e.g. "Google Maps".
  final String? provider;

  bool get hasCoords => hasRealCoords(lat, lng);
  bool get priceKnown => estimatedCost > 0;

  RoutePoint copyWith({
    String? id,
    Object? entityId = _keep,
    String? name,
    Object? lat = _keep,
    Object? lng = _keep,
    String? time,
    Object? endTime = _keep,
    Object? durationMinutes = _keep,
    StopType? type,
    int? day,
    String? address,
    Object? city = _keep,
    Object? imageUrl = _keep,
    Object? rating = _keep,
    int? estimatedCost,
    Object? unitCost = _keep,
    Object? quantity = _keep,
    CostSource? costSource,
    Object? costNote = _keep,
    Object? note = _keep,
    Object? travelMinutes = _keep,
    Object? travelMeters = _keep,
    Object? slug = _keep,
    Object? hours = _keep,
    Object? openStatus = _keep,
    Object? provider = _keep,
  }) =>
      RoutePoint(
        id: id ?? this.id,
        entityId:
            identical(entityId, _keep) ? this.entityId : entityId as String?,
        name: name ?? this.name,
        lat: identical(lat, _keep) ? this.lat : lat as double?,
        lng: identical(lng, _keep) ? this.lng : lng as double?,
        time: time ?? this.time,
        endTime: identical(endTime, _keep) ? this.endTime : endTime as String?,
        durationMinutes: identical(durationMinutes, _keep)
            ? this.durationMinutes
            : durationMinutes as int?,
        type: type ?? this.type,
        day: day ?? this.day,
        address: address ?? this.address,
        city: identical(city, _keep) ? this.city : city as String?,
        imageUrl:
            identical(imageUrl, _keep) ? this.imageUrl : imageUrl as String?,
        rating: identical(rating, _keep) ? this.rating : rating as double?,
        estimatedCost: estimatedCost ?? this.estimatedCost,
        unitCost: identical(unitCost, _keep) ? this.unitCost : unitCost as int?,
        quantity: identical(quantity, _keep) ? this.quantity : quantity as int?,
        costSource: costSource ?? this.costSource,
        costNote:
            identical(costNote, _keep) ? this.costNote : costNote as String?,
        note: identical(note, _keep) ? this.note : note as String?,
        travelMinutes: identical(travelMinutes, _keep)
            ? this.travelMinutes
            : travelMinutes as int?,
        travelMeters: identical(travelMeters, _keep)
            ? this.travelMeters
            : travelMeters as int?,
        slug: identical(slug, _keep) ? this.slug : slug as String?,
        hours: identical(hours, _keep) ? this.hours : hours as String?,
        openStatus: identical(openStatus, _keep)
            ? this.openStatus
            : openStatus as String?,
        provider:
            identical(provider, _keep) ? this.provider : provider as String?,
      );
}

/// ONE stay for the whole trip, priced once (never repeated per day).
@immutable
class LodgingStay {
  const LodgingStay({
    required this.name,
    required this.nights,
    required this.rooms,
    required this.checkInDate,
    required this.checkOutDate,
    this.entityId,
    this.slug,
    this.address = '',
    this.city,
    this.lat,
    this.lng,
    this.imageUrl,
    this.rating,
    this.pricePerNight = 0,
    this.total = 0,
    this.costSource = CostSource.unknown,
    this.costNote,
    this.isPartner = false,
    this.canBook = false,
  });

  final String? entityId;
  final String? slug;
  final String name;
  final String address;
  final String? city;
  final double? lat;
  final double? lng;
  final String? imageUrl;
  final double? rating;
  final int nights;
  final int rooms;
  final String checkInDate;
  final String checkOutDate;
  final int pricePerNight;
  final int total;
  final CostSource costSource;
  final String? costNote;

  /// VivuGo partner with live inventory: the UI offers "Đặt phòng".
  final bool isPartner;
  final bool canBook;

  bool get hasCoords => hasRealCoords(lat, lng);

  LodgingStay copyWith({
    Object? entityId = _keep,
    Object? slug = _keep,
    String? name,
    String? address,
    Object? city = _keep,
    Object? lat = _keep,
    Object? lng = _keep,
    Object? imageUrl = _keep,
    Object? rating = _keep,
    int? nights,
    int? rooms,
    String? checkInDate,
    String? checkOutDate,
    int? pricePerNight,
    int? total,
    CostSource? costSource,
    Object? costNote = _keep,
    bool? isPartner,
    bool? canBook,
  }) =>
      LodgingStay(
        entityId:
            identical(entityId, _keep) ? this.entityId : entityId as String?,
        slug: identical(slug, _keep) ? this.slug : slug as String?,
        name: name ?? this.name,
        address: address ?? this.address,
        city: identical(city, _keep) ? this.city : city as String?,
        lat: identical(lat, _keep) ? this.lat : lat as double?,
        lng: identical(lng, _keep) ? this.lng : lng as double?,
        imageUrl:
            identical(imageUrl, _keep) ? this.imageUrl : imageUrl as String?,
        rating: identical(rating, _keep) ? this.rating : rating as double?,
        nights: nights ?? this.nights,
        rooms: rooms ?? this.rooms,
        checkInDate: checkInDate ?? this.checkInDate,
        checkOutDate: checkOutDate ?? this.checkOutDate,
        pricePerNight: pricePerNight ?? this.pricePerNight,
        total: total ?? this.total,
        costSource: costSource ?? this.costSource,
        costNote:
            identical(costNote, _keep) ? this.costNote : costNote as String?,
        isPartner: isPartner ?? this.isPartner,
        canBook: canBook ?? this.canBook,
      );
}

/// Forecast the plan was generated with (planner payload, not persisted).
@immutable
class PlannedWeather {
  const PlannedWeather(
      {required this.temp, required this.rain, this.condition});
  final int temp;
  final int rain;
  final String? condition;
}

@immutable
class TripMeta {
  const TripMeta({
    required this.title,
    required this.destination,
    required this.startDate,
    required this.dayCount,
    this.travelers = 1,
    this.budget = 0,
    this.published = false,
    this.status,
    this.moderation,
    this.reason,
    this.dayThemes = const {},
    this.dayWhy = const {},
    this.dayWeather = const {},
    this.warnings = const [],
  });

  final String title;
  final String destination;

  /// `YYYY-MM-DD` of day 1.
  final String startDate;
  final int dayCount;
  final int travelers;

  /// Planned budget in VND (0 = not set).
  final int budget;

  /// Shared to the community (visibility != PRIVATE).
  final bool published;

  /// Backend trip status (saved trips only): DRAFT, PLANNED, …
  final String? status;
  final String? moderation;
  final String? reason;
  final Map<int, String> dayThemes;
  final Map<int, String> dayWhy;
  final Map<int, PlannedWeather> dayWeather;
  final List<String> warnings;

  String get endDate => dateOfDay(startDate, dayCount);

  TripMeta copyWith({
    String? title,
    String? destination,
    String? startDate,
    int? dayCount,
    int? travelers,
    int? budget,
    bool? published,
    Object? status = _keep,
    Object? moderation = _keep,
    Map<int, String>? dayThemes,
    Map<int, String>? dayWhy,
    Map<int, PlannedWeather>? dayWeather,
    List<String>? warnings,
  }) =>
      TripMeta(
        title: title ?? this.title,
        destination: destination ?? this.destination,
        startDate: startDate ?? this.startDate,
        dayCount: dayCount ?? this.dayCount,
        travelers: travelers ?? this.travelers,
        budget: budget ?? this.budget,
        published: published ?? this.published,
        status: identical(status, _keep) ? this.status : status as String?,
        moderation: identical(moderation, _keep)
            ? this.moderation
            : moderation as String?,
        reason: reason,
        dayThemes: dayThemes ?? this.dayThemes,
        dayWhy: dayWhy ?? this.dayWhy,
        dayWeather: dayWeather ?? this.dayWeather,
        warnings: warnings ?? this.warnings,
      );
}

@immutable
class ItineraryState {
  const ItineraryState(
      {required this.points, required this.lodging, required this.meta});
  final List<RoutePoint> points;
  final LodgingStay? lodging;
  final TripMeta meta;

  int get dayCount =>
      [meta.dayCount, ...points.map((p) => p.day), 1].reduce(math.max);
  List<RoutePoint> pointsOfDay(int day) =>
      points.where((p) => p.day == day).toList();
}

// ─── Planner plan → editor state ───

/// True when [plan] looks like an `ItineraryPlan` (version 1 with days).
bool isPlannerPlan(Object? plan) =>
    plan is Map && plan['version'] == 1 && plan['days'] is List;

ItineraryState planToState(Map<String, dynamic> plan) {
  final request = asMap(plan['request']);
  final days = asMapList(plan['days']);
  final startDate = isIsoDate(request['startDate'])
      ? str(request['startDate'])
      : (days.isNotEmpty && isIsoDate(days.first['date'])
          ? str(days.first['date'])
          : todayIso());
  final destination = str(request['destination']);
  final points = <RoutePoint>[];
  final dayThemes = <int, String>{};
  final dayWhy = <int, String>{};
  final dayWeather = <int, PlannedWeather>{};

  for (var dayIndex = 0; dayIndex < days.length; dayIndex++) {
    final day = days[dayIndex];
    final dayNumber = dayIndex + 1;
    final theme = strOrNull(day['theme']);
    if (theme != null) dayThemes[dayNumber] = theme;
    final why = strOrNull(day['rationale']);
    if (why != null) dayWhy[dayNumber] = why;
    final weather = asMap(day['weather']);
    final temp = numOrNull(weather['temperatureC']);
    if (temp != null) {
      dayWeather[dayNumber] = PlannedWeather(
        temp: temp.round(),
        rain: numOrNull(weather['precipitationProbability'])?.round() ?? 0,
        condition: strOrNull(weather['condition']),
      );
    }
    final items = asMapList(day['items']);
    for (var index = 0; index < items.length; index++) {
      final item = items[index];
      final known = item['costSource'] == 'VND_CATALOG';
      final open = item['openStatus'];
      points.add(RoutePoint(
        id: 'ai-$dayNumber-$index',
        entityId: strOrNull(item['entityId']),
        name: strOrNull(item['title']) ?? 'Điểm đến',
        lat: _coord(item['lat']),
        lng: _coord(item['lng']),
        time: strOrNull(item['startTime']) ?? '09:00',
        endTime: strOrNull(item['endTime']),
        durationMinutes: intOrNull(item['durationMinutes']),
        type: toStopType(item['type']),
        day: dayNumber,
        address: str(item['address']),
        city: strOrNull(item['city']) ??
            (destination.isEmpty ? null : destination),
        imageUrl: strOrNull(item['imageUrl']),
        rating: numOrNull(item['rating']),
        estimatedCost: known
            ? (numOrNull(item['estimatedCostMinor'])?.truncate() ?? 0)
            : 0,
        unitCost: intOrNull(item['unitCostMinor']),
        quantity: intOrNull(item['quantity']),
        costSource: known ? CostSource.catalog : CostSource.unknown,
        costNote: known ? null : (strOrNull(item['costNote']) ?? 'Chưa có giá'),
        note: strOrNull(item['rationale']),
        travelMinutes: intOrNull(item['travelMinutesFromPrevious']),
        travelMeters: intOrNull(item['distanceMetersFromPrevious']),
        slug: strOrNull(item['slug']),
        hours: strOrNull(item['hours']),
        openStatus: open == 'OPEN' || open == 'CLOSED' ? open as String : null,
        provider: providerLabel(asMap(item['source'])['source']),
      ));
    }
  }

  final l = asMap(plan['lodging']);
  LodgingStay? lodging;
  if (l.isNotEmpty) {
    final known = l['costSource'] == 'VND_CATALOG';
    lodging = LodgingStay(
      entityId: strOrNull(l['entityId']),
      slug: strOrNull(l['slug']),
      name: strOrNull(l['title']) ?? 'Chỗ ở',
      address: str(l['address']),
      city: strOrNull(l['city']) ?? (destination.isEmpty ? null : destination),
      lat: _coord(l['lat']),
      lng: _coord(l['lng']),
      imageUrl: strOrNull(l['imageUrl']),
      rating: numOrNull(l['rating']),
      nights: intOrNull(l['nights']) ?? 1,
      rooms: intOrNull(l['rooms']) ?? 1,
      checkInDate:
          isIsoDate(l['checkInDate']) ? str(l['checkInDate']) : startDate,
      checkOutDate: isIsoDate(l['checkOutDate'])
          ? str(l['checkOutDate'])
          : dateOfDay(startDate, math.max(days.length, 2)),
      pricePerNight: numOrNull(l['pricePerNightMinor'])?.truncate() ?? 0,
      total: numOrNull(l['totalMinor'])?.truncate() ?? 0,
      costSource: known ? CostSource.catalog : CostSource.unknown,
      costNote: known ? null : (strOrNull(l['costNote']) ?? 'Chưa có giá'),
      isPartner: l['isPartner'] == true,
      canBook: l['canBook'] == true,
    );
  }

  final title = 'Lộ trình $destination'.trim();
  return ItineraryState(
    points: points,
    lodging: lodging,
    meta: TripMeta(
      title: title == 'Lộ trình' ? 'Lộ trình AI' : title,
      destination: destination,
      startDate: startDate,
      dayCount: days.isEmpty ? 1 : days.length,
      travelers: intOrNull(request['travelers']) ?? 1,
      budget: intOrNull(request['budgetMinor']) ?? 0,
      reason: 'Lịch trình do AI gợi ý từ dữ liệu địa điểm thật.',
      dayThemes: dayThemes,
      dayWhy: dayWhy,
      dayWeather: dayWeather,
      warnings: asStringList(plan['warnings']),
    ),
  );
}

// ─── Saved trip → editor state ───

ItineraryState tripToState(Map<String, dynamic> trip) {
  final rawItems = asMapList(trip['items']);
  final dayMeta = asMapList(trip['days']);
  final dates = <String>{
    ...dayMeta.map((d) => d['date']).where(isIsoDate).cast<String>(),
    ...rawItems.map((i) => i['date']).where(isIsoDate).cast<String>(),
  }.toList()
    ..sort();
  final startDate = isIsoDate(trip['startDate'])
      ? str(trip['startDate'])
      : (dates.isNotEmpty
          ? dates.first
          : (str(trip['createdAt']).length >= 10
              ? str(trip['createdAt']).substring(0, 10)
              : todayIso()));
  final endDate = isIsoDate(trip['endDate'])
      ? str(trip['endDate'])
      : (dates.isNotEmpty ? dates.last : startDate);
  final spanDays =
      [dayNumberOf(endDate, startDate), dates.length, 1].reduce(math.max);
  final destination = str(trip['destination']);

  final dayThemes = <int, String>{};
  final dayWhy = <int, String>{};
  for (final d in dayMeta) {
    if (!isIsoDate(d['date'])) continue;
    final n = dayNumberOf(str(d['date']), startDate);
    final t = strOrNull(d['title']);
    if (t != null) dayThemes[n] = t;
    final note = strOrNull(d['note']);
    if (note != null) dayWhy[n] = note;
  }

  bool isStay(Map<String, dynamic> i) =>
      str(i['kind']).toUpperCase() == 'ACCOMMODATION';
  final stayItems = rawItems.where(isStay).toList();
  final points = rawItems.where((i) => !isStay(i)).map((item) {
    final cost = numOrNull(item['estimatedCostMinor'])?.truncate() ?? 0;
    final open = item['openStatus'];
    final cs = CostSource.parse(item['costSource']);
    return RoutePoint(
      id: strOrNull(item['id']) ?? 'item-${item.hashCode}',
      entityId: strOrNull(item['entityId']),
      name: strOrNull(item['title']) ?? 'Điểm đến',
      lat: _coord(item['latitude']),
      lng: _coord(item['longitude']),
      time: strOrNull(item['startTime']) ?? '09:00',
      endTime: strOrNull(item['endTime']),
      durationMinutes: intOrNull(item['durationMinutes']),
      type: toStopType(item['kind']),
      day: dayNumberOf(strOrNull(item['date']), startDate),
      address: str(item['address']),
      city:
          strOrNull(item['city']) ?? (destination.isEmpty ? null : destination),
      imageUrl: strOrNull(item['imageUrl']),
      rating: numOrNull(item['rating']),
      estimatedCost: cost,
      unitCost: intOrNull(item['unitCostMinor']),
      quantity: intOrNull(item['quantity']),
      costSource: cs,
      costNote: cost > 0 ? null : 'Chưa có giá',
      note: strOrNull(item['note']) ?? strOrNull(item['rationale']),
      travelMinutes: intOrNull(item['travelMinutesFromPrevious']),
      travelMeters: intOrNull(item['distanceMetersFromPrevious']),
      slug: strOrNull(item['slug']),
      hours: strOrNull(item['hours']),
      openStatus: open == 'OPEN' || open == 'CLOSED' ? open as String : null,
      provider: strOrNull(item['provider']),
    );
  }).toList()
    ..sort((a, b) =>
        a.day != b.day ? a.day.compareTo(b.day) : a.time.compareTo(b.time));

  LodgingStay? lodging;
  if (stayItems.isNotEmpty) {
    final first = stayItems.first;
    final info = asMap(first['lodging']);
    final hasInfo = info.isNotEmpty;
    // Legacy trips repeated the hotel once per day: fold them back into ONE stay.
    final legacyTotal = stayItems.fold<num>(
        0, (sum, i) => sum + (numOrNull(i['estimatedCostMinor']) ?? 0));
    final infoNights = intOrNull(info['nights']) ?? 0;
    final nights = math.max(
        1,
        infoNights > 0
            ? infoNights
            : (stayItems.length > 1 ? stayItems.length : spanDays - 1));
    final rooms = math.max(1, intOrNull(info['rooms']) ?? 1);
    final total = hasInfo
        ? (numOrNull(first['estimatedCostMinor'])?.truncate() ?? 0)
        : legacyTotal.truncate();
    final infoPerNight = numOrNull(info['pricePerNightMinor'])?.truncate() ?? 0;
    lodging = LodgingStay(
      entityId: strOrNull(first['entityId']),
      slug: strOrNull(info['slug']) ?? strOrNull(first['slug']),
      name: strOrNull(first['title']) ?? 'Chỗ ở',
      address: str(first['address']),
      city: strOrNull(first['city']) ??
          (destination.isEmpty ? null : destination),
      lat: _coord(first['latitude']),
      lng: _coord(first['longitude']),
      imageUrl: strOrNull(first['imageUrl']),
      rating: numOrNull(first['rating']),
      nights: nights,
      rooms: rooms,
      checkInDate: isIsoDate(info['checkInDate'])
          ? str(info['checkInDate'])
          : (isIsoDate(first['date']) ? str(first['date']) : startDate),
      checkOutDate: isIsoDate(info['checkOutDate'])
          ? str(info['checkOutDate'])
          : dateOfDay(startDate, spanDays),
      pricePerNight: infoPerNight > 0
          ? infoPerNight
          : (nights > 0 ? total ~/ (nights * rooms) : 0),
      total: total,
      costSource: CostSource.parse(first['costSource']),
      costNote: total > 0 ? null : 'Chưa có giá',
      isPartner: info['isPartner'] == true,
      canBook: info['canBook'] == true,
    );
  }

  final visibility = str(trip['visibility']);
  return ItineraryState(
    points: points,
    lodging: lodging,
    meta: TripMeta(
      title: strOrNull(trip['title']) ?? 'Lộ trình',
      destination: destination,
      startDate: startDate,
      dayCount: spanDays,
      travelers: math.max(1, intOrNull(trip['travelers']) ?? 1),
      budget: intOrNull(trip['budgetMinor']) ?? 0,
      published: visibility.isNotEmpty && visibility != 'PRIVATE',
      status: strOrNull(trip['status']),
      moderation: strOrNull(trip['moderation']),
      dayThemes: dayThemes,
      dayWhy: dayWhy,
    ),
  );
}

// ─── Editor state → API payload (POST /trips, PATCH /trips/:id/customize) ───

Map<String, dynamic> _clean(Map<String, dynamic> m) =>
    m..removeWhere((_, v) => v == null);

Map<String, dynamic> buildTripPayload(ItineraryState state) {
  final meta = state.meta;
  final lodging = state.lodging;
  Map<String, dynamic> itemFromPoint(RoutePoint p, int index) => _clean({
        'id': p.id.isNotEmpty ? p.id : 'point-$index',
        'kind': toKind(p.type),
        'title': p.name,
        'date': dateOfDay(meta.startDate, p.day),
        'startTime': p.time,
        'endTime': p.endTime,
        'durationMinutes': p.durationMinutes,
        'note': p.note ?? '',
        'source': 'USER_EDITED',
        'estimatedCostMinor': p.estimatedCost,
        'unitCostMinor': p.unitCost,
        'quantity': p.quantity,
        'costSource': p.costSource.api,
        'entityId': p.entityId,
        if (p.hasCoords) 'latitude': p.lat,
        if (p.hasCoords) 'longitude': p.lng,
        'address': p.address.isEmpty ? null : p.address,
        'city': p.city,
        'rating': p.rating,
        'imageUrl': p.imageUrl,
        'slug': p.slug,
        'hours': p.hours,
        'openStatus': p.openStatus,
        'provider': p.provider,
        'travelMinutesFromPrevious': p.travelMinutes,
        'distanceMetersFromPrevious': p.travelMeters,
      });

  final dayCount = state.dayCount;
  return _clean({
    'title': meta.title,
    'destination': meta.destination.isEmpty ? 'Việt Nam' : meta.destination,
    'startDate': meta.startDate,
    'endDate': dateOfDay(meta.startDate, dayCount),
    'travelers': meta.travelers,
    'budgetMinor': meta.budget > 0 ? meta.budget : null,
    'days': [
      for (var i = 1; i <= dayCount; i++)
        {
          'date': dateOfDay(meta.startDate, i),
          if (meta.dayThemes[i] != null) 'title': meta.dayThemes[i],
          if (meta.dayWhy[i] != null) 'note': meta.dayWhy[i],
        },
    ],
    'items': [
      if (lodging != null)
        _clean({
          'id': 'lodging-${lodging.entityId ?? 'stay'}',
          'kind': 'ACCOMMODATION',
          'title': lodging.name,
          'date': lodging.checkInDate,
          'startTime': '14:00',
          'endTime': '15:00',
          'note': '',
          'source': 'USER_EDITED',
          'estimatedCostMinor': lodging.total,
          'costSource': lodging.costSource.api,
          'entityId': lodging.entityId,
          if (lodging.hasCoords) 'latitude': lodging.lat,
          if (lodging.hasCoords) 'longitude': lodging.lng,
          'address': lodging.address.isEmpty ? null : lodging.address,
          'city': lodging.city,
          'rating': lodging.rating,
          'imageUrl': lodging.imageUrl,
          'slug': lodging.slug,
          'lodging': _clean({
            'nights': lodging.nights,
            'rooms': lodging.rooms,
            'checkInDate': lodging.checkInDate,
            'checkOutDate': lodging.checkOutDate,
            'pricePerNightMinor': lodging.pricePerNight,
            'isPartner': lodging.isPartner,
            'canBook': lodging.canBook,
            'slug': lodging.slug,
          }),
        }),
      for (var i = 0; i < state.points.length; i++)
        itemFromPoint(state.points[i], i),
    ],
  });
}

// ─── Distances ───

/// Straight-line distance in metres.
int? distanceMeters(double? aLat, double? aLng, double? bLat, double? bLng) {
  if (!hasRealCoords(aLat, aLng) || !hasRealCoords(bLat, bLng)) return null;
  double rad(double d) => d * math.pi / 180;
  final dLat = rad(bLat! - aLat!);
  final dLng = rad(bLng! - aLng!);
  final h = math.pow(math.sin(dLat / 2), 2) +
      math.cos(rad(aLat)) *
          math.cos(rad(bLat)) *
          math.pow(math.sin(dLng / 2), 2);
  return (2 * 6371000 * math.asin(math.sqrt(h))).round();
}

typedef Leg = ({int meters, int minutes});

/// Road estimate (same formula as the backend planner): 1.3x road factor, 25 km/h, +5 min.
Leg? estimateLeg(double? aLat, double? aLng, double? bLat, double? bLng) {
  final meters = distanceMeters(aLat, aLng, bLat, bLng);
  if (meters == null) return null;
  final roadKm = meters / 1000 * 1.3;
  return (
    meters: meters,
    minutes: math.max(5, math.min(120, (roadKm / 25 * 60).ceil() + 5))
  );
}

/// Leg between two consecutive stops: planner value first, else estimate.
Leg? legBetween(RoutePoint a, RoutePoint b) {
  if (b.travelMeters != null && b.travelMinutes != null) {
    return (meters: b.travelMeters!, minutes: b.travelMinutes!);
  }
  return estimateLeg(a.lat, a.lng, b.lat, b.lng);
}

// ─── Costs ───

int activityCost(Iterable<RoutePoint> points) =>
    points.fold(0, (sum, p) => sum + p.estimatedCost);

int dayActivityCost(List<RoutePoint> points, int day) =>
    activityCost(points.where((p) => p.day == day));

int totalTripCost(ItineraryState s) =>
    activityCost(s.points) + (s.lodging?.total ?? 0);

typedef CostBuckets = ({int lodging, int food, int activities});

CostBuckets costBuckets(ItineraryState s) {
  var food = 0;
  var activities = 0;
  for (final p in s.points) {
    if (p.type == StopType.restaurant) {
      food += p.estimatedCost;
    } else {
      activities += p.estimatedCost;
    }
  }
  return (lodging: s.lodging?.total ?? 0, food: food, activities: activities);
}

/// Items whose price is still unknown (stops + lodging).
int unknownPriceCount(ItineraryState s) =>
    s.points.where((p) => !p.priceKnown).length +
    (s.lodging != null && s.lodging!.total <= 0 ? 1 : 0);

// ─── Re-scheduling (client side, mirrors the backend scheduler) ───

int _durationOf(RoutePoint p, {int fallback = 90}) =>
    p.durationMinutes ??
    (p.endTime != null
        ? math.max(toMinutes(p.endTime!) - toMinutes(p.time), 15)
        : fallback);

/// Shift later stops forward when an edit makes them overlap; never reorders.
List<RoutePoint> resolveOverlaps(List<RoutePoint> points) {
  final days = points.map((p) => p.day).toSet().toList()..sort();
  final out = <RoutePoint>[];
  for (final day in days) {
    final sorted = points.where((p) => p.day == day).toList()
      ..sort((a, b) => a.time.compareTo(b.time));
    var lastEnd = -1;
    for (final p in sorted) {
      var start = toMinutes(p.time);
      final duration =
          _durationOf(p, fallback: p.type == StopType.restaurant ? 75 : 105);
      if (lastEnd != -1 && start < lastEnd) start = lastEnd + 10;
      final end = start + duration;
      out.add(p.copyWith(
          time: toClock(start),
          endTime: toClock(end),
          durationMinutes: duration));
      lastEnd = end;
    }
  }
  return out;
}

/// The new order of ONE day takes over that day's old time slots.
List<RoutePoint> reorderDay(
    List<RoutePoint> points, int day, int oldIndex, int newIndex) {
  final before = points.where((p) => p.day == day).toList();
  if (oldIndex < 0 || oldIndex >= before.length) return points;
  final after = [...before];
  final moved = after.removeAt(oldIndex);
  after.insert(newIndex.clamp(0, after.length), moved);
  final slots = before.map((p) => p.time).toList()..sort();
  final retimed = <String, RoutePoint>{};
  for (var i = 0; i < after.length; i++) {
    final p = after[i];
    final start = toMinutes(slots[i]);
    final duration = _durationOf(p);
    retimed[p.id] = p.copyWith(
        time: toClock(start),
        endTime: toClock(start + duration),
        durationMinutes: duration);
  }
  final others = points.where((p) => p.day != day);
  return resolveOverlaps([...others, ...after.map((p) => retimed[p.id]!)]);
}

/// Smart re-plan of ONE day: morning sights (nearest first from the lodging)
/// → lunch → afternoon sights → dinner, meals in meal windows.
List<RoutePoint> optimizeDay(
    List<RoutePoint> all, int day, LodgingStay? lodging,
    {required bool isFirstDay}) {
  final dayPoints = all.where((p) => p.day == day).toList();
  final others = all.where((p) => p.day != day).toList();
  if (dayPoints.length < 2) return all;

  final meals = dayPoints.where((p) => p.type == StopType.restaurant).toList()
    ..sort((a, b) => a.time.compareTo(b.time));
  final sights = dayPoints.where((p) => p.type != StopType.restaurant).toList();
  final lunch = meals.isNotEmpty ? meals.first : null;
  final dinner = meals.length > 1 ? meals.last : null;
  final extraMeals =
      meals.length > 2 ? meals.sublist(1, meals.length - 1) : <RoutePoint>[];

  List<RoutePoint> nearest(
      ({double? lat, double? lng})? from, List<RoutePoint> pool) {
    final remaining = [...pool];
    final ordered = <RoutePoint>[];
    var cursor = from;
    while (remaining.isNotEmpty) {
      var best = 0;
      var bestD = double.infinity;
      for (var i = 0; i < remaining.length; i++) {
        final c = remaining[i];
        final d =
            (distanceMeters(cursor?.lat, cursor?.lng, c.lat, c.lng) ?? 50000)
                .toDouble();
        if (d < bestD) {
          bestD = d;
          best = i;
        }
      }
      final next = remaining.removeAt(best);
      ordered.add(next);
      cursor = (lat: next.lat, lng: next.lng);
    }
    return ordered;
  }

  final origin = lodging != null && lodging.hasCoords
      ? (lat: lodging.lat, lng: lodging.lng)
      : null;
  final orderedSights = nearest(origin, sights);
  final half = (orderedSights.length / 2).ceil();
  final morning = orderedSights.sublist(0, half);
  final afternoon = nearest(
    morning.isNotEmpty
        ? (lat: morning.last.lat, lng: morning.last.lng)
        : origin,
    orderedSights.sublist(half),
  );
  final sequence = [
    ...morning,
    if (lunch != null) lunch,
    ...afternoon,
    ...extraMeals,
    if (dinner != null) dinner
  ];

  var clock = isFirstDay ? 10 * 60 : 8 * 60 + 30;
  ({double? lat, double? lng})? previous = origin;
  final result = sequence.map((p) {
    final leg = previous != null
        ? estimateLeg(previous!.lat, previous!.lng, p.lat, p.lng)
        : null;
    final travel = previous != null ? (leg?.minutes ?? 20) : 0;
    var start = clock + travel;
    if (p.type == StopType.restaurant) {
      start = math.max(start, identical(p, lunch) ? 11 * 60 + 30 : 18 * 60);
    }
    final duration = p.type == StopType.restaurant
        ? 75
        : (p.durationMinutes != null && p.durationMinutes! >= 30
            ? p.durationMinutes!
            : 105);
    clock = start + duration;
    previous = (lat: p.lat, lng: p.lng);
    return p.copyWith(
      time: toClock(start),
      endTime: toClock(start + duration),
      durationMinutes: duration,
      travelMinutes: leg?.minutes ?? p.travelMinutes,
      travelMeters: leg?.meters ?? p.travelMeters,
    );
  }).toList();
  return [...others, ...result];
}

/// Honest overlap: the stop ends after the next one starts.
bool overlapsNext(RoutePoint point, RoutePoint? next) {
  if (next == null || point.endTime == null) return false;
  return toMinutes(point.endTime!) > toMinutes(next.time);
}

// ─── Plan tools (POST /ai/tools/plan.*) ───

@immutable
class ReplacementCandidate {
  const ReplacementCandidate({
    required this.entityId,
    required this.title,
    required this.type,
    this.address = '',
    this.city = '',
    this.lat,
    this.lng,
    this.imageUrl,
    this.rating,
    this.reviewCount,
    this.estimatedCostMinor = 0,
    this.costSource = CostSource.unknown,
    this.costNote,
    this.slug,
    this.isPartner = false,
    this.canBook = false,
  });

  final String entityId;
  final String title;
  final String type;
  final String address;
  final String city;
  final double? lat;
  final double? lng;
  final String? imageUrl;
  final double? rating;
  final int? reviewCount;

  /// Catalog unit price (per person, or per night for stays). 0 = unknown.
  final int estimatedCostMinor;
  final CostSource costSource;
  final String? costNote;
  final String? slug;
  final bool isPartner;
  final bool canBook;

  static ReplacementCandidate? tryParse(Map<String, dynamic> j) {
    final id = str(j['entityId']);
    final title = str(j['title']);
    if (id.isEmpty || title.isEmpty) return null;
    return ReplacementCandidate(
      entityId: id,
      title: title,
      type: str(j['type']),
      address: str(j['address']),
      city: str(j['city']),
      lat: _coord(j['lat']),
      lng: _coord(j['lng']),
      imageUrl: strOrNull(j['imageUrl']),
      rating: numOrNull(j['rating']),
      reviewCount: intOrNull(j['reviewCount']),
      estimatedCostMinor: numOrNull(j['estimatedCostMinor'])?.truncate() ?? 0,
      costSource: CostSource.parse(j['costSource']),
      costNote: strOrNull(j['costNote']),
      slug: strOrNull(j['slug']),
      isPartner: j['isPartner'] == true,
      canBook: j['canBook'] == true,
    );
  }
}

@immutable
class PriceEstimate {
  const PriceEstimate(
      {required this.estimatedCostMinor,
      required this.costSource,
      this.costNote,
      this.referenceLabel});
  final int estimatedCostMinor;
  final CostSource costSource;
  final String? costNote;
  final String? referenceLabel;

  factory PriceEstimate.fromJson(Map<String, dynamic> j) => PriceEstimate(
        estimatedCostMinor: numOrNull(j['estimatedCostMinor'])?.truncate() ?? 0,
        costSource: CostSource.parse(j['costSource']),
        costNote: strOrNull(j['costNote']),
        referenceLabel: strOrNull(j['referenceLabel']),
      );
}

@immutable
class BudgetReview {
  const BudgetReview({
    required this.totalMinor,
    required this.contingencyPct,
    required this.contingencyMinor,
    required this.withBufferMinor,
    required this.budgetMinor,
    required this.overBudget,
    required this.accuracyPct,
    required this.knownCount,
    required this.unknownCount,
    required this.accommodationPct,
    required this.foodPct,
    required this.activitiesPct,
    this.advice = const [],
    this.aiAdvice = const [],
    this.computedLocally = false,
  });

  final int totalMinor;
  final int contingencyPct;
  final int contingencyMinor;
  final int withBufferMinor;
  final int budgetMinor;
  final bool overBudget;
  final int accuracyPct;
  final int knownCount;
  final int unknownCount;
  final int accommodationPct;
  final int foodPct;
  final int activitiesPct;
  final List<String> advice;
  final List<String> aiAdvice;
  final bool computedLocally;

  factory BudgetReview.fromJson(Map<String, dynamic> j) {
    final b = asMap(j['breakdown']);
    return BudgetReview(
      totalMinor: intOrNull(j['totalMinor']) ?? 0,
      contingencyPct: intOrNull(j['contingencyPct']) ?? 0,
      contingencyMinor: intOrNull(j['contingencyMinor']) ?? 0,
      withBufferMinor: intOrNull(j['withBufferMinor']) ?? 0,
      budgetMinor: intOrNull(j['budgetMinor']) ?? 0,
      overBudget: j['overBudget'] == true,
      accuracyPct: intOrNull(j['accuracyPct']) ?? 0,
      knownCount: intOrNull(j['knownCount']) ?? 0,
      unknownCount: intOrNull(j['unknownCount']) ?? 0,
      accommodationPct: intOrNull(b['accommodationPct']) ?? 0,
      foodPct: intOrNull(b['foodPct']) ?? 0,
      activitiesPct: intOrNull(b['activitiesPct']) ?? 0,
      advice: asStringList(j['advice']),
      aiAdvice: asStringList(j['aiAdvice']),
    );
  }
}

typedef BudgetItem = ({String type, int estimatedCostMinor, String costSource});

/// Budget items exactly like the web: the stay counts ONCE with its whole total.
List<BudgetItem> budgetItemsOf(ItineraryState s) => [
      if (s.lodging != null)
        (
          type: 'ACCOMMODATION',
          estimatedCostMinor: s.lodging!.total,
          costSource: s.lodging!.costSource.api
        ),
      for (final p in s.points)
        (
          type: p.type == StopType.restaurant ? 'RESTAURANT' : 'PLACE',
          estimatedCostMinor: p.estimatedCost,
          costSource: p.costSource.api,
        ),
    ];

/// Same deterministic arithmetic as the backend `plan.review_budget`, used
/// only when the server cannot be reached.
BudgetReview reviewBudgetLocally(int budgetMinor, List<BudgetItem> items) {
  int sumWhere(bool Function(String t) match) => items
      .where((i) => match(i.type.toUpperCase()))
      .fold(0, (s, i) => s + i.estimatedCostMinor);
  final acc = sumWhere((t) => t == 'ACCOMMODATION' || t == 'HOTEL');
  final food = sumWhere((t) => t == 'RESTAURANT');
  final act = sumWhere(
      (t) => !const ['ACCOMMODATION', 'HOTEL', 'RESTAURANT'].contains(t));
  final total = acc + food + act;
  final known = items
      .where((i) => i.costSource == 'VND_CATALOG' || i.costSource == 'MANUAL')
      .length;
  final unknown = items.length - known;
  final accuracy = items.isNotEmpty ? (known / items.length * 100).round() : 0;
  final contingencyPct = unknown > 0 ? 15 : 10;
  final contingency = (total * contingencyPct / 100).round();
  final withBuffer = total + contingency;
  final raw =
      [acc, food, act].map((v) => total > 0 ? v / total * 100 : 0.0).toList();
  final floored = raw.map((v) => v.floor()).toList();
  var remainder = total > 0 ? 100 - floored.reduce((a, b) => a + b) : 0;
  final order = [0, 1, 2]
    ..sort((a, b) => (raw[b] - floored[b]).compareTo(raw[a] - floored[a]));
  for (final i in order) {
    if (remainder > 0) {
      floored[i] += 1;
      remainder -= 1;
    }
  }
  final over = budgetMinor > 0 && withBuffer > budgetMinor;
  final advice = <String>[
    if (items.isEmpty) 'Chưa có địa điểm nào nên chưa thể đánh giá ngân sách.',
    if (unknown > 0)
      '$unknown mục chưa có giá — tổng trên chỉ là ước tính một phần, nên nhập giá tay.',
    if (over)
      'Tổng kèm dự phòng vượt ngân sách ${((withBuffer - budgetMinor) / budgetMinor * 100).round()}% — hãy đổi chỗ ở/món đắt bằng gợi ý thay thế hoặc giảm hoạt động.'
    else if (budgetMinor > 0)
      'Ngân sách hiện đủ cho tổng ước tính kèm dự phòng.',
  ];
  return BudgetReview(
    totalMinor: total,
    contingencyPct: contingencyPct,
    contingencyMinor: contingency,
    withBufferMinor: withBuffer,
    budgetMinor: budgetMinor,
    overBudget: over,
    accuracyPct: accuracy,
    knownCount: known,
    unknownCount: unknown,
    accommodationPct: floored[0],
    foodPct: floored[1],
    activitiesPct: floored[2],
    advice: advice,
    computedLocally: true,
  );
}

// ─── Bookings (GET /bookings) ───

const bookingStatusLabels = <String, String>{
  'PENDING_PAYMENT': 'Chờ thanh toán',
  'PAID': 'Đã thanh toán',
  'CONFIRMED': 'Đã xác nhận',
  'COMPLETED': 'Đã hoàn tất',
  'CANCEL_REQUESTED': 'Đang yêu cầu hủy',
};

@immutable
class MyBooking {
  const MyBooking({
    required this.id,
    required this.bookingCode,
    required this.status,
    required this.accommodationId,
    required this.checkInDate,
  });
  final String id;
  final String bookingCode;
  final String status;
  final String accommodationId;
  final String checkInDate;

  String get statusLabel => bookingStatusLabels[status] ?? status;

  static MyBooking fromJson(Map<String, dynamic> j) => MyBooking(
        id: str(j['id']),
        bookingCode: str(j['bookingCode']),
        status: str(j['status']),
        accommodationId: str(j['accommodationId']),
        checkInDate: str(j['checkInDate']),
      );
}

/// The live booking that covers this stay (same property, same check-in), if any.
MyBooking? bookingForLodging(List<MyBooking> bookings, LodgingStay? lodging) {
  if (lodging?.entityId == null) return null;
  for (final b in bookings) {
    if (bookingStatusLabels.containsKey(b.status) &&
        b.accommodationId == lodging!.entityId &&
        b.checkInDate == lodging.checkInDate) {
      return b;
    }
  }
  return null;
}

// ─── Dashboard (web pages/Dashboard/tripPlan.ts) ───

enum TripPhase {
  upcoming('Sắp tới'),
  ongoing('Đang đi'),
  completed('Đã xong');

  const TripPhase(this.label);
  final String label;
}

TripPhase phaseOf(String startDate, String endDate, [String? today]) {
  final t = today ?? todayIso();
  if (t.compareTo(startDate) < 0) return TripPhase.upcoming;
  if (t.compareTo(endDate) > 0) return TripPhase.completed;
  return TripPhase.ongoing;
}

@immutable
class ChecklistItem {
  const ChecklistItem(this.id, this.label, this.done);
  final String id;
  final String label;
  final bool done;
}

/// A saved trip as shown in the "Chuyến đi" tab.
@immutable
class TripSummary {
  const TripSummary({
    required this.id,
    required this.state,
    required this.phase,
    required this.checklist,
    required this.totalCost,
    this.booking,
  });

  final String id;
  final ItineraryState state;
  final TripPhase phase;

  /// Read-only readiness checks derived from the saved trip.
  final List<ChecklistItem> checklist;
  final int totalCost;
  final MyBooking? booking;

  TripMeta get meta => state.meta;
  String get title => meta.title;
  String get destination => meta.destination;
  String get startDate => meta.startDate;
  String get endDate => meta.endDate;
  int get days => meta.dayCount;
  int get people => meta.travelers;
  int get budget => meta.budget;
  String get dateRange => '${longDate(startDate)} – ${longDate(endDate)}';

  /// First real photo of the trip (stay, then stops) — never a stock image.
  String? get image {
    final l = state.lodging?.imageUrl;
    if (l != null && l.isNotEmpty) return l;
    for (final p in state.points) {
      if (p.imageUrl != null && p.imageUrl!.isNotEmpty) return p.imageUrl;
    }
    return null;
  }

  int get progressPct {
    if (checklist.isEmpty) return 100;
    return (checklist.where((c) => c.done).length / checklist.length * 100)
        .round();
  }

  static TripSummary fromSaved(Map<String, dynamic> trip,
      [List<MyBooking> bookings = const [], String? today]) {
    final state = tripToState(trip);
    final meta = state.meta;
    final lodging = state.lodging;
    final total = totalTripCost(state);
    final unknown = unknownPriceCount(state);
    final booking = bookingForLodging(bookings, lodging);
    final checklist = [
      if (meta.dayCount > 1)
        ChecklistItem('lodging', 'Đã chọn chỗ ở', lodging != null),
      if (lodging?.canBook ?? false)
        ChecklistItem(
            'booking',
            booking != null
                ? 'Đã đặt phòng · ${booking.bookingCode}'
                : 'Chưa đặt phòng',
            booking != null),
      ChecklistItem(
          'prices',
          unknown > 0 ? '$unknown mục chưa có giá' : 'Đủ giá mọi mục',
          unknown == 0),
      if (meta.budget > 0)
        ChecklistItem('budget', 'Trong ngân sách', total <= meta.budget),
    ];
    return TripSummary(
      id: str(trip['id']),
      state: state,
      phase: phaseOf(meta.startDate, meta.endDate, today),
      checklist: checklist,
      totalCost: total,
      booking: booking,
    );
  }
}

/// Trip happening now, else the soonest upcoming one, else the most recently finished.
TripSummary? nearestTrip(List<TripSummary> trips) {
  if (trips.isEmpty) return null;
  final ongoing = trips.where((t) => t.phase == TripPhase.ongoing).toList()
    ..sort((a, b) => a.endDate.compareTo(b.endDate));
  if (ongoing.isNotEmpty) return ongoing.first;
  final upcoming = trips.where((t) => t.phase == TripPhase.upcoming).toList()
    ..sort((a, b) => a.startDate.compareTo(b.startDate));
  if (upcoming.isNotEmpty) return upcoming.first;
  return ([...trips]..sort((a, b) => b.endDate.compareTo(a.endDate))).first;
}

/// Backend trip status labels and allowed transitions (`trip.service.ts`).
const tripStatusLabels = <String, String>{
  'DRAFT': 'Bản nháp',
  'PLANNED': 'Đã lên kế hoạch',
  'UPCOMING': 'Sắp khởi hành',
  'IN_PROGRESS': 'Đang diễn ra',
  'COMPLETED': 'Đã hoàn thành',
  'ARCHIVED': 'Đã lưu trữ',
};

const tripStatusTransitions = <String, List<String>>{
  'DRAFT': ['PLANNED', 'ARCHIVED'],
  'PLANNED': ['UPCOMING', 'DRAFT', 'ARCHIVED'],
  'UPCOMING': ['IN_PROGRESS', 'ARCHIVED'],
  'IN_PROGRESS': ['COMPLETED', 'ARCHIVED'],
  'COMPLETED': ['ARCHIVED'],
  'ARCHIVED': [],
};

const moderationLabels = <String, String>{
  'PENDING': 'Đang chờ duyệt',
  'APPROVED': 'Đã duyệt',
  'REJECTED': 'Bị từ chối',
  'HIDDEN': 'Đã ẩn',
};
