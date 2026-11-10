import '../../core/api/json.dart';

class TripStop {
  const TripStop({
    required this.id,
    required this.kind,
    required this.title,
    required this.date,
    this.startTime,
    this.endTime,
    this.note,
    this.costMinor,
    this.imageUrl,
    this.address,
    this.slug,
    this.rating,
  });

  factory TripStop.fromJson(Map<String, dynamic> j) => TripStop(
        id: str(j['id']),
        kind: str(j['kind']),
        title: str(j['title']),
        date: str(j['date']),
        startTime: strOrNull(j['startTime']),
        endTime: strOrNull(j['endTime']),
        note: strOrNull(j['note']),
        costMinor: numOrNull(j['estimatedCostMinor']),
        imageUrl: strOrNull(j['imageUrl']),
        address: strOrNull(j['address']),
        slug: strOrNull(j['slug']),
        rating: numOrNull(j['rating']),
      );

  final String id;
  final String kind;
  final String title;
  final String date;
  final String? startTime;
  final String? endTime;
  final String? note;
  final double? costMinor;
  final String? imageUrl;
  final String? address;
  final String? slug;
  final double? rating;

  String get kindLabel => switch (kind) {
        'PLACE' => 'Tham quan',
        'RESTAURANT' => 'Ăn uống',
        'ACCOMMODATION' => 'Lưu trú',
        'ACTIVITY' => 'Hoạt động',
        'TRANSPORT' => 'Di chuyển',
        'NOTE' => 'Ghi chú',
        _ => kind,
      };

  /// Only catalog-backed kinds can open a detail page.
  bool get canOpen =>
      slug != null &&
      (kind == 'PLACE' || kind == 'RESTAURANT' || kind == 'ACCOMMODATION');
}

class TripDay {
  const TripDay({required this.date, required this.stops, this.theme});
  final String date;
  final String? theme;
  final List<TripStop> stops;
}

/// Backend `Trip` (community/sample view).
class SharedTrip {
  const SharedTrip({
    required this.id,
    required this.ownerId,
    required this.title,
    required this.destination,
    required this.status,
    required this.visibility,
    required this.moderation,
    required this.items,
    required this.dayThemes,
    this.travelers,
    this.budgetMinor,
    this.startDate,
    this.endDate,
  });

  factory SharedTrip.fromJson(Map<String, dynamic> j) => SharedTrip(
        id: str(j['id']),
        ownerId: str(j['ownerId']),
        title: strOrNull(j['title']) ?? 'Chuyến đi',
        destination: str(j['destination']),
        status: str(j['status']),
        visibility: strOrNull(j['visibility']) ?? 'PRIVATE',
        moderation: strOrNull(j['moderation']) ?? 'NONE',
        items: asMapList(j['items']).map(TripStop.fromJson).toList(),
        dayThemes: {
          for (final d in asMapList(j['days']))
            if (str(d['date']).isNotEmpty)
              str(d['date']): strOrNull(d['title']),
        },
        travelers: intOrNull(j['travelers']),
        budgetMinor: numOrNull(j['budgetMinor']),
        startDate: strOrNull(j['startDate']),
        endDate: strOrNull(j['endDate']),
      );

  final String id;
  final String ownerId;
  final String title;
  final String destination;
  final String status;
  final String visibility;
  final String moderation;
  final List<TripStop> items;
  final Map<String, String?> dayThemes;
  final int? travelers;
  final double? budgetMinor;
  final String? startDate;
  final String? endDate;

  /// First stop that has a photo (lodging preferred), like the web.
  String? get cover =>
      items
          .where((e) => e.kind == 'ACCOMMODATION' && e.imageUrl != null)
          .map((e) => e.imageUrl)
          .firstOrNull ??
      items.where((e) => e.imageUrl != null).map((e) => e.imageUrl).firstOrNull;

