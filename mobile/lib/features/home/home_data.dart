import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/api/json.dart';
import '../../core/providers.dart';

/// Admin-managed public settings (`GET /v1/settings/website`). Defaults mirror
/// web `DEFAULT_SITE_SETTINGS`, so the hero reads well if the call fails.
@immutable
class SiteSettings {
  const SiteSettings({
    this.heroTitle = 'Khám phá điểm đến\nTuyệt vời & Tận hưởng',
    this.heroSubtitle =
        'Lên kế hoạch cho chuyến đi mơ ước của bạn tại Đà Nẵng, Huế, Quảng Nam với sự trợ giúp hoàn hảo từ trí tuệ nhân tạo.',
    this.logoUrl,
    this.announcementEnabled = false,
    this.announcementText = '',
    this.announcementLink = '',
    this.announcementLabel = '',
    this.announcementTone = 'info',
  });

  final String? logoUrl;
  final String heroTitle;
  final String heroSubtitle;
  final bool announcementEnabled;
  final String announcementText;
  final String announcementLink;
  final String announcementLabel;
  final String announcementTone;

  bool get hasAnnouncement =>
      announcementEnabled && announcementText.isNotEmpty;

  factory SiteSettings.fromJson(Map<String, dynamic> json) {
    const d = SiteSettings();
    final a = asMap(json['announcement']);
    return SiteSettings(
      logoUrl: strOrNull(json['logoUrl']),
      heroTitle: strOrNull(json['heroTitle']) ?? d.heroTitle,
      heroSubtitle: (strOrNull(json['heroSubtitle']) ?? d.heroSubtitle)
          .replaceAll(RegExp(r'\s*\n\s*'), ' '),
      announcementEnabled: boolOr(a['enabled']),
      announcementText: str(a['text']),
      announcementLink: str(a['linkUrl']),
      announcementLabel: str(a['linkLabel']),
      announcementTone: strOrNull(a['tone']) ?? 'info',
    );
  }
}

/// Never errors: falls back to defaults so Home always renders.
final siteSettingsProvider =
    FutureProvider.autoDispose<SiteSettings>((ref) async {
  try {
    final payload = await ref.watch(apiClientProvider).get('/settings/website');
    return SiteSettings.fromJson(dataMap(payload));
  } catch (_) {
    return const SiteSettings();
  }
});

/// A published website review (`GET /v1/feedback`).
@immutable
class Testimonial {
  const Testimonial(
      {required this.id,
      required this.name,
      required this.body,
      required this.rating,
      this.avatarUrl});
  final String id;
  final String name;
  final String body;
  final int rating;
  final String? avatarUrl;

  static Testimonial? tryParse(Map<String, dynamic> json) {
    final body = str(json['body']);
    final id = str(json['id']);
    if (body.isEmpty || id.isEmpty) return null;
    final author = asMap(json['author']);
    return Testimonial(
      id: id,
      name: strOrNull(author['displayName']) ?? 'Khách hàng VivuGo',
      body: body,
      rating: (intOrNull(json['rating']) ?? 0).clamp(0, 5),
      avatarUrl: strOrNull(author['avatarUrl']),
    );
  }
}

/// Empty on failure: the section is simply hidden (no invented quotes).
final testimonialsProvider =
    FutureProvider.autoDispose<List<Testimonial>>((ref) async {
  try {
    final payload = await ref
        .watch(apiClientProvider)
        .get('/feedback', query: {'limit': '20'});
    // Envelope: {data: {data: [...], summary: {...}}}
    return asMapList(asMap(payload['data'])['data'])
        .map(Testimonial.tryParse)
        .whereType<Testimonial>()
        .toList();
  } catch (_) {
    return const [];
  }
});
