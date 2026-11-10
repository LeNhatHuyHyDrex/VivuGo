import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

import '../../core/widgets/widgets.dart';
import '../community/community_widgets.dart';
import 'news_models.dart';

/// Who posted it: editorial (VivuGo), community member or partner.
class AuthorBadge extends StatelessWidget {
  const AuthorBadge(
      {super.key,
      required this.author,
      this.compact = false,
      this.onImage = false});
  final NewsAuthor author;

  /// Name only (+ icon), for tight card footers.
  final bool compact;
  final bool onImage;

  @override
  Widget build(BuildContext context) {
    final c = context.vc;
    final (IconData icon, Color tone) = switch (author.type) {
      NewsAuthorType.editorial => (Icons.auto_awesome_rounded, c.primaryText),
      NewsAuthorType.user => (Icons.person_rounded, VBrand.accent),
      NewsAuthorType.partner => (Icons.storefront_rounded, VBrand.warning),
    };
    final fg = onImage ? Colors.white : c.text;
    final avatar = author.type == NewsAuthorType.user &&
            (author.avatarUrl?.isNotEmpty ?? false)
        ? UserAvatar(name: author.name, url: author.avatarUrl, size: 22)
        : Container(
            width: 22,
            height: 22,
            decoration: BoxDecoration(
                color: tone.withValues(alpha: 0.16), shape: BoxShape.circle),
            child: Icon(icon, size: 13, color: tone),
          );
    return Row(mainAxisSize: MainAxisSize.min, children: [
      avatar,
      const SizedBox(width: 6),
      Flexible(
        child: Text(author.name,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: context.tt.labelMedium
                ?.copyWith(color: fg, fontWeight: FontWeight.w700)),
      ),
      if (!compact) ...[
        const SizedBox(width: 6),
        VBadge(author.kindLabel,
            color: onImage ? Colors.white : tone,
            background: onImage
                ? Colors.black.withValues(alpha: 0.4)
                : tone.withValues(alpha: 0.14)),
      ],
    ]);
  }
}

String _dateLabel(NewsItem item) => timeAgo(item.displayDate);

/// Compact horizontal card for the infinite list.
class NewsCard extends StatelessWidget {
  const NewsCard({super.key, required this.item});
  final NewsItem item;

  @override
  Widget build(BuildContext context) {
    final c = context.vc;
    return VCard(
      padding: const EdgeInsets.all(10),
      onTap: () => context.push('/news/${item.id}'),
      child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
        SizedBox(
          width: 104,
          height: 104,
          child: Stack(fit: StackFit.expand, children: [
            NetImage(item.image,
                radius: VRadius.md,
                showPlaceholderLabel: false,
                placeholderIcon: Icons.newspaper_rounded),
            if (item.author.type != NewsAuthorType.editorial)
              Positioned(
                left: 6,
                top: 6,
                child: Icon(
                  item.author.type == NewsAuthorType.partner
                      ? Icons.storefront_rounded
                      : Icons.groups_rounded,
                  size: 16,
                  color: Colors.white,
                  shadows: const [Shadow(blurRadius: 6, color: Colors.black54)],
                ),
              ),
          ]),
        ),
        const SizedBox(width: 12),
        Expanded(
          child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              mainAxisSize: MainAxisSize.min,
              children: [
                Text(item.category.toUpperCase(),
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: context.tt.labelSmall
                        ?.copyWith(color: c.primaryText, letterSpacing: 0.6)),
                const SizedBox(height: 2),
                Text(item.title,
                    maxLines: 3,
                    overflow: TextOverflow.ellipsis,
                    style: context.tt.titleSmall?.copyWith(height: 1.25)),
                const SizedBox(height: 8),
                Row(children: [
                  Flexible(
                      child: AuthorBadge(author: item.author, compact: true)),
                  const SizedBox(width: 8),
                  if (_dateLabel(item).isNotEmpty)
                    Text(_dateLabel(item),
                        maxLines: 1,
                        style: context.tt.labelSmall
                            ?.copyWith(color: c.textMuted)),
                ]),
              ]),
        ),
      ]),
    );
  }
}

/// Large card used by the featured carousel.
class FeaturedCard extends StatelessWidget {
  const FeaturedCard({super.key, required this.item});
  final NewsItem item;

  @override
  Widget build(BuildContext context) {
    return TapScale(
      onTap: () => context.push('/news/${item.id}'),
      child: ClipRRect(
        borderRadius: BorderRadius.circular(VRadius.lg),
        child: Stack(fit: StackFit.expand, children: [
          NetImage(item.image,
              placeholderIcon: Icons.newspaper_rounded,
              showPlaceholderLabel: false),
          const DecoratedBox(
              decoration: BoxDecoration(gradient: VBrand.heroScrim)),
          Positioned(
            left: 16,
            right: 16,
            bottom: 14,
            child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                mainAxisSize: MainAxisSize.min,
                children: [
                  Row(children: [
                    const VBadge('Nổi bật',
                        icon: Icons.local_fire_department_rounded,
                        color: VBrand.onPrimary,
                        background: VBrand.primary),
                    const SizedBox(width: 6),
                    Flexible(child: VBadge(item.category, onImage: true)),
                  ]),
                  const SizedBox(height: 8),
                  Text(item.title,
                      maxLines: 3,
                      overflow: TextOverflow.ellipsis,
                      style: context.tt.titleLarge?.copyWith(
                          color: Colors.white,
                          height: 1.2,
                          shadows: const [
                            Shadow(blurRadius: 8, color: Colors.black45)
                          ])),
                  const SizedBox(height: 8),
                  AuthorBadge(
                      author: item.author, compact: true, onImage: true),
                ]),
          ),
        ]),
      ),
    );
  }
}

/// Moderation status pill (PENDING / PUBLISHED / REJECTED / HIDDEN).
class NewsStatusPill extends StatelessWidget {
  const NewsStatusPill(this.status, {super.key});
  final String status;

  static (String, Color) of(String status) => switch (status) {
        'PUBLISHED' => ('Đã đăng', VBrand.success),
        'REJECTED' => ('Bị từ chối', VBrand.danger),
        'HIDDEN' => ('Đã ẩn', const Color(0xFF94A3B8)),
        _ => ('Đang chờ duyệt', VBrand.warning),
      };

  @override
  Widget build(BuildContext context) {
    final (label, color) = of(status);
    return VBadge(label,
        color: color, background: color.withValues(alpha: 0.15));
  }
}

class NewsListSkeleton extends StatelessWidget {
  const NewsListSkeleton({super.key, this.count = 5});
  final int count;

  @override
  Widget build(BuildContext context) => Column(children: [
        for (var i = 0; i < count; i++)
          const Padding(
            padding: EdgeInsets.only(bottom: VSpace.sm),
            child: Skeleton(height: 124, radius: VRadius.lg),
          ),
      ]);
}
