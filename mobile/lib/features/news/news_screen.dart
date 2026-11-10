import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:smooth_page_indicator/smooth_page_indicator.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../core/providers.dart';
import '../../core/widgets/widgets.dart';
import '../community/community_widgets.dart';
import 'news_models.dart';
import 'news_mine_screen.dart';
import 'news_repository.dart';
import 'news_widgets.dart';

class _FeedTab {
  const _FeedTab(this.key, this.label, this.sort, [this.authorType]);
  final String key;
  final String label;
  final String sort;
  final String? authorType;
}

const _feedTabs = [
  _FeedTab('recommended', 'Đề xuất', 'recommended'),
  _FeedTab('latest', 'Mới nhất', 'latest'),
  _FeedTab('community', 'Từ cộng đồng', 'latest', 'USER'),
  _FeedTab('partner', 'Từ đối tác', 'latest', 'PARTNER'),
  _FeedTab('editorial', 'VivuGo biên soạn', 'latest', 'EDITORIAL'),
  _FeedTab('press', 'Tin báo chí', 'latest'),
];

/// "Tin tức & Cảm hứng": featured carousel, feed tabs, category chips,
/// infinite scroll list, press headlines and the author entry points.
class NewsScreen extends ConsumerStatefulWidget {
  const NewsScreen({super.key});

  @override
  ConsumerState<NewsScreen> createState() => _NewsScreenState();
}

class _NewsScreenState extends ConsumerState<NewsScreen> {
  final _scroll = ScrollController();
  final _searchCtrl = TextEditingController();
  Timer? _debounce;
  _FeedTab _tab = _feedTabs.first;
  String? _category;
  String _keyword = '';
  bool _searching = false;

  bool get _isPress => _tab.key == 'press';
  NewsFeedQuery get _query => (_tab.sort, _tab.authorType, _category, _keyword);

  /// The carousel only shows on the unfiltered "front page".
  bool get _showFeatured =>
      !_isPress &&
      _category == null &&
      _keyword.isEmpty &&
      _tab.authorType == null;

  @override
  void initState() {
    super.initState();
    _scroll.addListener(() {
      if (_isPress || !_scroll.hasClients) return;
      if (_scroll.position.pixels > _scroll.position.maxScrollExtent - 480) {
        ref.read(newsFeedProvider(_query).notifier).loadMore();
      }
    });
  }

  @override
  void dispose() {
    _debounce?.cancel();
    _scroll.dispose();
    _searchCtrl.dispose();
    super.dispose();
  }

  void _onSearch(String value) {
    _debounce?.cancel();
    _debounce = Timer(const Duration(milliseconds: 450), () {
      if (mounted) setState(() => _keyword = value.trim());
    });
  }

  Future<void> _refresh() async {
    if (_isPress) {
      ref.invalidate(newsPressProvider(_keyword));
      await ref
          .read(newsPressProvider(_keyword).future)
          .catchError((_) => const PressFeed(items: [], enabled: true));
      return;
    }
    ref.invalidate(newsFeaturedProvider);
    await ref.read(newsFeedProvider(_query).notifier).refresh();
  }

  Future<void> _write() async {
    final signedIn = ref.read(sessionProvider).isAuthenticated;
    if (!signedIn) {
      final ok = await context
          .push<bool>('/auth?from=${Uri.encodeComponent('/news/compose')}');
      if (ok != true ||
          !await ref.read(sessionProvider).waitUntilReady() ||
          !mounted) {
        return;
      }
    }
    await context.push('/news/compose');
    ref.invalidate(myNewsProvider);
  }

