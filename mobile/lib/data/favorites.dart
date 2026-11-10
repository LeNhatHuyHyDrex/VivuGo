import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../core/api/json.dart';
import '../core/providers.dart';
import 'catalog.dart';

/// Favourite key: `"<ENTITY_TYPE>:<entityId>"`, e.g. `PLACE:uuid`.
String favoriteKey(String entityType, String entityId) =>
    '${entityType.toUpperCase()}:$entityId';

String favoriteKeyFor(CatalogItem item) => favoriteKey(item.type.api, item.id);

/// Set of favourite keys for the signed-in user (`GET /v1/me/favorites`).
/// Empty when signed out. Toggle with [FavoritesController.toggle].
class FavoritesController extends AsyncNotifier<Set<String>> {
  @override
  Future<Set<String>> build() async {
    final session = ref.watch(sessionProvider);
    if (!session.isAuthenticated) return <String>{};
    final payload = await ref.read(apiClientProvider).get('/me/favorites');
    return dataList(payload)
        .map((row) => favoriteKey(str(row['entityType']), str(row['entityId'])))
        .toSet();
  }

  bool contains(String key) => state.valueOrNull?.contains(key) ?? false;

  /// Optimistic toggle; reverts and rethrows on failure.
  Future<void> toggle(String entityType, String entityId) async {
    final key = favoriteKey(entityType, entityId);
    final before = state.valueOrNull ?? <String>{};
    final adding = !before.contains(key);
    state = AsyncData(adding ? {...before, key} : ({...before}..remove(key)));
    final api = ref.read(apiClientProvider);
    try {
      if (adding) {
        await api.post('/me/favorites',
            {'entity_type': entityType.toUpperCase(), 'entity_id': entityId});
      } else {
        await api.delete('/me/favorites/${entityType.toUpperCase()}/$entityId');
      }
    } catch (_) {
      state = AsyncData(before);
      rethrow;
    }
  }
}

final favoritesProvider =
    AsyncNotifierProvider<FavoritesController, Set<String>>(
        FavoritesController.new);
