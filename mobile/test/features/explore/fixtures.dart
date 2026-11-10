import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';

Map<String, Object?> catalogJson(String slug, String name, String type,
        {bool bookable = false,
        double? price,
        double? lat,
        double? lng,
        String city = 'Da Nang',
        String? accType,
        double rating = 4.5}) =>
    {
      'id': 'id-$slug',
      'slug': slug,
      'name': name,
      'type': type,
      'description': 'Mô tả $name',
      'location': {'lat': lat, 'lng': lng, 'addressLine': 'Số 1', 'city': city},
      'media': <Object>[],
      'rating': {'avg': rating, 'count': 10},
      if (price != null) 'pricing': {'currency': 'VND', 'priceFrom': price},
      if (accType != null) 'accommodationType': accType,
      'bookability': bookable ? 'VIVUGO_BOOKABLE' : 'DISCOVERY_ONLY',
      'cta': {'canBook': bookable},
      'provenance': {
        'source': {
          'kind': bookable ? 'VIVUGO' : 'GOOGLE_PLACES',
          'freshness': 'FRESH'
        }
      },
    };

/// Lets the 3-minute keep-alive timer in `catalogListProvider` fire so the
/// test does not end with a pending timer.
Future<void> drain(WidgetTester tester) async {
  await tester.pumpWidget(const SizedBox.shrink());
  await tester.pump(const Duration(minutes: 4));
}

/// Like pumpAndSettle, but tolerates endless shimmer animations.
Future<void> settle(WidgetTester tester, [int frames = 15]) async {
  for (var i = 0; i < frames; i++) {
    await tester.pump(const Duration(milliseconds: 100));
  }
}
