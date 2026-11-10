import '../../core/api/json.dart';

enum NewsAuthorType { editorial, user, partner }

NewsAuthorType _authorTypeOf(Object? raw) => switch ('$raw'.toUpperCase()) {
      'USER' => NewsAuthorType.user,
      'PARTNER' => NewsAuthorType.partner,
      _ => NewsAuthorType.editorial,
    };

/// Same five categories as the web editor / filter tabs.
const newsCategories = [
  'Điểm đến',
  'Ẩm thực',
  'Mẹo du lịch',
  'Sự kiện',
  'Cảm hứng'
];

class NewsAuthor {
  const NewsAuthor({required this.type, required this.name, this.avatarUrl});

  final NewsAuthorType type;
  final String name;
  final String? avatarUrl;

  String get kindLabel => switch (type) {
        NewsAuthorType.editorial => 'VivuGo biên soạn',
        NewsAuthorType.user => 'Cộng đồng',
        NewsAuthorType.partner => 'Đối tác',
      };
}

class NewsListing {
  const NewsListing(
      {required this.kind, required this.slug, required this.name, this.city});

  factory NewsListing.fromJson(Map<String, dynamic> json) => NewsListing(
        kind: str(json['kind']),
        slug: str(json['slug']),
        name: str(json['name']),
        city: strOrNull(json['city']),
      );

  /// `ACCOMMODATION` or `RESTAURANT`.
  final String kind;
  final String slug;
  final String name;
  final String? city;

  bool get isRestaurant => kind == 'RESTAURANT';
}

class NewsAttachedTrip {
  const NewsAttachedTrip({
    required this.id,
    required this.title,
    this.destinationSummary,
    this.ownerName,
    this.likeCount = 0,
    this.useCount = 0,
  });

  factory NewsAttachedTrip.fromJson(Map<String, dynamic> json) =>
      NewsAttachedTrip(
        id: str(json['id']),
        title: str(json['title']),
        destinationSummary: strOrNull(json['destinationSummary']),
        ownerName: strOrNull(json['ownerName']),
        likeCount: intOrNull(json['likeCount']) ?? 0,
        useCount: intOrNull(json['useCount']) ?? 0,
      );

  final String id;
  final String title;
  final String? destinationSummary;
  final String? ownerName;
  final int likeCount;
  final int useCount;
}

class NewsItem {
  const NewsItem({
    required this.id,
    required this.title,
    required this.excerpt,
    required this.content,
    required this.category,
    required this.author,
    this.image,
    this.destination,
    this.readTime,
    this.isFeatured = false,
    this.viewCount = 0,
    this.likeCount = 0,
    this.liked = false,
    this.status = 'PUBLISHED',
    this.moderationNote,
    this.listing,
    this.attachedTrips = const [],
    this.publishedAt,
    this.createdAt,
  });

  factory NewsItem.fromJson(Map<String, dynamic> json) {
    final authorMap = asMap(json['author']);
    final type = _authorTypeOf(authorMap['type'] ?? json['authorType']);
    final listing = asMap(json['listing']);
    return NewsItem(
      id: intOrNull(json['id']) ?? 0,
      title: str(json['title']),
      excerpt: str(json['excerpt']),
      content: json['content'] is String ? (json['content'] as String) : '',
      image: strOrNull(json['image']),
      category: strOrNull(json['category']) ?? 'Cảm hứng',
      destination: strOrNull(json['destination']),
      readTime: strOrNull(json['readTime']),
      isFeatured: boolOr(json['isFeatured']),
      author: NewsAuthor(
        type: type,
        name: strOrNull(authorMap['name']) ??
            strOrNull(json['authorName']) ??
            'VivuGo',
        avatarUrl: strOrNull(authorMap['avatarUrl']),
      ),
      viewCount: intOrNull(json['viewCount']) ?? 0,
      likeCount: intOrNull(json['likeCount']) ?? 0,
      liked: boolOr(json['liked']),
      status: strOrNull(json['status']) ?? 'PUBLISHED',
      moderationNote: strOrNull(json['moderationNote']),
      listing: listing.isEmpty ? null : NewsListing.fromJson(listing),
      attachedTrips: asMapList(json['attachedTrips'])
          .map(NewsAttachedTrip.fromJson)
          .toList(),
      publishedAt: dateOrNull(json['publishedAt']),
      createdAt: dateOrNull(json['createdAt']),
    );
  }

  final int id;
  final String title;
  final String excerpt;
  final String content;
  final String? image;
  final String category;
  final String? destination;
  final String? readTime;
  final bool isFeatured;
  final NewsAuthor author;
  final int viewCount;
  final int likeCount;
  final bool liked;
  final String status;
  final String? moderationNote;
  final NewsListing? listing;
  final List<NewsAttachedTrip> attachedTrips;
  final DateTime? publishedAt;
  final DateTime? createdAt;

  bool get isPublished => status == 'PUBLISHED';

  /// Date shown to readers: publication date when known.
  DateTime? get displayDate => publishedAt ?? createdAt;

  NewsItem copyWith({bool? liked, int? likeCount, int? viewCount}) => NewsItem(
        id: id,
        title: title,
        excerpt: excerpt,
        content: content,
        image: image,
        category: category,
        destination: destination,
        readTime: readTime,
        isFeatured: isFeatured,
        author: author,
        viewCount: viewCount ?? this.viewCount,
        likeCount: likeCount ?? this.likeCount,
        liked: liked ?? this.liked,
        status: status,
        moderationNote: moderationNote,
        listing: listing,
        attachedTrips: attachedTrips,
        publishedAt: publishedAt,
        createdAt: createdAt,
      );
}

class NewsPage {
  const NewsPage(
      {required this.items, required this.page, required this.totalPages});
  final List<NewsItem> items;
  final int page;
  final int totalPages;
  bool get hasMore => page + 1 < totalPages;
}

class PressItem {
  const PressItem(
      {required this.title,
      required this.excerpt,
      required this.source,
      required this.link,
      this.image,
      this.publishedAt});

  factory PressItem.fromJson(Map<String, dynamic> json) => PressItem(
        title: str(json['title']),
        excerpt: str(json['excerpt']),
        source: str(json['source']),
        link: str(json['link']),
        image: strOrNull(json['image']),
        publishedAt: dateOrNull(json['publishedAt']),
      );

  final String title;
  final String excerpt;
  final String source;
  final String link;
  final String? image;
  final DateTime? publishedAt;
}

class PressFeed {
  const PressFeed({required this.items, required this.enabled});
  final List<PressItem> items;
  final bool enabled;
}

/// Body of `POST /news` and `PATCH /news/:id`.
class NewsDraft {
  const NewsDraft({
    required this.title,
    required this.content,
    required this.category,
    this.excerpt,
    this.image,
    this.destination,
    this.attachedTripIds = const [],
  });

  final String title;
  final String content;
  final String category;
  final String? excerpt;
  final String? image;
  final String? destination;
  final List<String> attachedTripIds;

  Map<String, dynamic> toJson() => {
        'title': title,
        'content': content,
        'category': category,
        if (excerpt != null && excerpt!.isNotEmpty) 'excerpt': excerpt,
        if (image != null && image!.isNotEmpty) 'image': image,
        if (destination != null && destination!.isNotEmpty)
          'destination': destination,
        'attachedTripIds': attachedTripIds,
      };
}
