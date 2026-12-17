import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/api/api_client.dart';
import '../../core/api/json.dart';
import '../../core/providers.dart';
import '../../core/widgets/states.dart' show errorMessage;
import '../../data/catalog.dart';

/// Stay reviews (backend `reviews/review.controller.ts`, web `communityService`).
/// Only verified stays can be reviewed: eligibility comes from completed bookings.

@immutable
class StayReview {
  const StayReview({
    required this.id,
    required this.rating,
    this.title,
    this.body,
    this.status = 'PUBLISHED',
    this.verifiedStay = false,
    this.authorName,
    this.authorAvatar,
    this.createdAt,
  });

  final String id;
  final int rating;
  final String? title;
  final String? body;
  final String status;
  final bool verifiedStay;
  final String? authorName;
  final String? authorAvatar;
  final DateTime? createdAt;

  factory StayReview.fromJson(Map<String, dynamic> json) {
    final author = asMap(json['author']);
    return StayReview(
      id: str(json['id']),
      rating: (intOrNull(json['rating']) ?? 0).clamp(0, 5),
      title: strOrNull(json['title']),
      body: strOrNull(json['body']),
      status: str(json['status']),
      verifiedStay: boolOr(json['isVerifiedStay']),
      authorName: strOrNull(author['displayName']),
      authorAvatar: strOrNull(author['avatarUrl']),
      createdAt: dateOrNull(json['createdAt']),
    );
  }
}

/// Item a review points at (`GET /reviews/me` → `target`).
@immutable
class ReviewTarget {
  const ReviewTarget(
      {required this.type,
      required this.id,
      required this.name,
      this.slug,
      this.route});
  final CatalogType? type;
  final String id;
  final String name;
  final String? slug;

  /// Screen to open when the rating is not about a catalog item.
  final String? route;
}

@immutable
class MyReview {
  const MyReview({required this.review, this.target});
  final StayReview review;
  final ReviewTarget? target;

  factory MyReview.fromJson(Map<String, dynamic> json) {
    final t = asMap(json['target']);
    return MyReview(
      review: StayReview.fromJson(json),
      target: t.isEmpty
          ? null
          : ReviewTarget(
              type: CatalogType.fromApi(t['type']),
              id: str(t['id']),
              name: strOrNull(t['name']) ?? 'Địa điểm',
              slug: strOrNull(t['slug'])),
    );
  }
}

/// Vietnamese message for review submit failures (409 duplicate, 403 own property, 404 unknown).
String reviewErrorText(Object error) {
  if (error is ApiException) {
    switch (error.statusCode) {
      case 409:
        return 'Bạn đã đánh giá nơi này rồi.';
      case 403:
        return 'Bạn không thể đánh giá chỗ của chính mình.';
      case 404:
        return 'Không tìm thấy nơi cần đánh giá. Có thể nó đã bị gỡ.';
      case 401:
        return 'Phiên đăng nhập đã hết. Hãy đăng nhập lại.';
    }
  }
  return errorMessage(error);
}

@immutable
class StayReviews {
  const StayReviews({required this.items, this.avg, this.count = 0});
  final List<StayReview> items;
  final double? avg;
  final int count;
}

@immutable
class ReviewEligibility {
  const ReviewEligibility({
    required this.bookingId,
    required this.bookingCode,
    required this.accommodationId,
    required this.canReview,
    this.reason,
    this.existing,
  });

  final String bookingId;
  final String bookingCode;
  final String accommodationId;
  final bool canReview;
  final String? reason;
  final StayReview? existing;

  factory ReviewEligibility.fromJson(Map<String, dynamic> json) {
    final existing = asMap(json['existingReview']);
    return ReviewEligibility(
      bookingId: str(json['bookingId']),
      bookingCode: str(json['bookingCode']),
      accommodationId: str(json['accommodationId']),
      canReview: boolOr(json['canReview']),
      reason: strOrNull(json['reason']),
      existing: existing.isEmpty ? null : StayReview.fromJson(existing),
    );
  }
}

class DetailRepository {
  DetailRepository(this._api);
  final ApiClient _api;

  /// `GET /reviews?target_type=&target_id=` → `{data, summary:{avg,count}, meta}` (top level, not nested).
  Future<StayReviews> targetReviews(CatalogType type, String targetId) async {
    final payload = await _api.get('/reviews',
        query: {'target_type': type.api, 'target_id': targetId, 'limit': '20'});
    final summary = asMap(payload['summary']);
    final count = intOrNull(summary['count']) ?? 0;
    return StayReviews(
      items: asMapList(payload['data'])
          .map(StayReview.fromJson)
          .where((r) => r.id.isNotEmpty)
          .toList(),
      count: count,
      avg: count > 0 ? numOrNull(summary['avg']) : null,
    );
  }

  /// New review for a place / restaurant / stay (`POST /reviews` with target). Lands as PENDING.
  Future<StayReview> createForTarget(CatalogType type, String targetId,
      {required int rating, String? title, String? body}) async {
    final payload = await _api.post('/reviews', {
      'target_type': type.api,
      'target_id': targetId,
      'rating': rating,
      if (title != null && title.isNotEmpty) 'title': title,
      if (body != null && body.isNotEmpty) 'body': body,
    });
    return StayReview.fromJson(dataMap(payload));
  }