  @override
  Widget build(BuildContext context) {
    final signedIn =
        ref.watch(sessionProvider.select((s) => s.isAuthenticated));
    final c = context.vc;
    return Scaffold(
      appBar: VAppBar(
        title: 'Tin tức & Cảm hứng',
        actions: [
          VIconButton(
            icon: _searching ? Icons.close_rounded : Icons.search_rounded,
            tooltip: 'Tìm bài viết',
            onPressed: () => setState(() {
              _searching = !_searching;
              if (!_searching) {
                _searchCtrl.clear();
                _keyword = '';
              }
            }),
          ),
          if (signedIn) ...[
            const SizedBox(width: 8),
            VIconButton(
              icon: Icons.article_outlined,
              tooltip: 'Bài của tôi',
              onPressed: () => Navigator.of(context).push(
                  MaterialPageRoute<void>(
                      builder: (_) => const NewsMineScreen())),
            ),
          ],
        ],
      ),
      floatingActionButton: FloatingActionButton.extended(
        onPressed: _write,
        backgroundColor: VBrand.primary,
        foregroundColor: VBrand.onPrimary,
        icon: const Icon(Icons.edit_rounded),
        label: const Text('Viết bài'),
      ),
      body: RefreshIndicator(
        onRefresh: _refresh,
        child: CustomScrollView(
          controller: _scroll,
          physics: const AlwaysScrollableScrollPhysics(),
          slivers: [
            if (_searching)
              SliverToBoxAdapter(
                child: Padding(
                  padding: const EdgeInsets.fromLTRB(
                      VSpace.gutter, 0, VSpace.gutter, VSpace.sm),
                  child: TextField(
                    controller: _searchCtrl,
                    autofocus: true,
                    textInputAction: TextInputAction.search,
                    onChanged: _onSearch,
                    decoration: InputDecoration(
                      hintText: 'Tìm theo tiêu đề, nội dung…',
                      prefixIcon: const Icon(Icons.search_rounded),
                      filled: true,
                      fillColor: c.surface,
                    ),
                  ),
                ),
              ),
            SliverToBoxAdapter(
              child: ChipRow(children: [
                for (final t in _feedTabs)
                  VChip(
                      label: t.label,
                      selected: t.key == _tab.key,
                      onTap: () => setState(() => _tab = t)),
              ]),
            ),
            if (!_isPress)
              SliverToBoxAdapter(
                child: Padding(
                  padding: const EdgeInsets.only(top: VSpace.xs),
                  child: ChipRow(children: [
                    VChip(
                        label: 'Tất cả',
                        selected: _category == null,
                        onTap: () => setState(() => _category = null)),
                    for (final cat in newsCategories.take(4))
                      VChip(
                          label: cat,
                          selected: _category == cat,
                          onTap: () => setState(() => _category = cat)),
                  ]),
                ),
              ),
            if (_showFeatured)
              const SliverToBoxAdapter(child: _FeaturedCarousel()),
            if (_isPress)
              _PressSliver(query: _keyword)
            else
              _FeedSliver(query: _query, hideFeatured: _showFeatured),
            const SliverToBoxAdapter(child: SizedBox(height: 96)),
          ],
        ),
      ),
    );
  }
}

// ───────────────────────── featured carousel ─────────────────────────

class _FeaturedCarousel extends ConsumerStatefulWidget {
  const _FeaturedCarousel();

  @override
  ConsumerState<_FeaturedCarousel> createState() => _FeaturedCarouselState();
}

class _FeaturedCarouselState extends ConsumerState<_FeaturedCarousel> {
  final _page = PageController(viewportFraction: 0.9);

  @override
  void dispose() {
    _page.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final featured = ref.watch(newsFeaturedProvider);
    return featured.when(
      loading: () => const Padding(
        padding:
            EdgeInsets.fromLTRB(VSpace.gutter, VSpace.md, VSpace.gutter, 0),
        child: Skeleton(height: 220, radius: VRadius.lg),
      ),
      // The carousel is optional: when it fails the list below still works.
      error: (_, __) => const SizedBox.shrink(),
      data: (items) {
        if (items.isEmpty) return const SizedBox.shrink();
        return Padding(
          padding: const EdgeInsets.only(top: VSpace.md),
          child: Column(children: [
            SizedBox(
              height: 224,
              child: PageView.builder(
                controller: _page,
                padEnds: items.length == 1,
                itemCount: items.length,
                itemBuilder: (_, i) => Padding(
                  padding: EdgeInsets.only(
                      left: i == 0 ? VSpace.gutter : 6,
                      right: i == items.length - 1 ? VSpace.gutter : 6),
                  child: FeaturedCard(item: items[i]),
                ),
              ),
            ),
            if (items.length > 1) ...[
              const SizedBox(height: 10),
              SmoothPageIndicator(
                controller: _page,
                count: items.length,
                effect: ExpandingDotsEffect(
                  dotHeight: 6,
                  dotWidth: 6,
                  expansionFactor: 3,
                  activeDotColor: context.vc.primaryText,
                  dotColor: context.vc.border,
                ),
              ),
            ],
          ]),
        );
      },
    );
  }
}

// ───────────────────────── feed list ─────────────────────────

class _FeedSliver extends ConsumerWidget {
  const _FeedSliver({required this.query, required this.hideFeatured});
  final NewsFeedQuery query;
  final bool hideFeatured;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final state = ref.watch(newsFeedProvider(query));
    final items = hideFeatured
        ? state.items.where((e) => !e.isFeatured).toList()
        : state.items;
    const pad = EdgeInsets.fromLTRB(VSpace.gutter, VSpace.md, VSpace.gutter, 0);

