// Shared JSON fixtures for detail/booking tests, shaped like the real
// backend payloads (`GET /v1/catalog/items/:slug`, booking module).
// No media/coords so tests don't hit image caches or map tiles.

const stayId = '385bca49-ea9b-4bb3-863f-80a2393ff26e';
const roomId = '2c8d2eb5-3794-4071-901c-33bb3d13a7bd';

Map<String, dynamic> stayJson({bool canBook = true}) => {
      'id': stayId,
      'slug': 'monarque-hotel-danang',
      'name': 'Monarque Hotel Danang',
      'type': 'ACCOMMODATION',
      'accommodationType': 'HOTEL',
      'description': 'Khách sạn đối diện biển Mỹ Khê.',
      'location': {
        'lat': null,
        'lng': null,
        'addressLine': '238 Võ Nguyên Giáp',
        'city': 'Da Nang'
      },
      'media': [],
      'rating': {'avg': null, 'count': 0, 'provenance': 'VIVUGO_REVIEWS'},
      'amenities': ['Hồ bơi', 'Wifi'],
      'provenance': {
        'source': {
          'kind': 'VIVUGO',
          'fetchedAt': '2026-10-11T10:23:27.437Z',
          'freshness': 'FRESH'
        },
        'ownership': 'VIVUGO_OWNED',
        'attributionRequired': false,
      },
      'trust': {
        'verificationStatus': 'VERIFIED',
        'isPartner': true,
        'discoveryScore': 60
      },
      'bookability': canBook ? 'VIVUGO_BOOKABLE' : 'DISCOVERY_ONLY',
      'cta': {
        'canViewDetails': true,
        'canBook': canBook,
        'primaryAction': canBook ? 'BOOK' : 'VIEW_DETAILS'
      },
      'pricing': {'currency': 'VND', 'priceFrom': 1250000},
      'policies': [
        {'key': 'checkin', 'label': 'Nhận phòng', 'value': 'Từ 14:00'},
      ],
    };

Map<String, dynamic> placeJson() => {
      'id': '08450ec9-5feb-434a-a274-7911009eaee5',
      'slug': 'cau-rong',
      'name': 'Cầu Rồng',
      'type': 'PLACE',
      'description': 'Cây cầu biểu tượng phun lửa cuối tuần.',
      'location': {
        'lat': null,
        'lng': null,
        'addressLine': 'Nguyễn Văn Linh',
        'city': 'Da Nang'
      },
      'media': [],
      'rating': {'avg': 4.7, 'count': 1200, 'provenance': 'GOOGLE_PLACES'},
      'amenities': [],
      'openingHours': {'summary': 'Mở cả ngày'},
      'provenance': {
        'source': {
          'kind': 'GOOGLE_PLACES',
          'provider': 'GOOGLE_PLACES',
          'fetchedAt': '2026-10-09T07:12:42.085Z',
          'freshness': 'FRESH'
        },
        'ownership': 'EXTERNAL_DISCOVERY',
        'attributionRequired': true,
      },
      'trust': {
        'verificationStatus': 'UNVERIFIED',
        'isPartner': false,
        'discoveryScore': 0
      },
      'bookability': 'DISCOVERY_ONLY',
      'cta': {
        'canViewDetails': true,
        'canBook': false,
        'primaryAction': 'VIEW_DETAILS',
        'reason': 'DISCOVERY_ONLY'
      },
      'policies': [],
    };

const roomTypesJson = {
  'data': [
    {
      'id': roomId,
      'name': 'Phòng tiêu chuẩn',
      'description': '',
      'maxOccupancy': 2,
      'maxAdults': 2,
      'maxChildren': 1,
      'bedConfig': null,
      'basePriceMinor': 1250000,
      'currency': 'VND',
      'sizeSqm': null,
      'amenities': [],
      'totalUnits': 5,
    },
  ],
};

Map<String, dynamic> quoteJson({bool available = true}) => {
      'data': {
        'roomTypeId': roomId,
        'checkIn': '2026-10-20',
        'checkOut': '2026-10-22',
        'nights': 2,
        'roomsRequested': 1,
        'available': available,
        'days': [
          for (final d in ['2026-10-20', '2026-10-21'])
            {
              'stayDate': d,
              'roomTypeId': roomId,
              'totalUnits': 5,
              'bookedUnits': 0,
              'heldUnits': 0,
              'availableUnits': available ? 5 : 0,
              'price': {
                'amountMinor': 1250000,
                'currency': 'VND',
                'formatted': '1.250.000 ₫'
              },
              'status': 'OPEN',
            },
        ],
        'subtotal': {
          'amountMinor': 2500000,
          'currency': 'VND',
          'formatted': '2.500.000 ₫'
        },
      },
    };

Map<String, dynamic> bookingJson(
        {String status = 'PENDING_PAYMENT',
        String expiresAt = '2099-10-12T06:00:00.000Z'}) =>
    {
      'id': 'b-1',
      'bookingCode': 'VVG-2026-ABC123',
      'userId': 'u-1',
      'accommodationId': stayId,
      'roomTypeId': roomId,
      'status': status,
      'checkInDate': '2026-10-20',
      'checkOutDate': '2026-10-22',
      'nights': 2,
      'adults': 2,
      'children': 0,
      'roomsCount': 1,
      'currency': 'VND',
      'subtotalMinor': 2500000,
      'taxMinor': 0,
      'feeMinor': 0,
      'discountMinor': 0,
      'totalMinor': 2500000,
      'guestName': 'Nguyễn Văn A',
      'guestEmail': 'a@vivugo.test',
      'expiresAt': expiresAt,
      'createdAt': '2026-10-12T05:45:00.000Z',
      'updatedAt': '2026-10-12T05:45:00.000Z',
    };
