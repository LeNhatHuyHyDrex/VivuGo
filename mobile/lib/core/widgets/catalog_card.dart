import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../data/catalog.dart';
import '../../data/favorites.dart';
import '../providers.dart';
import 'widgets.dart';

/// Opens the detail screen for a catalog item.
void openCatalogItem(BuildContext context, CatalogItem item) =>
    context.push('/catalog/${item.slug}');

/// Heart toggle bound to [favoritesProvider]. Asks to sign in when needed.
class FavoriteButton extends ConsumerWidget {
  const FavoriteButton(
      {super.key,
      required this.entityType,
      required this.entityId,
      this.onImage = true,
      this.size = 38});
  final String entityType;
  final String entityId;
  final bool onImage;
  final double size;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final favs = ref.watch(favoritesProvider).valueOrNull ?? const <String>{};
    final active = favs.contains(favoriteKey(entityType, entityId));
    return VIconButton(
      icon: active ? Icons.favorite_rounded : Icons.favorite_border_rounded,
      color: active ? const Color(0xFFFF4D6D) : null,
      onImage: onImage,
      size: size,
      tooltip: active ? 'Bỏ yêu thích' : 'Yêu thích',
      onPressed: () async {
        if (!ref.read(sessionProvider).isAuthenticated) {
          final ok = await context.push<bool>('/auth');
          if (ok != true ||
              !await ref.read(sessionProvider).waitUntilReady() ||
              !context.mounted) {
            return;
          }
        }
        try {
          await ref
              .read(favoritesProvider.notifier)
              .toggle(entityType, entityId);
        } catch (e) {
          if (context.mounted) showSnack(context, errorMessage(e), error: true);
        }
      },
    );
  }
}

/// Bookability label: "Đặt được trên VivuGo" vs "Chỉ tham khảo".
class BookabilityBadge extends StatelessWidget {
  const BookabilityBadge(this.item, {super.key, this.onImage = false});
  final CatalogItem item;
  final bool onImage;

  @override
  Widget build(BuildContext context) {
    if (item.bookability == Bookability.bookable) {
      return VBadge('Đặt được',
          icon: Icons.verified_rounded,
          onImage: onImage,
          color: onImage ? Colors.white : null,
          background:
              onImage ? VBrand.primaryDeep.withValues(alpha: 0.85) : null);
    }
    return VBadge('Chỉ tham khảo',
        onImage: onImage,
        color: onImage ? null : context.vc.textMuted,
        background: onImage ? null : context.vc.surface2);
  }
}

class PersonalizationLabels extends StatelessWidget {
  const PersonalizationLabels(this.item, {super.key, this.maxReasons = 1});
  final CatalogItem item;
  final int maxReasons;
  @override
  Widget build(BuildContext context) {
    final p = item.personalization;
    if (p == null || (p.matchPercent == null && p.reasons.isEmpty)) {
      return const SizedBox.shrink();
    }
    return Padding(
        padding: const EdgeInsets.only(top: 8),
        child: Wrap(spacing: 4, runSpacing: 4, children: [
          if (p.matchPercent != null)
            VBadge('Ph\u00f9 h\u1ee3p ${p.matchPercent}%'),
          for (final reason in p.reasons.take(maxReasons)) VBadge(reason),
        ]));
  }
}

/// Vertical photo card used in grids / horizontal carousels.
class CatalogCard extends StatelessWidget {
  const CatalogCard(
      {super.key,
      required this.item,
      this.width,
      this.imageHeight = 150,
      this.onTap});
  final CatalogItem item;
  final double? width;
  final double imageHeight;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final c = context.vc;
    return SizedBox(
      width: width,
      child: VCard(
        padding: EdgeInsets.zero,
        onTap: onTap ?? () => openCatalogItem(context, item),
        child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            mainAxisSize: MainAxisSize.min,
            children: [
              Stack(children: [
                Hero(
                  tag: 'catalog-${item.id}',
                  child: NetImage(item.coverUrl,
                      height: imageHeight,
                      width: double.infinity,
                      placeholderIcon: item.type.icon),
                ),
                Positioned(
                    left: 10,
                    top: 10,
                    child: BookabilityBadge(item, onImage: true)),
                Positioned(
                    right: 8,
                    top: 8,
                    child: FavoriteButton(
                        entityType: item.type.api,
                        entityId: item.id,
                        size: 34)),
              ]),
              Padding(
                padding: const EdgeInsets.fromLTRB(12, 10, 12, 12),
                child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(item.name,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: context.tt.titleSmall),
                      PersonalizationLabels(item),
                      const SizedBox(height: 4),
                      Row(children: [
                        Icon(Icons.location_on_outlined,
                            size: 14, color: c.textMuted),
                        const SizedBox(width: 2),
                        Expanded(
                          child: Text(
                              item.location.isEmpty
                                  ? 'Chưa cập nhật địa chỉ'
                                  : item.location,
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: context.tt.bodySmall),
                        ),
                      ]),
                      const SizedBox(height: 8),
                      Row(children: [
                        RatingPill(
                            rating: item.rating, count: item.reviewCount),
                        const Spacer(),
                        if (item.priceFrom != null)
                          Text.rich(TextSpan(children: [
                            TextSpan(
                                text: formatVndCompact(item.priceFrom),
                                style: context.tt.labelLarge?.copyWith(
                                    color: c.primaryText,
                                    fontWeight: FontWeight.w800)),
                            if (item.type == CatalogType.accommodation)
                              TextSpan(
                                  text: '/đêm', style: context.tt.bodySmall),
                          ]))
                        else if (item.accommodationTypeLabel != null)
                          Text(item.accommodationTypeLabel!,
                              style: context.tt.bodySmall),
                      ]),
                    ]),
              ),
            ]),
      ),
    );
  }
}

/// Horizontal list tile (search results, map bottom sheet, favourites).
class CatalogTile extends StatelessWidget {
  const CatalogTile({super.key, required this.item, this.onTap, this.trailing});
  final CatalogItem item;
  final VoidCallback? onTap;
  final Widget? trailing;

  @override
  Widget build(BuildContext context) {
    final c = context.vc;
    return VCard(
      padding: const EdgeInsets.all(10),
      shadow: false,
      onTap: onTap ?? () => openCatalogItem(context, item),
      child: Row(children: [
        NetImage(item.coverUrl,
            width: 84,
            height: 84,
            radius: VRadius.md,
            placeholderIcon: item.type.icon,
            showPlaceholderLabel: false),
        const SizedBox(width: 12),
        Expanded(
          child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(item.name,
                    maxLines: 2,
                    overflow: TextOverflow.ellipsis,
                    style: context.tt.titleSmall),
                PersonalizationLabels(item),
                const SizedBox(height: 4),
                Text(item.location.isEmpty ? item.type.label : item.location,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: context.tt.bodySmall),
                const SizedBox(height: 6),
                Wrap(
                  spacing: 8,
                  runSpacing: 4,
                  crossAxisAlignment: WrapCrossAlignment.center,
                  children: [
                    BookabilityBadge(item),
                    if (item.rating != null && item.rating! > 0)
                      RatingPill(rating: item.rating),
                    if (item.priceFrom != null)
                      Text(formatVndCompact(item.priceFrom),
                          style: context.tt.labelMedium?.copyWith(
                              color: c.primaryText,
                              fontWeight: FontWeight.w800)),
                  ],
                ),
              ]),
        ),
        if (trailing != null) trailing!,
      ]),
    );
  }
}
