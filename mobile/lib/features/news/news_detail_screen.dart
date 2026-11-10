import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_widget_from_html_core/flutter_widget_from_html_core.dart';
import 'package:go_router/go_router.dart';
import 'package:share_plus/share_plus.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../core/api/api_client.dart';
import '../../core/providers.dart';
import '../../core/widgets/widgets.dart';
import '../community/community_widgets.dart';
import 'news_models.dart';
import 'news_repository.dart';
import 'news_widgets.dart';

/// Article: collapsing cover header, readable body, like/share, partner
/// listing CTA and attached community trips.
class NewsDetailScreen extends ConsumerStatefulWidget {
  const NewsDetailScreen({super.key, required this.id});
  final String id;

  @override
  ConsumerState<NewsDetailScreen> createState() => _NewsDetailScreenState();
}

class _NewsDetailScreenState extends ConsumerState<NewsDetailScreen> {
  NewsItem? _item;
  List<NewsItem> _related = const [];
  Object? _error;
  bool _loading = true;
  bool _likeBusy = false;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    final id = int.tryParse(widget.id);
    if (id == null) {
      setState(() {
        _loading = false;
        _error = ApiException(404, message: 'Không tìm thấy bài viết.');
      });
      return;
    }
    setState(() {
      _loading = true;
      _error = null;
    });
    final repo = ref.read(newsRepositoryProvider);
    try {
      final item = await repo.detail(id);
      if (!mounted) return;
      setState(() {
        _item = item;
        _loading = false;
      });
      if (item.isPublished) {
        repo.recordView(id).then((views) {
          if (views != null && mounted && _item != null) {
            setState(() => _item = _item!.copyWith(viewCount: views));
          }
        }).catchError((_) {});
      }
      repo.list(size: 6, category: item.category).then((page) {
        if (mounted) {
          setState(() =>
              _related = page.items.where((e) => e.id != id).take(3).toList());
        }
      }).catchError((_) {});
    } catch (e) {
      if (mounted) {
        setState(() {
          _error = e;
          _loading = false;
        });
      }
    }
  }

  Future<void> _toggleLike() async {
    final item = _item;
    if (item == null || _likeBusy || !item.isPublished) return;
    if (!ref.read(sessionProvider).isAuthenticated) {
      final ok = await context
          .push<bool>('/auth?from=${Uri.encodeComponent('/news/${item.id}')}');
      if (ok != true ||
          !await ref.read(sessionProvider).waitUntilReady() ||
          !mounted) {
        return;
      }
    }
    setState(() {
      _likeBusy = true;
      _item = item.copyWith(
          liked: !item.liked,
          likeCount:
              (item.likeCount + (item.liked ? -1 : 1)).clamp(0, 1 << 30));
    });
    try {
      final res = await ref
          .read(newsRepositoryProvider)
          .setLike(item.id, like: !item.liked);
      if (mounted) {
        setState(() => _item =
            _item?.copyWith(liked: res.liked, likeCount: res.likeCount));
      }
    } catch (_) {
      if (mounted) {
        setState(() => _item = item);
        showSnack(context, 'Không thể cập nhật lượt thích. Vui lòng thử lại.',
            error: true);
      }
    } finally {
      if (mounted) setState(() => _likeBusy = false);
    }
  }

  Future<void> _share(NewsItem item) async {
    final text =
        item.excerpt.isEmpty ? item.title : '${item.title}\n\n${item.excerpt}';
    try {
      await SharePlus.instance.share(
          ShareParams(text: '$text\n\nĐọc trên VivuGo', subject: item.title));
    } catch (_) {
      if (mounted) {
        showSnack(context, 'Không thể chia sẻ bài viết.', error: true);
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    if (_loading) {
      return const Scaffold(
        appBar: VAppBar(),
        body: Padding(
            padding: EdgeInsets.all(VSpace.gutter),
            child: Skeleton(height: 280, radius: VRadius.lg)),
      );
    }
    final item = _item;
    if (item == null) {
      return Scaffold(
        appBar: const VAppBar(),
        body: ErrorView(
            error: _error ??
                ApiException(404, message: 'Không tìm thấy bài viết.'),
            onRetry: _load),
      );
    }
    return Scaffold(
      bottomNavigationBar: BottomActionBar(
        child: Row(children: [
          AnimatedHeart(
              liked: item.liked,
              count: item.likeCount,
              busy: _likeBusy,
              onTap: item.isPublished ? _toggleLike : null),
          const SizedBox(width: 8),
          if (item.viewCount > 0) ...[
            Icon(Icons.visibility_outlined,
                size: 18, color: context.vc.textMuted),
            const SizedBox(width: 4),
            Text('${item.viewCount}', style: context.tt.labelMedium),
          ],
          const Spacer(),
          VButton(
              label: 'Chia sẻ',
              icon: Icons.ios_share_rounded,
              compact: true,
              variant: VButtonVariant.secondary,
              onPressed: () => _share(item)),
        ]),
      ),
      body: CustomScrollView(slivers: [
        _Header(item: item, onShare: () => _share(item)),
        SliverToBoxAdapter(child: _Body(item: item, related: _related)),
      ]),
    );
  }
}

class _Header extends StatelessWidget {
  const _Header({required this.item, required this.onShare});
  final NewsItem item;
  final VoidCallback onShare;

  @override
  Widget build(BuildContext context) {
    final hasImage = item.image != null;
    return SliverAppBar(
      pinned: true,
      expandedHeight: hasImage ? 300 : null,
      automaticallyImplyLeading: false,
      leadingWidth: 56,
      leading: Padding(
        padding: const EdgeInsets.only(left: 12),
        child: Center(
            child: VIconButton(
                icon: Icons.arrow_back_rounded,
                onImage: hasImage,
                tooltip: 'Quay lại',
                onPressed: () =>
                    context.canPop() ? context.pop() : context.go('/news'))),
      ),
      actions: [
        VIconButton(
            icon: Icons.ios_share_rounded,
            onImage: hasImage,
            tooltip: 'Chia sẻ',
            onPressed: onShare),
        const SizedBox(width: 12),
      ],
      flexibleSpace: hasImage
          ? FlexibleSpaceBar(
              collapseMode: CollapseMode.parallax,
              background: Stack(fit: StackFit.expand, children: [
                NetImage(item.image, placeholderIcon: Icons.newspaper_rounded),
                const DecoratedBox(
                    decoration: BoxDecoration(gradient: VBrand.heroScrim)),
              ]),
            )
          : null,
    );
  }
}

bool _looksLikeHtml(String s) =>
    RegExp(r'<[a-z][\s\S]*>', caseSensitive: false).hasMatch(s);

class _Body extends StatelessWidget {
  const _Body({required this.item, required this.related});
  final NewsItem item;
  final List<NewsItem> related;

  @override
  Widget build(BuildContext context) {
    final c = context.vc;
    final tt = context.tt;
    final bodyStyle = tt.bodyLarge?.copyWith(height: 1.7);
    return Padding(
      padding: const EdgeInsets.fromLTRB(
          VSpace.gutter, VSpace.md, VSpace.gutter, VSpace.xl),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Wrap(spacing: 6, runSpacing: 6, children: [
          VBadge(item.category),
          if (item.destination != null)
            VBadge(item.destination!, icon: Icons.place_outlined),
        ]),
        const SizedBox(height: 10),
        Text(item.title, style: tt.headlineSmall?.copyWith(height: 1.25)),
        const SizedBox(height: 12),
        AuthorBadge(author: item.author),
        const SizedBox(height: 8),
        Wrap(spacing: 14, runSpacing: 4, children: [
          if (item.displayDate != null)
            _Meta(Icons.calendar_today_outlined, formatDate(item.displayDate)),
          if (item.readTime != null)
            _Meta(Icons.schedule_rounded, item.readTime!),
        ]),
        if (!item.isPublished) ...[
          const SizedBox(height: 12),
          VCard(
            color: VBrand.warning.withValues(alpha: 0.12),
            shadow: false,
            child: Row(children: [
              NewsStatusPill(item.status),
              const SizedBox(width: 10),
              Expanded(
                  child: Text(
                      item.moderationNote ??
                          'Bài viết chưa được hiển thị công khai.',
                      style: tt.bodySmall)),
            ]),
          ),
        ],
        if (item.excerpt.isNotEmpty) ...[
          const SizedBox(height: 16),
          Container(
            padding: const EdgeInsets.fromLTRB(14, 12, 14, 12),
            decoration: BoxDecoration(
              color: c.primarySoft,
              borderRadius: BorderRadius.circular(VRadius.md),
              border: const Border(
                  left: BorderSide(color: VBrand.primary, width: 4)),
            ),
            child: Text(item.excerpt,
                style: tt.bodyLarge
                    ?.copyWith(fontStyle: FontStyle.italic, height: 1.5)),
          ),
        ],
        const SizedBox(height: 18),
        if (_looksLikeHtml(item.content))
          HtmlWidget(
            item.content,
            textStyle: bodyStyle,
            onTapUrl: (url) async {
              final uri = Uri.tryParse(url);
              if (uri == null ||
                  !(uri.scheme == 'http' || uri.scheme == 'https')) {
                return false;
              }
              return launchUrl(uri, mode: LaunchMode.externalApplication);
            },
          )
        else
          for (final para in item.content
              .split(RegExp(r'\n\s*\n|\n'))
              .map((e) => e.trim())
              .where((e) => e.isNotEmpty))
            Padding(
                padding: const EdgeInsets.only(bottom: 14),
                child: Text(para, style: bodyStyle)),
        if (item.listing != null) ...[
          const SizedBox(height: 8),
          _ListingCta(listing: item.listing!),
        ],
        if (item.attachedTrips.isNotEmpty) ...[
          const SizedBox(height: 20),
          Text('Lịch trình đính kèm', style: tt.titleMedium),
          const SizedBox(height: 8),
          for (final t in item.attachedTrips)
            Padding(
                padding: const EdgeInsets.only(bottom: 8),
                child: _TripTile(trip: t)),
        ],
        if (related.isNotEmpty) ...[
          const SizedBox(height: 20),
          Text('Bài viết liên quan', style: tt.titleMedium),
          const SizedBox(height: 8),
          for (final r in related)
            Padding(
                padding: const EdgeInsets.only(bottom: 8),
                child: NewsCard(item: r)),
        ],
      ]),
    );
  }
}