  /// Sum of stop totals (VND, no minor unit). 0 means unknown.
  double get totalCost => items.fold(0.0, (a, e) => a + (e.costMinor ?? 0));

  List<TripDay> get days {
    final byDate = <String, List<TripStop>>{};
    for (final s in items) {
      byDate.putIfAbsent(s.date, () => []).add(s);
    }
    for (final d in dayThemes.keys) {
      byDate.putIfAbsent(d, () => []);
    }
    final keys = byDate.keys.toList()..sort();
    return [
      for (final k in keys)
        TripDay(
          date: k,
          theme: dayThemes[k],
          stops: byDate[k]!
            ..sort(
                (a, b) => (a.startTime ?? '99').compareTo(b.startTime ?? '99')),
        ),
    ];
  }

  int get dayCount => days.length;
}

class CommunityEntry {
  const CommunityEntry({
    required this.trip,
    this.likeCount = 0,
    this.commentCount = 0,
    this.followerCount = 0,
    this.viewerLiked = false,
    this.averageRating,
    this.ratingCount = 0,
    this.viewerRating,
    this.authorName,
    this.authorAvatar,
  });

  factory CommunityEntry.fromJson(Map<String, dynamic> j) => CommunityEntry(
        trip: SharedTrip.fromJson(asMap(j['trip'])),
        likeCount: intOrNull(j['likeCount']) ?? 0,
        commentCount: intOrNull(j['commentCount']) ?? 0,
        followerCount: intOrNull(j['followerCount']) ?? 0,
        viewerLiked: boolOr(j['viewerLiked']),
        averageRating: numOrNull(j['averageRating']),
        ratingCount: intOrNull(j['ratingCount']) ?? 0,
        viewerRating: intOrNull(j['viewerRating']),
        authorName: strOrNull(j['authorName']),
        authorAvatar: strOrNull(j['authorAvatar']),
      );

  final SharedTrip trip;
  final int likeCount;
  final int commentCount;
  final int followerCount;
  final bool viewerLiked;
  final double? averageRating;
  final int ratingCount;
  final int? viewerRating;
  final String? authorName;
  final String? authorAvatar;

  CommunityEntry copyWith(
          {bool? viewerLiked, int? likeCount, int? commentCount}) =>
      CommunityEntry(
        trip: trip,
        likeCount: likeCount ?? this.likeCount,
        commentCount: commentCount ?? this.commentCount,
        followerCount: followerCount,
        viewerLiked: viewerLiked ?? this.viewerLiked,
        averageRating: averageRating,
        ratingCount: ratingCount,
        viewerRating: viewerRating,
        authorName: authorName,
        authorAvatar: authorAvatar,
      );
}

class CommunityComment {
  const CommunityComment(
      {required this.id,
      required this.body,
      this.authorName,
      this.authorAvatar,
      this.createdAt});

  factory CommunityComment.fromJson(Map<String, dynamic> j) => CommunityComment(
        id: str(j['id']),
        body: str(j['body']),
        authorName: strOrNull(j['authorName']),
        authorAvatar: strOrNull(j['authorAvatar']),
        createdAt: dateOrNull(j['createdAt']),
      );

  final String id;
  final String body;
  final String? authorName;
  final String? authorAvatar;
  final DateTime? createdAt;
}

class RatingSummary {
  const RatingSummary(
      {this.avg = 0, this.count = 0, this.distribution = const {}});

  factory RatingSummary.fromJson(Map<String, dynamic> j) {
    final d = asMap(j['distribution']);
    return RatingSummary(
      avg: numOrNull(j['avg']) ?? 0,
      count: intOrNull(j['count']) ?? 0,
      distribution: {for (var s = 1; s <= 5; s++) s: intOrNull(d['$s']) ?? 0},
    );
  }

  final double avg;
  final int count;
  final Map<int, int> distribution;
}

