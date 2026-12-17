import 'dart:math';

import 'package:flutter/material.dart';

import '../../core/api/json.dart';
import '../../core/theme/tokens.dart';

/// Shapes below mirror `backend/src/booking/booking.types.ts`,
/// `backend/src/payments/payment.types.ts` and
/// `backend/src/restaurants/restaurant.service.ts` (toReservation).
/// VND has no minor unit: `*Minor` fields are already đồng.

@immutable
class RoomType {
  const RoomType({
    required this.id,
    required this.name,
    this.description = '',
    this.maxOccupancy = 2,
    this.maxAdults = 2,
    this.maxChildren = 0,
    this.bedConfig,
    this.basePrice,
    this.sizeSqm,
    this.amenities = const [],
    this.totalUnits = 1,
  });

  final String id;
  final String name;
  final String description;
  final int maxOccupancy;
  final int maxAdults;
  final int maxChildren;
  final String? bedConfig;
  final double? basePrice;
  final double? sizeSqm;
  final List<String> amenities;
  final int totalUnits;

  static RoomType? tryParse(Map<String, dynamic> json) {
    final id = str(json['id']);
    if (id.isEmpty) return null;
    return RoomType(
      id: id,
      name: strOrNull(json['name']) ?? 'Phòng',
      description: str(json['description']),
      maxOccupancy: intOrNull(json['maxOccupancy']) ?? 2,
      maxAdults:
          intOrNull(json['maxAdults']) ?? intOrNull(json['maxOccupancy']) ?? 2,
      maxChildren: intOrNull(json['maxChildren']) ?? 0,
      bedConfig: strOrNull(json['bedConfig']),
      basePrice: numOrNull(json['basePriceMinor']),
      sizeSqm: numOrNull(json['sizeSqm']),
      amenities: asStringList(json['amenities']),
      totalUnits: intOrNull(json['totalUnits']) ?? 1,
    );
  }
}

@immutable
class QuoteNight {
  const QuoteNight(
      {required this.date,
      required this.price,
      required this.availableUnits,
      required this.open});
  final DateTime date;
  final double? price;
  final int availableUnits;
  final bool open;
}

/// `GET /accommodations/:roomTypeId/availability` → AvailabilityResponse.
@immutable
class StayQuote {
  const StayQuote(
      {required this.available,
      required this.nights,
      required this.roomsRequested,
      required this.days,
      this.subtotal});
  final bool available;
  final int nights;
  final int roomsRequested;
  final List<QuoteNight> days;

  /// Sum for all nights × rooms, computed by the backend.
  final double? subtotal;

  factory StayQuote.fromJson(Map<String, dynamic> json) => StayQuote(
        available: boolOr(json['available']),
        nights: intOrNull(json['nights']) ?? 0,
        roomsRequested: intOrNull(json['roomsRequested']) ?? 1,
        subtotal: numOrNull(asMap(json['subtotal'])['amountMinor']),
        days: asMapList(json['days'])
            .map((d) => QuoteNight(
                  date: DateTime.tryParse(str(d['stayDate'])) ?? DateTime(1970),
                  price: numOrNull(asMap(d['price'])['amountMinor']),
                  availableUnits: intOrNull(d['availableUnits']) ?? 0,
                  open: d['status'] == null || d['status'] == 'OPEN',
                ))
            .toList(),
      );
}

enum BookingStatus {
  pendingPayment('PENDING_PAYMENT', 'Chờ thanh toán', VBrand.warning,
      Icons.schedule_rounded),
  paid('PAID', 'Đã thanh toán', VBrand.primaryDeep, Icons.payments_rounded),
  confirmed('CONFIRMED', 'Đã xác nhận', VBrand.success, Icons.verified_rounded),
  completed('COMPLETED', 'Đã hoàn tất', Color(0xFF6366F1), Icons.flag_rounded),
  expired('EXPIRED', 'Hết hạn giữ phòng', Color(0xFF94A3B8),
      Icons.timer_off_rounded),
  paymentFailed('PAYMENT_FAILED', 'Thanh toán lỗi', VBrand.danger,
      Icons.error_outline_rounded),
  cancelRequested('CANCEL_REQUESTED', 'Đang yêu cầu huỷ', VBrand.accent,
      Icons.hourglass_top_rounded),
  cancelled('CANCELLED', 'Đã huỷ', VBrand.danger, Icons.cancel_outlined),
  unknown('UNKNOWN', 'Không rõ', Color(0xFF94A3B8), Icons.help_outline_rounded);

  const BookingStatus(this.api, this.label, this.color, this.icon);
  final String api;
  final String label;
  final Color color;
  final IconData icon;

  static BookingStatus fromApi(Object? value) => values
      .firstWhere((s) => s.api == value, orElse: () => BookingStatus.unknown);

  /// Statuses the backend accepts for `POST /bookings/:id/cancel`.
  bool get cancellable =>
      this == pendingPayment || this == paid || this == confirmed;
  bool get isUpcomingish =>
      this == pendingPayment ||
      this == paid ||
      this == confirmed ||
      this == cancelRequested;
}