class _Meta extends StatelessWidget {
  const _Meta(this.icon, this.text);
  final IconData icon;
  final String text;

  @override
  Widget build(BuildContext context) =>
      Row(mainAxisSize: MainAxisSize.min, children: [
        Icon(icon, size: 15, color: context.vc.textMuted),
        const SizedBox(width: 5),
        Text(text, style: context.tt.bodySmall),
      ]);
}

class _ListingCta extends StatelessWidget {
  const _ListingCta({required this.listing});
  final NewsListing listing;

  @override
  Widget build(BuildContext context) => VCard(
        onTap: listing.slug.isEmpty
            ? null
            : () => context.push('/catalog/${listing.slug}'),
        gradient: VBrand.gradient,
        border: false,
        child: Row(children: [
          Icon(
              listing.isRestaurant
                  ? Icons.restaurant_rounded
                  : Icons.hotel_rounded,
              color: VBrand.onPrimary),
          const SizedBox(width: 12),
          Expanded(
            child:
                Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(listing.isRestaurant ? 'Xem nhà hàng' : 'Xem chỗ ở',
                  style:
                      context.tt.labelSmall?.copyWith(color: VBrand.onPrimary)),
              Text(listing.name,
                  maxLines: 2,
                  overflow: TextOverflow.ellipsis,
                  style:
                      context.tt.titleSmall?.copyWith(color: VBrand.onPrimary)),
              if (listing.city != null)
                Text(listing.city!,
                    style: context.tt.bodySmall
                        ?.copyWith(color: VBrand.onPrimary)),
            ]),
          ),
          const Icon(Icons.chevron_right_rounded, color: VBrand.onPrimary),
        ]),
      );
}

class _TripTile extends StatelessWidget {
  const _TripTile({required this.trip});
  final NewsAttachedTrip trip;

  @override
  Widget build(BuildContext context) {
    final c = context.vc;
    return VCard(
      onTap: () => context.push('/community/${trip.id}'),
      child: Row(children: [
        Container(
          width: 44,
          height: 44,
          decoration: BoxDecoration(
              color: c.primarySoft,
              borderRadius: BorderRadius.circular(VRadius.md)),
          child: Icon(Icons.map_outlined, color: c.primaryText),
        ),
        const SizedBox(width: 12),
        Expanded(
          child:
              Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text(trip.title,
                maxLines: 2,
                overflow: TextOverflow.ellipsis,
                style: context.tt.titleSmall),
            Text(
              [
                if (trip.destinationSummary != null) trip.destinationSummary!,
                if (trip.ownerName != null) 'bởi ${trip.ownerName}',
              ].join(' · '),
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: context.tt.bodySmall,
            ),
          ]),
        ),
        Icon(Icons.chevron_right_rounded, color: c.textMuted),
      ]),
    );
  }
}
