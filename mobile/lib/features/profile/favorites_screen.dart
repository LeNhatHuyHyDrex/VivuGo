import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/providers.dart';
import '../../core/widgets/catalog_card.dart';
import '../../core/widgets/widgets.dart';
import '../../data/catalog.dart';
import '../../data/favorites.dart';
import 'profile_repository.dart';

final favoriteRefsProvider =
    FutureProvider.autoDispose<List<FavoriteRef>>((ref) {
  if (!ref.watch(sessionProvider).isAuthenticated) return const <FavoriteRef>[];
  return ref.watch(profileRepositoryProvider).favorites();
});

/// Saved places. The API returns only `{entityType, entityId}`, so cards are
/// resolved against the catalog list; anything that cannot be resolved is shown
/// as a plain "saved item" row (no invented data).
class FavoritesScreen extends ConsumerStatefulWidget {
  const FavoritesScreen({super.key});

  @override
  ConsumerState<FavoritesScreen> createState() => _FavoritesScreenState();
}

class _FavoritesScreenState extends ConsumerState<FavoritesScreen> {
  CatalogType? _filter;

  Future<void> _remove(FavoriteRef fav) async {
    try {
      await ref.read(profileRepositoryProvider).removeFavorite(fav);
      ref.invalidate(favoriteRefsProvider);
      ref.invalidate(favoritesProvider);
      if (mounted) showSnack(context, 'Đã bỏ khỏi danh sách yêu thích');
    } catch (e) {
      if (mounted) showSnack(context, errorMessage(e), error: true);
    }
  }

  @override
  Widget build(BuildContext context) {
    final signedIn =
        ref.watch(sessionProvider.select((s) => s.isAuthenticated));
    if (!signedIn) {
      return const Scaffold(
        appBar: VAppBar(title: 'Yêu thích'),
        body: SignInRequired(
            message: 'Đăng nhập để xem các nơi bạn đã lưu.',
            from: '/favorites'),
      );
    }
    final refs = ref.watch(favoriteRefsProvider);
    return Scaffold(
      appBar: const VAppBar(title: 'Yêu thích'),
      body: AsyncView<List<FavoriteRef>>(
        value: refs,
        onRetry: () => ref.invalidate(favoriteRefsProvider),
        loading: const SkeletonList(count: 5, itemHeight: 104),
        data: (all) {
          if (all.isEmpty) {
            return EmptyView(
              icon: Icons.favorite_border_rounded,
              title: 'Chưa có mục yêu thích',
              message:
                  'Chạm biểu tượng trái tim ở địa điểm, nhà hàng hay nơi lưu trú để lưu lại.',
              actionLabel: 'Khám phá ngay',
              onAction: () => context.go('/explore'),
            );
          }
          return _body(context, all);
        },
      ),
    );
  }

  Widget _body(BuildContext context, List<FavoriteRef> all) {
    final types = {for (final f in all) CatalogType.fromApi(f.entityType)}
        .whereType<CatalogType>()
        .toList();
    final resolved = <String, CatalogItem>{};
    for (final t in types) {
      final items = ref
              .watch(catalogListProvider(CatalogQuery(type: t, limit: 100)))
              .valueOrNull ??
          const [];
      for (final item in items) {
        resolved[item.id] = item;
      }
    }
    final visible = _filter == null
        ? all
        : all.where((f) => f.entityType == _filter!.api).toList();

    return RefreshIndicator(
      onRefresh: () async {
        ref.invalidate(favoriteRefsProvider);
        await ref
            .read(favoriteRefsProvider.future)
            .catchError((_) => const <FavoriteRef>[]);
      },
      child: ListView.separated(
        physics: const AlwaysScrollableScrollPhysics(),
        padding: const EdgeInsets.fromLTRB(
            VSpace.gutter, VSpace.xs, VSpace.gutter, VSpace.xxl),
        itemCount: visible.length + 1,
        separatorBuilder: (_, __) => const SizedBox(height: VSpace.sm),
        itemBuilder: (context, i) {
          if (i == 0) {
            return Padding(
              padding: const EdgeInsets.only(bottom: 4),
              child: ChipRow(padding: EdgeInsets.zero, children: [
                VChip(
                    label: 'Tất cả (${all.length})',
                    selected: _filter == null,
                    onTap: () => setState(() => _filter = null)),
                for (final t in types)
                  VChip(
                    label: t.label,
                    icon: t.icon,
                    selected: _filter == t,
                    onTap: () => setState(() => _filter = t),
                  ),
              ]),
            );
          }
          final fav = visible[i - 1];
          final item = resolved[fav.entityId];
          final remove = IconButton(
            tooltip: 'Bỏ yêu thích',
            icon: const Icon(Icons.favorite_rounded, color: Color(0xFFFF4D6D)),
            onPressed: () => _remove(fav),
          );
          if (item != null) {
            return CatalogTile(item: item, trailing: remove);
          }
          final type = CatalogType.fromApi(fav.entityType);
          return VCard(
            shadow: false,
            child: Row(children: [
              Container(
                width: 48,
                height: 48,
                decoration: BoxDecoration(
                    color: context.vc.primarySoft,
                    borderRadius: BorderRadius.circular(VRadius.md)),
                child: Icon(type?.icon ?? Icons.bookmark_border_rounded,
                    color: context.vc.primaryText),
              ),
              const SizedBox(width: VSpace.sm),
              Expanded(
                child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text('${type?.label ?? 'Mục'} đã lưu',
                          style: context.tt.titleSmall),
                      Text('Chưa tải được thông tin chi tiết',
                          style: context.tt.bodySmall),
                    ]),
              ),
              remove,
            ]),
          );
        },
      ),
    );
  }
}