@immutable
class Booking {
  const Booking({
    required this.id,
    required this.code,
    required this.status,
    required this.accommodationId,
    required this.roomTypeId,
    this.checkIn,
    this.checkOut,
    this.nights = 0,
    this.adults = 0,
    this.children = 0,
    this.rooms = 1,
    this.subtotal,
    this.tax,
    this.fee,
    this.discount,
    this.total,
    this.guestName = '',
    this.guestEmail = '',
    this.specialRequest,
    this.expiresAt,
    this.createdAt,
    this.cancelReason,
    this.nightPrices = const [],
    this.demoPayment = false,
  });

  final String id;
  final String code;
  final BookingStatus status;
  final String accommodationId;
  final String roomTypeId;
  final DateTime? checkIn;
  final DateTime? checkOut;
  final int nights;
  final int adults;
  final int children;
  final int rooms;
  final double? subtotal;
  final double? tax;
  final double? fee;
  final double? discount;
  final double? total;
  final String guestName;
  final String guestEmail;
  final String? specialRequest;
  final DateTime? expiresAt;
  final DateTime? createdAt;
  final String? cancelReason;
  final List<QuoteNight> nightPrices;

  /// Settled on the demo checkout: no money moved.
  final bool demoPayment;

  /// PENDING_PAYMENT whose hold time has passed (the backend sweeps it to EXPIRED later).
  bool get holdExpired =>
      status == BookingStatus.pendingPayment &&
      expiresAt != null &&
      !expiresAt!.isAfter(DateTime.now());

  /// The room is no longer held: payment must not be offered.
  bool get holdLapsed => status == BookingStatus.expired || holdExpired;

  /// Status to show: an unpaid booking past its hold reads as expired.
  BookingStatus get displayStatus =>
      holdExpired ? BookingStatus.expired : status;

  static Booking? tryParse(Map<String, dynamic> json) {
    final id = str(json['id']);
    if (id.isEmpty) return null;
    final snapshot = asMap(json['pricingSnapshot']);
    return Booking(
      id: id,
      code: strOrNull(json['bookingCode']) ??
          id.substring(0, min(8, id.length)).toUpperCase(),
      status: BookingStatus.fromApi(json['status']),
      accommodationId: str(json['accommodationId']),
      roomTypeId: str(json['roomTypeId']),
      checkIn: DateTime.tryParse(str(json['checkInDate'])),
      checkOut: DateTime.tryParse(str(json['checkOutDate'])),
      nights: intOrNull(json['nights']) ?? 0,
      adults: intOrNull(json['adults']) ?? 0,
      children: intOrNull(json['children']) ?? 0,
      rooms: intOrNull(json['roomsCount']) ?? 1,
      subtotal: numOrNull(json['subtotalMinor']),
      tax: numOrNull(json['taxMinor']),
      fee: numOrNull(json['feeMinor']),
      discount: numOrNull(json['discountMinor']),
      total: numOrNull(json['totalMinor']),
      guestName: str(json['guestName']),
      guestEmail: str(json['guestEmail']),
      specialRequest: strOrNull(json['specialRequest']),
      expiresAt: dateOrNull(json['expiresAt']),
      createdAt: dateOrNull(json['createdAt']),
      cancelReason: strOrNull(json['cancelReason']),
      demoPayment: json['demoPayment'] == true,
      nightPrices:
          snapshot.isEmpty ? const [] : StayQuote.fromJson(snapshot).days,
    );
  }
}

@immutable
class BookingEvent {
  const BookingEvent(
      {required this.to, this.from, this.actor = '', this.reason, this.at});
  final BookingStatus to;
  final BookingStatus? from;
  final String actor;
  final String? reason;
  final DateTime? at;

  factory BookingEvent.fromJson(Map<String, dynamic> json) => BookingEvent(
        to: BookingStatus.fromApi(json['toStatus']),
        from: json['fromStatus'] == null
            ? null
            : BookingStatus.fromApi(json['fromStatus']),
        actor: str(json['actorType']),
        reason: strOrNull(json['reason']),
        at: dateOrNull(json['occurredAt']),
      );

  String get actorLabel => switch (actor) {
        'USER' => 'Bạn',
        'PARTNER' => 'Chỗ ở',
        'ADMIN' => 'VivuGo',
        'WEBHOOK' => 'Cổng thanh toán',
        _ => 'Hệ thống',
      };
}

/// `POST /payments` → Payment. `MOCK` is the demo checkout: no money moves.
@immutable
class Payment {
  const Payment(
      {required this.id,
      required this.provider,
      required this.status,
      this.amount,
      this.checkoutUrl,
      this.orderCode = ''});
  final String id;
  final String provider;
  final String status;
  final double? amount;
  final String? checkoutUrl;
  final String orderCode;

  bool get isMock => provider == 'MOCK';