class ReviewAuthor {
  const ReviewAuthor({this.id, this.displayName, this.avatarUrl});
  factory ReviewAuthor.fromJson(Map<String, dynamic> j) => ReviewAuthor(
      id: strOrNull(j['id']),
      displayName: strOrNull(j['displayName']),
      avatarUrl: strOrNull(j['avatarUrl']));
  final String? id;
  final String? displayName;
  final String? avatarUrl;
}

class StayReview {
  const StayReview({
    required this.id,
    required this.rating,
    required this.author,
    this.title,
    this.body,
    this.isVerifiedStay = false,
    this.accommodationName,
    this.accommodationSlug,
    this.createdAt,
  });

  factory StayReview.fromJson(Map<String, dynamic> j) => StayReview(
        id: str(j['id']),
        rating: intOrNull(j['rating']) ?? 0,
        author: ReviewAuthor.fromJson(asMap(j['author'])),
        title: strOrNull(j['title']),
        body: strOrNull(j['body']),
        isVerifiedStay: boolOr(j['isVerifiedStay']),
        accommodationName: strOrNull(j['accommodationName']),
        accommodationSlug: strOrNull(j['accommodationSlug']),
        createdAt: dateOrNull(j['createdAt']),
      );

  final String id;
  final int rating;
  final ReviewAuthor author;
  final String? title;
  final String? body;
  final bool isVerifiedStay;
  final String? accommodationName;
  final String? accommodationSlug;
  final DateTime? createdAt;
}

class StayReviews {
  const StayReviews({required this.items, required this.summary});
  final List<StayReview> items;
  final RatingSummary summary;
}

class ExistingReview {
  const ExistingReview(
      {required this.id,
      required this.rating,
      this.title,
      this.body,
      this.status});
  factory ExistingReview.fromJson(Map<String, dynamic> j) => ExistingReview(
        id: str(j['id']),
        rating: intOrNull(j['rating']) ?? 0,
        title: strOrNull(j['title']),
        body: strOrNull(j['body']),
        status: strOrNull(j['status']),
      );
  final String id;
  final int rating;
  final String? title;
  final String? body;
  final String? status;
}

class ReviewEligibility {
  const ReviewEligibility({
    required this.bookingId,
    required this.bookingCode,
    required this.canReview,
    this.accommodationName,
    this.checkOutDate,
    this.reason,
    this.existing,
  });

  factory ReviewEligibility.fromJson(Map<String, dynamic> j) {
    final ex = asMap(j['existingReview']);
    return ReviewEligibility(
      bookingId: str(j['bookingId']),
      bookingCode: str(j['bookingCode']),
      canReview: boolOr(j['canReview']),
      accommodationName: strOrNull(j['accommodationName']),
      checkOutDate: dateOrNull(j['checkOutDate']),
      reason: strOrNull(j['reason']),
      existing: ex.isEmpty ? null : ExistingReview.fromJson(ex),
    );
  }

  final String bookingId;
  final String bookingCode;
  final bool canReview;
  final String? accommodationName;
  final DateTime? checkOutDate;
  final String? reason;
  final ExistingReview? existing;
}

class SiteFeedback {
  const SiteFeedback(
      {required this.id,
      required this.rating,
      required this.body,
      required this.status,
      required this.author,
      this.updatedAt});

  factory SiteFeedback.fromJson(Map<String, dynamic> j) => SiteFeedback(
        id: str(j['id']),
        rating: intOrNull(j['rating']) ?? 0,
        body: str(j['body']),
        status: str(j['status']),
        author: ReviewAuthor.fromJson(asMap(j['author'])),
        updatedAt: dateOrNull(j['updatedAt']),
      );

  final String id;
  final int rating;
  final String body;
  final String status;
  final ReviewAuthor author;
  final DateTime? updatedAt;
}

class SiteFeedbackList {
  const SiteFeedbackList({required this.items, required this.summary});
  final List<SiteFeedback> items;
  final RatingSummary summary;
}