    if (state.loading && state.items.isEmpty) {
      return const SliverPadding(
          padding: pad, sliver: SliverToBoxAdapter(child: NewsListSkeleton()));
    }
    if (state.error != null && state.items.isEmpty) {
      return SliverToBoxAdapter(
        child: ErrorView(
            error: state.error!,
            onRetry: () =>
                ref.read(newsFeedProvider(query).notifier).refresh()),
      );
    }
    if (items.isEmpty && !state.hasMore) {
      final searching = query.$4.isNotEmpty;
      return SliverToBoxAdapter(
        child: EmptyView(
          icon: Icons.newspaper_rounded,
          title: searching ? 'Không tìm thấy bài viết' : 'Chưa có bài viết nào',
          message: searching
              ? 'Thử từ khóa khác hoặc bỏ bớt bộ lọc.'
              : 'Hãy quay lại sau, hoặc là người đầu tiên chia sẻ câu chuyện của bạn.',
        ),
      );
    }
    return SliverPadding(
      padding: pad,
      sliver: SliverList.separated(
        itemCount: items.length + (state.loadingMore ? 1 : 0),
        separatorBuilder: (_, __) => const SizedBox(height: VSpace.sm),
        itemBuilder: (_, i) {
          if (i >= items.length) {
            return const Padding(
                padding: EdgeInsets.symmetric(vertical: 16),
                child:
                    Center(child: CircularProgressIndicator(strokeWidth: 2.4)));
          }
          return NewsCard(item: items[i]).staggerIn(i);
        },
      ),
    );
  }
}

// ───────────────────────── press feed ─────────────────────────

class _PressSliver extends ConsumerWidget {
  const _PressSliver({required this.query});
  final String query;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final press = ref.watch(newsPressProvider(query));
    return press.when(
      loading: () => const SliverPadding(
        padding:
            EdgeInsets.fromLTRB(VSpace.gutter, VSpace.md, VSpace.gutter, 0),
        sliver: SliverToBoxAdapter(child: NewsListSkeleton()),
      ),
      error: (e, _) => SliverToBoxAdapter(
          child: ErrorView(
              error: e,
              onRetry: () => ref.invalidate(newsPressProvider(query)))),
      data: (feed) {
        if (!feed.enabled || feed.items.isEmpty) {
          return SliverToBoxAdapter(
            child: EmptyView(
              icon: Icons.rss_feed_rounded,
              title:
                  feed.enabled ? 'Chưa có tin báo chí' : 'Tin báo chí đang tắt',
              message: feed.enabled
                  ? 'Hãy quay lại sau nhé!'
                  : 'Quản trị viên chưa bật mục này.',
            ),
          );
        }
        return SliverPadding(
          padding: const EdgeInsets.fromLTRB(
              VSpace.gutter, VSpace.md, VSpace.gutter, 0),
          sliver: SliverList.separated(
            itemCount: feed.items.length + 1,
            separatorBuilder: (_, __) => const SizedBox(height: VSpace.sm),
            itemBuilder: (context, i) {
              if (i == 0) {
                return Row(children: [
                  Icon(Icons.info_outline_rounded,
                      size: 16, color: context.vc.textMuted),
                  const SizedBox(width: 6),
                  Expanded(
                    child: Text(
                        'Tin tổng hợp từ báo chí — bấm để đọc tại trang gốc',
                        style: context.tt.bodySmall),
                  ),
                ]);
              }
              return _PressTile(item: feed.items[i - 1]).staggerIn(i - 1);
            },
          ),
        );
      },
    );
  }
}

class _PressTile extends StatelessWidget {
  const _PressTile({required this.item});
  final PressItem item;

  Future<void> _open(BuildContext context) async {
    final uri = Uri.tryParse(item.link);
    if (uri == null || !(uri.scheme == 'http' || uri.scheme == 'https')) return;
    final ok = await launchUrl(uri, mode: LaunchMode.externalApplication)
        .catchError((_) => false);
    if (!ok && context.mounted) {
      showSnack(context, 'Không mở được liên kết.', error: true);
    }
  }

  @override
  Widget build(BuildContext context) {
    final c = context.vc;
    return VCard(
      padding: const EdgeInsets.all(10),
      onTap: () => _open(context),
      child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
        SizedBox(
          width: 88,
          height: 88,
          child: NetImage(item.image,
              radius: VRadius.md,
              showPlaceholderLabel: false,
              placeholderIcon: Icons.newspaper_rounded),
        ),
        const SizedBox(width: 12),
        Expanded(
          child:
              Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Row(children: [
              Flexible(child: VBadge(item.source)),
              const SizedBox(width: 8),
              Text(timeAgo(item.publishedAt),
                  style: context.tt.labelSmall?.copyWith(color: c.textMuted)),
            ]),
            const SizedBox(height: 6),
            Text(item.title,
                maxLines: 3,
                overflow: TextOverflow.ellipsis,
                style: context.tt.titleSmall?.copyWith(height: 1.25)),
          ]),
        ),
        const SizedBox(width: 6),
        Icon(Icons.open_in_new_rounded, size: 18, color: c.textMuted),
      ]),
    );
  }
}
