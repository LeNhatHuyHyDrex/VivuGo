import 'dart:convert';

import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:vivugo/core/api/api_client.dart';
import 'package:vivugo/data/catalog.dart';

Map<String, dynamic> _item(String id, String city,
        {double lat = 16.05, double lng = 108.2}) =>
    {
      'id': id,
      'slug': 'item-$id',
      'name': 'Item $id',
      'type': 'PLACE',
      'location': {'city': city, 'addressLine': 'x', 'lat': lat, 'lng': lng},
    };

void main() {
  test(
      'serves the last good browse list when offline and drops places outside the service area',
      () async {
    SharedPreferences.setMockInitialValues({});
    final prefs = await SharedPreferences.getInstance();
    var offline = false;
    final api = ApiClient(
      baseUrl: 'http://localhost:3000',
      httpClient: MockClient((req) async {
        if (offline) throw http.ClientException('offline');
        return http.Response(
            jsonEncode({
              'data': [
                _item('1', 'Da Nang'),
                _item('2', 'Tulsa', lat: 36.15, lng: -95.99)
              ]
            }),
            200,
            headers: {'content-type': 'application/json'});
      }),
    );
    final repo = CatalogRepository(api, prefs);

    final online = await repo.list(const CatalogQuery());
    expect(online.map((i) => i.id), ['1']); // Tulsa is filtered out
    await Future<void>.delayed(Duration.zero);

    offline = true;
    final cached = await repo.list(const CatalogQuery());
    expect(cached.map((i) => i.id), ['1']);

    // Searches are never cached, so offline search surfaces the error.
    expect(() => repo.list(const CatalogQuery(q: 'bun')),
        throwsA(isA<ApiException>()));
  });
}