  /// The page to open in the browser; the demo page is told it came from the app.
  Uri? get checkoutUri {
    final raw = checkoutUrl;
    if (raw == null) return null;
    final uri = Uri.tryParse(raw);
    if (uri == null || !isMock) return uri;
    return uri.replace(queryParameters: {...uri.queryParameters, 'app': '1'});
  }
  bool get succeeded => status == 'SUCCESS';

  factory Payment.fromJson(Map<String, dynamic> json) => Payment(
        id: str(json['id']),
        provider: str(json['provider']),
        status: str(json['status']),
        amount: numOrNull(json['amountMinor']),
        checkoutUrl: strOrNull(json['checkoutUrl']),
        orderCode: str(json['providerOrderCode']),
      );
}

// ─── Restaurant table reservations ───

@immutable
class TableSlot {
  const TableSlot(
      {required this.time, required this.remaining, required this.available});
  final String time;
  final int remaining;
  final bool available;
}

@immutable
class RestaurantAvailability {
  const RestaurantAvailability(
      {required this.slots, this.maxPartySize = 10, this.daysAhead = 30});
  final List<TableSlot> slots;
  final int maxPartySize;
  final int daysAhead;

  factory RestaurantAvailability.fromJson(Map<String, dynamic> json) =>
      RestaurantAvailability(
        maxPartySize: intOrNull(json['maxPartySize']) ?? 10,
        daysAhead: intOrNull(json['daysAhead']) ?? 30,
        slots: asMapList(json['slots'])
            .where((s) => str(s['time']).isNotEmpty)
            .map((s) => TableSlot(
                time: str(s['time']),
                remaining: intOrNull(s['remaining']) ?? 0,
                available: boolOr(s['available'])))
            .toList(),
      );
}

enum ReservationStatus {
  pending('PENDING', 'Chờ xác nhận', VBrand.warning),
  confirmed('CONFIRMED', 'Đã xác nhận', VBrand.success),
  declined('DECLINED', 'Nhà hàng từ chối', VBrand.danger),
  cancelled('CANCELLED', 'Đã huỷ', Color(0xFF94A3B8)),
  completed('COMPLETED', 'Đã dùng bữa', Color(0xFF6366F1)),
  noShow('NO_SHOW', 'Không đến', VBrand.accent),
  unknown('UNKNOWN', 'Không rõ', Color(0xFF94A3B8));

  const ReservationStatus(this.api, this.label, this.color);
  final String api;
  final String label;
  final Color color;

  static ReservationStatus fromApi(Object? value) =>
      values.firstWhere((s) => s.api == value,
          orElse: () => ReservationStatus.unknown);

  bool get holding => this == pending || this == confirmed;
}

@immutable
class TableReservation {
  const TableReservation({
    required this.id,
    required this.code,
    required this.restaurantName,
    required this.date,
    required this.time,
    required this.partySize,
    required this.status,
    this.restaurantSlug,
    this.restaurantAddress,
    this.restaurantPhone,
    this.note,
    this.partnerNote,
    this.guestName = '',
    this.guestPhone = '',
  });

  final String id;
  final String code;
  final String restaurantName;
  final DateTime? date;
  final String time;
  final int partySize;
  final ReservationStatus status;
  final String? restaurantSlug;
  final String? restaurantAddress;
  final String? restaurantPhone;
  final String? note;
  final String? partnerNote;
  final String guestName;
  final String guestPhone;

  /// Instant of the reservation in local time (null if unparsable).
  DateTime? get startsAt {
    final d = date;
    final parts = time.split(':');
    if (d == null || parts.length != 2) return null;
    return DateTime(d.year, d.month, d.day, int.tryParse(parts[0]) ?? 0,
        int.tryParse(parts[1]) ?? 0);
  }

  bool get canCancel =>
      status.holding && (startsAt?.isAfter(DateTime.now()) ?? false);

  static TableReservation? tryParse(Map<String, dynamic> json) {
    final id = str(json['id']);
    if (id.isEmpty) return null;
    return TableReservation(
      id: id,
      code: str(json['code']),
      restaurantName: strOrNull(json['restaurantName']) ?? 'Nhà hàng',
      date: DateTime.tryParse(str(json['date'])),
      time: str(json['time']),
      partySize: intOrNull(json['partySize']) ?? 1,
      status: ReservationStatus.fromApi(json['status']),
      restaurantSlug: strOrNull(json['restaurantSlug']),
      restaurantAddress: strOrNull(json['restaurantAddress']),
      restaurantPhone: strOrNull(json['restaurantPhone']),
      note: strOrNull(json['note']),
      partnerNote: strOrNull(json['partnerNote']),
      guestName: str(json['guestName']),
      guestPhone: str(json['guestPhone']),
    );
  }
}

/// RFC 4122 v4 id for `Idempotency-Key` headers (no extra dependency).
String newIdempotencyKey() {
  final r = Random.secure();
  final b = List<int>.generate(16, (_) => r.nextInt(256));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  final h = b.map((x) => x.toRadixString(16).padLeft(2, '0')).join();
  return '${h.substring(0, 8)}-${h.substring(8, 12)}-${h.substring(12, 16)}-${h.substring(16, 20)}-${h.substring(20)}';
}
