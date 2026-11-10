import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:vivugo/location.dart';
import 'package:vivugo/map_panel.dart';

const _markers = <MapMarker>[
  MapMarker(
    id: 'place-son-tra-001',
    slug: 'ban-dao-son-tra',
    type: 'PLACE',
    title: 'Bán đảo Sơn Trà',
    lat: 16.1216,
    lng: 108.2822,
    bookable: false,
    sourceFreshness: 'FRESH',
  ),
  MapMarker(
    id: 'accommodation-demo-001',
    slug: 'son-tra-retreat',
    type: 'ACCOMMODATION',
    title: 'Son Tra Retreat',
    lat: 16.1102,
    lng: 108.2631,
    bookable: true,
    sourceFreshness: 'FRESH',
  ),
];

const _bounds = MapBounds(minLat: 16.10, minLng: 108.25, maxLat: 16.13, maxLng: 108.29);

Widget _host(ExploreMapPanel panel) =>
    MaterialApp(home: Scaffold(body: SizedBox(height: 400, child: panel)));

void main() {
  testWidgets('states the limitation explicitly when no provider is configured',
      (tester) async {
    await tester.pumpWidget(_host(ExploreMapPanel(
      result: const MapMarkersResult(
        provider: 'NONE',
        providerConfigured: false,
        bounds: _bounds,
        markers: _markers,
      ),
      onSelect: (_) {},
    )));
    await tester.pumpAndSettle();

    expect(find.byKey(const Key('map-limitation')), findsOneWidget);
    expect(find.textContaining('MAP_PROVIDER=NONE'), findsOneWidget);
    // Real marker coordinates are still rendered.
    expect(find.byKey(const Key('map-marker-place-son-tra-001')), findsOneWidget);
    expect(find.byKey(const Key('map-marker-accommodation-demo-001')), findsOneWidget);
  });

  testWidgets('explains the missing client key when the backend has a provider',
      (tester) async {
    await tester.pumpWidget(_host(ExploreMapPanel(
      result: const MapMarkersResult(
        provider: 'GOOGLE_MAPS',
        providerConfigured: true,
        bounds: _bounds,
        markers: _markers,
      ),
      onSelect: (_) {},
    )));
    await tester.pumpAndSettle();

    expect(find.byKey(const Key('map-limitation')), findsOneWidget);
    expect(find.textContaining('GOOGLE_MAPS_API_KEY'), findsOneWidget);
  });

  testWidgets('reports the tapped marker to the caller', (tester) async {
    MapMarker? selected;
    await tester.pumpWidget(_host(ExploreMapPanel(
      result: const MapMarkersResult(
        provider: 'NONE',
        providerConfigured: false,
        bounds: _bounds,
        markers: _markers,
      ),
      onSelect: (marker) => selected = marker,
    )));
    await tester.pumpAndSettle();

    await tester.tap(find.byKey(const Key('map-marker-accommodation-demo-001')));
    await tester.pump();

    expect(selected?.slug, 'son-tra-retreat');
    expect(selected?.bookable, isTrue);
  });
}
