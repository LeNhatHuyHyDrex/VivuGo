import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/api/api_client.dart';
import '../../core/api/json.dart';
import '../../core/providers.dart';
import 'news_models.dart';

class NewsRepository {
  NewsRepository(this._api);
  final ApiClient _api;

  static const pageSize = 12;

  /// `GET /news` -> `{data: {content: [...], page: {number, totalPages}}}`.
  Future<NewsPage> list({
    int page = 0,
    int size = pageSize,
    String sort = 'latest',
    String? authorType,
    String? category,
    String keyword = '',
  }) async {
    final payload = await _api.get('/news', query: {
      'page': '$page',
      'size': '$size',
      'sort': sort,
      if (authorType != null) 'authorType': authorType,
      if (category != null && category.isNotEmpty) 'category': category,
      if (keyword.trim().isNotEmpty) 'keyword': keyword.trim(),
    });
    return _page(payload, page);
  }

  Future<List<NewsItem>> featured({int size = 5}) async {
    final payload =
        await _api.get('/news/featured', query: {'page': '0', 'size': '$size'});
    return _page(payload, 0).items;
  }

  Future<NewsItem> detail(int id) async =>
      NewsItem.fromJson(dataMap(await _api.get('/news/$id')));

  /// Returns the server-reconciled like state.
  Future<({bool liked, int likeCount})> setLike(int id,
      {required bool like}) async {
    final payload = like
        ? await _api.post('/news/$id/like')
        : await _api.delete('/news/$id/like');
    final data = dataMap(payload);
    return (
      liked: boolOr(data['liked'], like),
      likeCount: intOrNull(data['likeCount']) ?? 0
    );
  }

  /// Counts one view; returns the new total when the server counted it.
  Future<int?> recordView(int id) async {
    final data = dataMap(await _api.post('/news/$id/view'));
    return boolOr(data['counted']) ? intOrNull(data['viewCount']) : null;
  }

  Future<List<NewsItem>> mine() async =>
      dataList(await _api.get('/news/mine')).map(NewsItem.fromJson).toList();

  Future<List<NewsAttachedTrip>> shareableTrips() async =>
      dataList(await _api.get('/news/mine/trips'))
          .map(NewsAttachedTrip.fromJson)
          .toList();

  Future<NewsItem> submit(NewsDraft draft) async =>
      NewsItem.fromJson(dataMap(await _api.post('/news', draft.toJson())));

  Future<NewsItem> update(int id, NewsDraft draft) async =>
      NewsItem.fromJson(dataMap(await _api.patch('/news/$id', draft.toJson())));

  Future<PressFeed> press({int limit = 30, String q = ''}) async {
    final payload = await _api.get('/news/press', query: {
      'limit': '$limit',
      if (q.trim().isNotEmpty) 'q': q.trim(),
    });
    return PressFeed(
      items: dataList(payload)
          .map(PressItem.fromJson)
          .where((e) => e.title.isNotEmpty && e.link.isNotEmpty)
          .toList(),
      enabled: payload['enabled'] != false,
    );
  }

  NewsPage _page(Map<String, dynamic> payload, int fallbackPage) {
    final data = payload['data'];
    if (data is List) {
      return NewsPage(
          items: asMapList(data).map(NewsItem.fromJson).toList(),
          page: fallbackPage,
          totalPages: 1);
    }
    final map = asMap(data);
    final page = asMap(map['page']);
    return NewsPage(
      items: asMapList(map['content']).map(NewsItem.fromJson).toList(),
      page: intOrNull(page['number']) ?? fallbackPage,
      totalPages: intOrNull(page['totalPages']) ?? 1,
    );
  }
}

final newsRepositoryProvider = Provider<NewsRepository>(
    (ref) => NewsRepository(ref.watch(apiClientProvider)));

// ───────────────────────── paged feed ─────────────────────────

/// (sort, authorType, category, keyword)
typedef NewsFeedQuery = (String, String?, String?, String);

class NewsFeedState {
  const NewsFeedState({
    this.items = const [],
    this.loading = true,
    this.loadingMore = false,
    this.hasMore = false,
    this.page = 0,
    this.error,
  });

  final List<NewsItem> items;
  final bool loading;
  final bool loadingMore;
  final bool hasMore;
  final int page;
  final Object? error;

  NewsFeedState copyWith({
    List<NewsItem>? items,
    bool? loading,
    bool? loadingMore,
    bool? hasMore,
    int? page,
    Object? error,
    bool clearError = false,
  }) =>
      NewsFeedState(
        items: items ?? this.items,
        loading: loading ?? this.loading,
        loadingMore: loadingMore ?? this.loadingMore,
        hasMore: hasMore ?? this.hasMore,
        page: page ?? this.page,
        error: clearError ? null : (error ?? this.error),
      );
}

class NewsFeedController extends StateNotifier<NewsFeedState> {
  NewsFeedController(this._repo, this._query) : super(const NewsFeedState()) {
    refresh();
  }

  final NewsRepository _repo;
  final NewsFeedQuery _query;
  int _generation = 0;

  Future<NewsPage> _fetch(int page) => _repo.list(
        page: page,
        sort: _query.$1,
        authorType: _query.$2,
        category: _query.$3,
        keyword: _query.$4,
      );

  Future<void> refresh() async {
    final gen = ++_generation;
    if (state.items.isEmpty) {
      state = state.copyWith(loading: true, clearError: true);
    }
    try {
      final page = await _fetch(0);
      if (gen != _generation || !mounted) return;
      state = NewsFeedState(
          items: page.items, loading: false, hasMore: page.hasMore, page: 0);
    } catch (e) {
      if (gen != _generation || !mounted) return;
      state = state.copyWith(loading: false, error: e);
    }
  }

  Future<void> loadMore() async {
    if (state.loading || state.loadingMore || !state.hasMore) return;
    final gen = _generation;
    state = state.copyWith(loadingMore: true);
    try {
      final next = await _fetch(state.page + 1);
      if (gen != _generation || !mounted) return;
      final seen = state.items.map((e) => e.id).toSet();
      state = state.copyWith(
        items: [
          ...state.items,
          ...next.items.where((e) => !seen.contains(e.id))
        ],
        loadingMore: false,
        hasMore: next.hasMore,
        page: state.page + 1,
      );
    } catch (_) {
      if (mounted) state = state.copyWith(loadingMore: false, hasMore: false);
    }
  }
}

final newsFeedProvider = StateNotifierProvider.autoDispose
    .family<NewsFeedController, NewsFeedState, NewsFeedQuery>(
  (ref, query) => NewsFeedController(ref.watch(newsRepositoryProvider), query),
);

final newsFeaturedProvider = FutureProvider.autoDispose<List<NewsItem>>(
  (ref) => ref.watch(newsRepositoryProvider).featured(),
);

final newsPressProvider = FutureProvider.autoDispose.family<PressFeed, String>(
  (ref, q) => ref.watch(newsRepositoryProvider).press(q: q),
);

final myNewsProvider = FutureProvider.autoDispose<List<NewsItem>>(
  (ref) => ref.watch(newsRepositoryProvider).mine(),
);

final shareableTripsProvider =
    FutureProvider.autoDispose<List<NewsAttachedTrip>>(
  (ref) => ref.watch(newsRepositoryProvider).shareableTrips(),
);
