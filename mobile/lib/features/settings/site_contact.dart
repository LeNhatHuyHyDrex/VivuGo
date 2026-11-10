import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/api/json.dart';
import '../../core/providers.dart';

/// Social link entry from `socialLinks` (backend `settings.types.ts` keys, in display order).
class SocialLink {
  const SocialLink(this.label, this.url);

  final String label;
  final String url;
}

/// Public contact block of `GET /v1/settings/website`. Empty values stay null
/// so the UI can hide them.
class SiteContact {
  const SiteContact({
    this.email,
    this.phone,
    this.address,
    this.workingHours,
    this.socials = const [],
  });

  factory SiteContact.fromJson(Map<String, dynamic> json) {
    final social = asMap(json['socialLinks']);
    final socials = <SocialLink>[];
    for (final (key, label) in const [
      ('facebook', 'Facebook'),
      ('instagram', 'Instagram'),
      ('youtube', 'YouTube'),
      ('tiktok', 'TikTok'),
      ('zalo', 'Zalo'),
    ]) {
      final url = strOrNull(social[key]);
      if (url != null) socials.add(SocialLink(label, url));
    }
    return SiteContact(
      email: strOrNull(json['contactEmail']),
      phone: strOrNull(json['contactPhone']),
      address: strOrNull(json['address']),
      workingHours: strOrNull(json['workingHours']),
      socials: socials,
    );
  }

  final String? email;
  final String? phone;
  final String? address;
  final String? workingHours;
  final List<SocialLink> socials;
}

final siteContactProvider =
    FutureProvider.autoDispose<SiteContact>((ref) async {
  final payload = await ref.watch(apiClientProvider).get('/settings/website');
  return SiteContact.fromJson(dataMap(payload));
});
