import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/api/api_client.dart';
import '../../core/api/json.dart';
import '../../core/providers.dart';
import '../../core/utils/format.dart';
import '../../data/catalog.dart';
import 'booking_models.dart';

/// Stay bookings, payments and restaurant table reservations.
///
/// Routes come from the NestJS controllers (not the legacy web service):
/// `booking/booking.controller.ts`, `payments/payment.controller.ts`,
/// `restaurants/restaurants.controller.ts` (RestaurantReservationController).
class BookingRepository {
  BookingRepository(this._api);
  final ApiClient _api;

  Future<List<RoomType>> roomTypes(String accommodationId) async {
    final payload =
        await _api.get('/accommodations/$accommodationId/room-types');
    return dataList(payload)
        .map(RoomType.tryParse)
        .whereType<RoomType>()
        .toList();
  }

  Future<StayQuote> quote(QuoteArgs args) async {
    final payload = await _api
        .get('/accommodations/${args.roomTypeId}/availability', query: {
      'check_in': isoDate(args.checkIn),
      'check_out': isoDate(args.checkOut),
      'rooms': '${args.rooms}',
    });
    return StayQuote.fromJson(dataMap(payload));
  }

  /// The controller reads snake_case fields; the key makes retries safe.
  Future<Booking> create({
    required String idempotencyKey,
    required String accommodationId,
    required String roomTypeId,
    required DateTime checkIn,
    required DateTime checkOut,
    required int adults,
    required int rooms,
    required String guestName,
    required String guestEmail,
    String? specialRequest,
  }) async {
    final payload = await _api.post('/bookings', {
      'accommodation_id': accommodationId,
      'room_type_id': roomTypeId,
      'check_in': isoDate(checkIn),
      'check_out': isoDate(checkOut),
      'adults': adults,
      'children': 0,
      'rooms_count': rooms,
      'guest_name': guestName,
      'guest_email': guestEmail,
      if (specialRequest != null && specialRequest.isNotEmpty)
        'special_request': specialRequest,
    }, {
      'idempotency-key': idempotencyKey,
    });
    return _booking(payload);
  }

  Future<List<Booking>> myBookings() async {
    final payload = await _api.get('/bookings');
    return dataList(payload)
        .map(Booking.tryParse)
        .whereType<Booking>()
        .toList();
  }

  Future<Booking> booking(String id) async =>
      _booking(await _api.get('/bookings/$id'));

  Future<List<BookingEvent>> timeline(String id) async {
    final payload = await _api.get('/bookings/$id/timeline');
    return dataList(payload).map(BookingEvent.fromJson).toList();
  }

  Future<Booking> cancel(String id, String reason) async =>
      _booking(await _api.post('/bookings/$id/cancel', {'reason': reason}));

  /// Opens (or reuses) the pending payment for a booking.
  Future<Payment> startPayment(String bookingId, String idempotencyKey) async {
    final payload = await _api.post('/payments', {'booking_id': bookingId},
        {'idempotency-key': idempotencyKey});
    return Payment.fromJson(dataMap(payload));
  }

  /// Asks the backend to read the order's real status from PayOS. Best effort: the
  /// backend also polls on its own, so a failure here only delays the screen.
  Future<void> syncPayment(String bookingId) async {
    try {
      await _api.post('/payments/sync', {'booking_id': bookingId});
    } catch (_) {}
  }

  /// `DEMO` (no money moves) or `REAL` (PayOS charges the customer).
  Future<String> paymentMode() async =>
      str(dataMap(await _api.get('/payments/mode'))['mode']);

  /// Dev/mock only (`PAYMENT_ENVIRONMENT=mock`); the backend refuses it otherwise.
  Future<Payment> simulatePayment(String paymentId) async => Payment.fromJson(
      dataMap(await _api.post('/payments/$paymentId/simulate-success')));

  // ─── Restaurants ───

  Future<RestaurantAvailability> tableAvailability(
      String restaurant, DateTime date) async {
    final payload = await _api.get(
        '/restaurants/${Uri.encodeComponent(restaurant)}/availability',
        query: {'date': isoDate(date)});
    return RestaurantAvailability.fromJson(dataMap(payload));
  }

