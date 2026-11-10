import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/api/api_client.dart';
import '../../core/api/json.dart';
import '../../core/providers.dart';

/// Partner application owned by the signed-in user
/// (`GET/POST /v1/me/partner-application`, backend `PartnerOnboardingService`).
class PartnerApplication {
  const PartnerApplication({
    required this.id,
    required this.businessName,
    required this.status,
    this.businessType,
    this.legalName,
    this.taxCode,
    this.contactEmail,
    this.contactPhone,
    this.city,
    this.address,
    this.website,
    this.applicationNote,
    this.submittedAt,
    this.decisionReason,
  });

  factory PartnerApplication.fromJson(Map<String, dynamic> json) =>
      PartnerApplication(
        id: str(json['id']),
        businessName: str(json['businessName']),
        status: str(json['status']),
        businessType: strOrNull(json['businessType']),
        legalName: strOrNull(json['legalName']),
        taxCode: strOrNull(json['taxCode']),
        contactEmail: strOrNull(json['contactEmail']),
        contactPhone: strOrNull(json['contactPhone']),
        city: strOrNull(json['city']),
        address: strOrNull(json['address']),
        website: strOrNull(json['website']),
        applicationNote: strOrNull(json['applicationNote']),
        submittedAt: dateOrNull(json['submittedAt']),
        decisionReason: strOrNull(json['decisionReason']),
      );

  final String id;
  final String businessName;

  /// PENDING, ACTIVE, REJECTED or SUSPENDED.
  final String status;
  final String? businessType;
  final String? legalName;
  final String? taxCode;
  final String? contactEmail;
  final String? contactPhone;
  final String? city;
  final String? address;
  final String? website;
  final String? applicationNote;
  final DateTime? submittedAt;

  /// Reviewer note on a rejection or suspension.
  final String? decisionReason;
}

/// Returns null when the user has never applied (`data: null`).
PartnerApplication? _parseApplication(Map<String, dynamic> payload) {
  final data = dataMap(payload);
  return data.isEmpty ? null : PartnerApplication.fromJson(data);
}

Future<PartnerApplication?> fetchMyPartnerApplication(ApiClient api) async =>
    _parseApplication(await api.get('/me/partner-application'));

Future<PartnerApplication?> submitPartnerApplication(
        ApiClient api, Map<String, dynamic> body) async =>
    _parseApplication(await api.post('/me/partner-application', body));

/// The signed-in user's application. Invalidate after submitting.
final myPartnerApplicationProvider =
    FutureProvider.autoDispose<PartnerApplication?>(
  (ref) => fetchMyPartnerApplication(ref.watch(apiClientProvider)),
);