  /// `GET /reviews/me` → the caller's reviews in any status, each with its target.
  Future<List<MyReview>> myReviews() async {
    final results = await Future.wait([
      _api.get('/reviews/me'),
      _api.get('/me/feedback'),
      _api.get('/community/my-ratings'),
    ]);
    final site = dataMap(results[1]);
    final all = [
      ...dataList(results[0]).map(MyReview.fromJson),
      if (site.isNotEmpty)
        MyReview(
            review: StayReview.fromJson(site),
            target: const ReviewTarget(
                type: null,
                id: 'site',
                name: 'Trang web VivuGo',
                route: '/community?tab=2')),
      for (final trip in dataList(results[2]))
        MyReview(
            review: StayReview(
                id: str(trip['tripId']),
                rating: (intOrNull(trip['score']) ?? 0).clamp(0, 5),
                createdAt: dateOrNull(trip['createdAt'])),
            target: ReviewTarget(
                type: null,
                id: str(trip['tripId']),
                name: 'Chuyến đi: ${str(trip['title'])}',
                route: '/community/${str(trip['tripId'])}')),
    ].where((r) => r.review.id.isNotEmpty).toList();
    final epoch = DateTime(0);
    all.sort((a, b) =>
        (b.review.createdAt ?? epoch).compareTo(a.review.createdAt ?? epoch));
    return all;
  }

  Future<List<ReviewEligibility>> eligibility() async =>
      dataList(await _api.get('/me/reviews/eligibility'))
          .map(ReviewEligibility.fromJson)
          .toList();

  Future<StayReview> create(
      {required String bookingId,
      required int rating,
      String? title,
      String? body}) async {
    final payload = await _api.post('/reviews', {
      'booking_id': bookingId,
      'rating': rating,
      if (title != null && title.isNotEmpty) 'title': title,
      if (body != null && body.isNotEmpty) 'body': body,
    });
    return StayReview.fromJson(dataMap(payload));
  }

  Future<StayReview> update(String id,
      {required int rating, String? title, String? body}) async {
    final payload = await _api.patch('/reviews/$id',
        {'rating': rating, 'title': title ?? '', 'body': body ?? ''});
    return StayReview.fromJson(dataMap(payload));
  }
}

final detailRepositoryProvider =
    Provider((ref) => DetailRepository(ref.watch(apiClientProvider)));

final targetReviewsProvider =
    FutureProvider.autoDispose.family<StayReviews, (CatalogType, String)>(
  (ref, key) =>
      ref.watch(detailRepositoryProvider).targetReviews(key.$1, key.$2),
);

final myReviewsProvider = FutureProvider.autoDispose<List<MyReview>>((ref) {
  if (!ref.watch(sessionProvider.select((s) => s.isAuthenticated))) {
    return const <MyReview>[];
  }
  return ref.watch(detailRepositoryProvider).myReviews();
});

/// Completed bookings for this accommodation (empty when signed out).
final reviewEligibilityProvider = FutureProvider.autoDispose
    .family<List<ReviewEligibility>, String>((ref, accommodationId) async {
  if (!ref.watch(sessionProvider.select((s) => s.isAuthenticated))) {
    return const [];
  }
  final all = await ref.watch(detailRepositoryProvider).eligibility();
  return all.where((e) => e.accommodationId == accommodationId).toList();
});

/// Fields of the catalog detail payload not modelled by [CatalogItem].
extension CatalogDetailExtras on CatalogItem {
  Map<String, dynamic> get _source => asMap(asMap(raw['provenance'])['source']);

  /// Backend `openingHours: {summary, weekly: {mon: '…'}}` — only provider data.
  String? get hoursSummary => strOrNull(asMap(raw['openingHours'])['summary']);

  List<(String, String)> get weeklyHours {
    final weekly = asMap(asMap(raw['openingHours'])['weekly']);
    const days = {
      'mon': 'Thứ 2',
      'tue': 'Thứ 3',
      'wed': 'Thứ 4',
      'thu': 'Thứ 5',
      'fri': 'Thứ 6',
      'sat': 'Thứ 7',
      'sun': 'Chủ nhật'
    };
    final out = [
      for (final e in days.entries)
        if (strOrNull(weekly[e.key]) != null) (e.value, str(weekly[e.key]))
    ];
    if (out.isEmpty && openingHours.isNotEmpty) {
      return [for (final line in openingHours) ('', line)];
    }
    return out;
  }

  List<(String, String)> get policies => asMapList(raw['policies'])
      .where((p) => strOrNull(p['value']) != null)
      .map((p) => (strOrNull(p['label']) ?? str(p['key']), str(p['value'])))
      .toList();

  String? get provider => strOrNull(_source['provider']);
  DateTime? get fetchedAt => dateOrNull(_source['fetchedAt']);
  String? get freshness => strOrNull(_source['freshness']);
  String? get ctaReason => strOrNull(asMap(raw['cta'])['reason']);

  bool get isGoogleSourced =>
      sourceKind == 'GOOGLE_PLACES' ||
      provider == 'GOOGLE_PLACES' ||
      provider == 'SERPAPI';

  /// "Nguồn: …" label for the provenance card.
  String? get sourceLabel =>
      sourceDisplayLabel(provider) ?? sourceDisplayLabel(sourceKind);

  /// Real rating only; external ratings carry their source.
  bool get hasRating => rating != null && rating! > 0;
}