  Future<TableReservation> reserveTable(
    String restaurant, {
    required DateTime date,
    required String time,
    required int partySize,
    required String guestName,
    required String guestPhone,
    String? note,
  }) async {
    final payload = await _api
        .post('/restaurants/${Uri.encodeComponent(restaurant)}/reservations', {
      'date': isoDate(date),
      'time': time,
      'partySize': partySize,
      'guestName': guestName,
      'guestPhone': guestPhone,
      if (note != null && note.isNotEmpty) 'note': note,
    });
    final r = TableReservation.tryParse(dataMap(payload));
    if (r == null) {
      throw ApiException(500, message: 'Phản hồi đặt bàn không hợp lệ.');
    }
    return r;
  }

  Future<List<TableReservation>> myReservations() async {
    final payload = await _api.get('/me/reservations');
    return dataList(payload)
        .map(TableReservation.tryParse)
        .whereType<TableReservation>()
        .toList();
  }

  Future<void> cancelReservation(String id) =>
      _api.post('/me/reservations/$id/cancel');

  Booking _booking(Map<String, dynamic> payload) {
    final b = Booking.tryParse(dataMap(payload));
    if (b == null) {
      throw ApiException(404,
          code: 'NOT_FOUND', message: 'Không tìm thấy đơn đặt phòng.');
    }
    return b;
  }
}

@immutable
class QuoteArgs {
  const QuoteArgs(
      {required this.roomTypeId,
      required this.checkIn,
      required this.checkOut,
      required this.rooms});
  final String roomTypeId;
  final DateTime checkIn;
  final DateTime checkOut;
  final int rooms;

  @override
  bool operator ==(Object other) =>
      other is QuoteArgs &&
      other.roomTypeId == roomTypeId &&
      isoDate(other.checkIn) == isoDate(checkIn) &&
      isoDate(other.checkOut) == isoDate(checkOut) &&
      other.rooms == rooms;

  @override
  int get hashCode =>
      Object.hash(roomTypeId, isoDate(checkIn), isoDate(checkOut), rooms);
}

final bookingRepositoryProvider =
    Provider((ref) => BookingRepository(ref.watch(apiClientProvider)));

final paymentModeProvider = FutureProvider.autoDispose<String>(
  (ref) => ref.watch(bookingRepositoryProvider).paymentMode(),
);

final roomTypesProvider =
    FutureProvider.autoDispose.family<List<RoomType>, String>(
  (ref, accommodationId) =>
      ref.watch(bookingRepositoryProvider).roomTypes(accommodationId),
);

final stayQuoteProvider =
    FutureProvider.autoDispose.family<StayQuote, QuoteArgs>(
  (ref, args) => ref.watch(bookingRepositoryProvider).quote(args),
);

final myBookingsProvider = FutureProvider.autoDispose<List<Booking>>((ref) {
  if (!ref.watch(sessionProvider.select((s) => s.isAuthenticated))) {
    return const [];
  }
  return ref.watch(bookingRepositoryProvider).myBookings();
});

final bookingProvider = FutureProvider.autoDispose.family<Booking, String>(
  (ref, id) => ref.watch(bookingRepositoryProvider).booking(id),
);

final bookingTimelineProvider =
    FutureProvider.autoDispose.family<List<BookingEvent>, String>(
  (ref, id) => ref.watch(bookingRepositoryProvider).timeline(id),
);

final myReservationsProvider =
    FutureProvider.autoDispose<List<TableReservation>>((ref) {
  if (!ref.watch(sessionProvider.select((s) => s.isAuthenticated))) {
    return const [];
  }
  return ref.watch(bookingRepositoryProvider).myReservations();
});

/// Bookings only carry `accommodationId`; the catalog has no lookup by id, so
/// resolve names/photos from the accommodation list (best effort, may miss).
final stayIndexProvider =
    FutureProvider.autoDispose<Map<String, CatalogItem>>((ref) async {
  try {
    final items = await ref.watch(catalogListProvider(
            const CatalogQuery(type: CatalogType.accommodation, limit: 100))
        .future);
    return {for (final i in items) i.id: i};
  } catch (_) {
    return const {};
  }
});
