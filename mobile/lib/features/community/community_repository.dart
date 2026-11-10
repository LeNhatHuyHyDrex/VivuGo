import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/api/api_client.dart';
import '../../core/api/json.dart';
import '../../core/providers.dart';
import 'community_models.dart';

class CommunityRepository {
  CommunityRepository(this._api);
  final ApiClient _api;

  Map<String, String> _viewer(String? id) =>
      {'viewerId': (id == null || id.isEmpty) ? 'guest' : id};

  Future<List<CommunityEntry>> feed(String? viewerId) async =>
      dataList(await _api.get('/community/feed', query: _viewer(viewerId)))
          .map(CommunityEntry.fromJson)
          .toList();

  Future<CommunityEntry> detail(String tripId, String? viewerId) async =>
      CommunityEntry.fromJson(dataMap(
          await _api.get('/community/$tripId', query: _viewer(viewerId))));

  Future<CommunityEntry> toggleLike(String tripId) async =>
      CommunityEntry.fromJson(
          dataMap(await _api.post('/community/$tripId/like')));

  Future<CommunityEntry> rate(String tripId, int score) async =>
      CommunityEntry.fromJson(dataMap(
          await _api.post('/community/$tripId/rate', {'score': score})));

  Future<List<CommunityComment>> comments(
          String tripId, String? viewerId) async =>
      dataList(await _api.get('/community/$tripId/comments',
              query: _viewer(viewerId)))
          .map(CommunityComment.fromJson)
          .toList();

  Future<CommunityComment> addComment(String tripId, String body) async =>
      CommunityComment.fromJson(dataMap(
          await _api.post('/community/$tripId/comments', {'body': body})));

  Future<void> reportTrip(String tripId, String reason) async {
    await _api.post('/community/reports',
        {'target': 'TRIP', 'targetId': tripId, 'reason': reason});
  }

  /// Copies a shared trip into the caller's own trips; returns the new id.
  Future<String> derive(String tripId) async =>
      str(dataMap(await _api.post('/trips/$tripId/derive'))['id']);

  Future<List<SharedTrip>> myTrips() async => dataList(await _api.get('/trips'))
      .map(SharedTrip.fromJson)
      .where((t) => t.status != 'ARCHIVED' && t.items.isNotEmpty)
      .toList();

  Future<void> publish(String tripId) async {
    await _api.post('/trips/$tripId/publish', {'visibility': 'PUBLIC'});
  }

  Future<List<SharedTrip>> sampleTrips() async {
    final payload = await _api.get('/sample-trips');
    return asMapList(dataMap(payload)['data'])
        .map(SharedTrip.fromJson)
        .toList();
  }

  Future<StayReviews> recentStayReviews({int limit = 30}) async {
    final data =
        dataMap(await _api.get('/reviews/recent', query: {'limit': '$limit'}));
    return StayReviews(
      items: asMapList(data['data']).map(StayReview.fromJson).toList(),
      summary: RatingSummary.fromJson(asMap(data['summary'])),
    );
  }

  Future<List<ReviewEligibility>> eligibility() async =>
      dataList(await _api.get('/me/reviews/eligibility'))
          .map(ReviewEligibility.fromJson)
          .toList();

  Future<void> createStayReview(
      {required String bookingId,
      required int rating,
      String? title,
      String? body}) async {
    await _api.post('/reviews', {
      'booking_id': bookingId,
      'rating': rating,
      if (title != null && title.isNotEmpty) 'title': title,
      if (body != null && body.isNotEmpty) 'body': body,
    });
  }

  Future<void> updateStayReview(String id,
      {required int rating, String? title, String? body}) async {
    await _api.patch('/reviews/$id',
        {'rating': rating, 'title': title ?? '', 'body': body ?? ''});
  }

  Future<SiteFeedbackList> siteFeedback({int limit = 30}) async {
    final data =
        dataMap(await _api.get('/feedback', query: {'limit': '$limit'}));
    return SiteFeedbackList(
      items: asMapList(data['data']).map(SiteFeedback.fromJson).toList(),
      summary: RatingSummary.fromJson(asMap(data['summary'])),
    );
  }

  Future<SiteFeedback?> myFeedback() async {
    final data = dataMap(await _api.get('/me/feedback'));
    return data.isEmpty ? null : SiteFeedback.fromJson(data);
  }

  Future<SiteFeedback> submitFeedback(int rating, String body) async =>
      SiteFeedback.fromJson(dataMap(
          await _api.post('/feedback', {'rating': rating, 'body': body})));
}

final communityRepositoryProvider = Provider<CommunityRepository>(
    (ref) => CommunityRepository(ref.watch(apiClientProvider)));

/// Backend user id of the signed-in viewer (null for guests).
final viewerIdProvider = Provider<String?>((ref) => ref.watch(
    sessionProvider.select((s) => s.isAuthenticated ? s.profile?.id : null)));

final communityFeedProvider =
    FutureProvider.autoDispose<List<CommunityEntry>>((ref) {
  final viewer = ref.watch(viewerIdProvider);
  return ref.watch(communityRepositoryProvider).feed(viewer);
});

final communityDetailProvider =
    FutureProvider.autoDispose.family<CommunityEntry, String>((ref, id) {
  final viewer = ref.watch(viewerIdProvider);
  return ref.watch(communityRepositoryProvider).detail(id, viewer);
});

final myShareableTripsProvider =
    FutureProvider.autoDispose<List<SharedTrip>>((ref) {
  if (ref.watch(viewerIdProvider) == null) return const [];
  return ref.watch(communityRepositoryProvider).myTrips();
});

final stayReviewsProvider = FutureProvider.autoDispose<StayReviews>(
    (ref) => ref.watch(communityRepositoryProvider).recentStayReviews());

final eligibilityProvider =
    FutureProvider.autoDispose<List<ReviewEligibility>>((ref) {
  if (ref.watch(viewerIdProvider) == null) return const [];
  return ref.watch(communityRepositoryProvider).eligibility();
});

final siteFeedbackProvider = FutureProvider.autoDispose<SiteFeedbackList>(
    (ref) => ref.watch(communityRepositoryProvider).siteFeedback());

final myFeedbackProvider = FutureProvider.autoDispose<SiteFeedback?>((ref) {
  if (ref.watch(viewerIdProvider) == null) return null;
  return ref.watch(communityRepositoryProvider).myFeedback();
});

final sampleTripsProvider = FutureProvider.autoDispose<List<SharedTrip>>(
    (ref) => ref.watch(communityRepositoryProvider).sampleTrips());
