import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:http/http.dart' as http;

import '../../core/api/api_client.dart';
import '../../core/api/json.dart';
import '../../core/providers.dart';

/// `GET /v1/me`.
@immutable
class MeProfile {
  const MeProfile({
    required this.id,
    this.email,
    this.phone,
    this.displayName,
    this.avatarUrl,
    this.primaryRole,
    this.createdAt,
  });

  factory MeProfile.fromJson(Map<String, dynamic> json) => MeProfile(
        id: str(json['id']),
        email: strOrNull(json['email']),
        phone: strOrNull(json['phone']),
        displayName: strOrNull(json['displayName']),
        avatarUrl: strOrNull(json['avatarUrl']),
        primaryRole: strOrNull(json['primaryRole']),
        createdAt: dateOrNull(json['createdAt']),
      );

  final String id;
  final String? email;
  final String? phone;
  final String? displayName;
  final String? avatarUrl;
  final String? primaryRole;
  final DateTime? createdAt;
}

/// `GET /v1/me/preferences`.
@immutable
class TravelPreferences {
  const TravelPreferences({
    this.travelStyles = const [],
    this.budgetLevel,
    this.dietary = const [],
    this.preferredTransport = const [],
    this.notifyEmail = true,
    this.notifyPush = true,
  });

  factory TravelPreferences.fromJson(Map<String, dynamic> json) =>
      TravelPreferences(
        travelStyles: asStringList(json['travelStyles']),
        budgetLevel: strOrNull(json['budgetLevel']),
        dietary: asStringList(json['dietary']),
        preferredTransport: asStringList(json['preferredTransport']),
        notifyEmail: boolOr(json['notifyEmail'], true),
        notifyPush: boolOr(json['notifyPush'], true),
      );

  final List<String> travelStyles;
  final String? budgetLevel;
  final List<String> dietary;
  final List<String> preferredTransport;
  final bool notifyEmail;
  final bool notifyPush;

  bool get isEmpty =>
      travelStyles.isEmpty &&
      budgetLevel == null &&
      dietary.isEmpty &&
      preferredTransport.isEmpty;
}

/// Saved-item reference (`GET /v1/me/favorites`).
@immutable
class FavoriteRef {
  const FavoriteRef(
      {required this.entityType, required this.entityId, this.createdAt});
  final String entityType;
  final String entityId;
  final DateTime? createdAt;
}

/// Raised for client-side upload problems (size, Cloudinary failure).
class UploadException implements Exception {
  UploadException(this.message);
  final String message;
  @override
  String toString() => message;
}

class ProfileRepository {
  ProfileRepository(this._api, [http.Client? uploadClient])
      : _upload = uploadClient ?? http.Client();

  final ApiClient _api;
  final http.Client _upload;

  Future<MeProfile> me() async =>
      MeProfile.fromJson(dataMap(await _api.get('/me')));

  Future<MeProfile> updateProfile(
      {String? displayName, String? avatarUrl}) async {
    final body = <String, dynamic>{
      if (displayName != null) 'display_name': displayName,
      if (avatarUrl != null) 'avatar_url': avatarUrl,
    };
    return MeProfile.fromJson(dataMap(await _api.patch('/me', body)));
  }

  Future<TravelPreferences> preferences() async =>
      TravelPreferences.fromJson(dataMap(await _api.get('/me/preferences')));

  Future<TravelPreferences> savePreferences({
    required List<String> travelStyles,
    required String? budgetLevel,
    required List<String> dietary,
    required List<String> preferredTransport,
  }) async {
    final payload = await _api.patch('/me/preferences', {
      'travel_styles': travelStyles,
      'budget_level': budgetLevel,
      'dietary': dietary,
      'preferred_transport': preferredTransport,
    });
    return TravelPreferences.fromJson(dataMap(payload));
  }

  Future<List<FavoriteRef>> favorites() async =>
      dataList(await _api.get('/me/favorites'))
          .map((row) => FavoriteRef(
                entityType: str(row['entityType']),
                entityId: str(row['entityId']),
                createdAt: dateOrNull(row['createdAt']),
              ))
          .where((f) => f.entityId.isNotEmpty)
          .toList();

  Future<void> removeFavorite(FavoriteRef ref) =>
      _api.delete('/me/favorites/${ref.entityType}/${ref.entityId}');

  /// Mirrors web `profileService.uploadImage`: sign -> Cloudinary -> confirm,
  /// then returns the confirmed URL (caller saves it with [updateProfile]).
  Future<String> uploadAvatar(Uint8List bytes,
          {String filename = 'avatar.jpg'}) =>
      uploadImage(bytes, ownerType: 'AVATAR', filename: filename);

  /// Signed Cloudinary upload (`/media/sign` → Cloudinary → `/media/confirm`).
  /// [ownerType] is `AVATAR` (profile photo) or `UPLOAD` (e.g. a news cover).
  Future<String> uploadImage(Uint8List bytes,
      {String ownerType = 'UPLOAD', String filename = 'image.jpg'}) async {
    final sign = dataMap(await _api.post(
        '/media/sign', {'owner_type': ownerType, 'resource_type': 'image'}));
    final ownerId = str(sign['ownerId']);
    if (ownerId.isEmpty) {
      throw UploadException('Backend chưa cấp mã chủ sở hữu ảnh đại diện.');
    }
    final maxBytes = intOrNull(sign['maxBytes']);
    if (maxBytes != null && bytes.length > maxBytes) {
      throw UploadException(
          'Ảnh quá lớn (tối đa ${(maxBytes / 1048576).toStringAsFixed(0)} MB).');
    }

    final request =
        http.MultipartRequest('POST', Uri.parse(str(sign['uploadUrl'])))
          ..fields['api_key'] = str(sign['apiKey'])
          ..fields['timestamp'] = str(sign['timestamp'])
          ..fields['signature'] = str(sign['signature'])
          ..fields['folder'] = str(sign['folder']);
    final preset = strOrNull(sign['uploadPreset']);
    if (preset != null) request.fields['upload_preset'] = preset;
    request.files
        .add(http.MultipartFile.fromBytes('file', bytes, filename: filename));

    final http.Response response;
    try {
      response = await http.Response.fromStream(
          await _upload.send(request).timeout(const Duration(seconds: 60)));
    } catch (_) {
      throw UploadException('Không thể tải ảnh lên. Kiểm tra kết nối mạng.');
    }
    if (response.statusCode < 200 || response.statusCode >= 300) {
      throw UploadException('Cloudinary không thể nhận ảnh đại diện.');
    }
    final meta = asMap(jsonDecode(response.body));
    final publicId = str(meta['public_id']);
    final secureUrl = str(meta['secure_url']);
    if (publicId.isEmpty || secureUrl.isEmpty) {
      throw UploadException('Cloudinary trả về metadata ảnh không hợp lệ.');
    }

    final confirmed = dataMap(await _api.post('/media/confirm', {
      'owner_type': ownerType,
      'owner_id': ownerId,
      'public_id': publicId,
      'secure_url': secureUrl,
      'resource_type': strOrNull(meta['resource_type']) ?? 'image',
      if (strOrNull(meta['format']) != null) 'format': str(meta['format']),
      if (intOrNull(meta['width']) != null) 'width': intOrNull(meta['width']),
      if (intOrNull(meta['height']) != null)
        'height': intOrNull(meta['height']),
      if (intOrNull(meta['bytes']) != null) 'bytes': intOrNull(meta['bytes']),
    }));
    final url = strOrNull(confirmed['url']);
    if (url == null) {
      throw UploadException('Backend chưa xác nhận ảnh đại diện.');
    }
    return url;
  }
}

final profileRepositoryProvider = Provider<ProfileRepository>(
    (ref) => ProfileRepository(ref.watch(apiClientProvider)));

/// Signed-in user's profile; refreshed with `ref.invalidate(meProfileProvider)`.
final meProfileProvider = FutureProvider.autoDispose<MeProfile>((ref) {
  if (!ref.watch(sessionProvider).isAuthenticated) {
    throw ApiException(401, message: 'Bạn chưa đăng nhập.');
  }
  return ref.watch(profileRepositoryProvider).me();
});

final preferencesProvider =
    FutureProvider.autoDispose<TravelPreferences>((ref) {
  if (!ref.watch(sessionProvider).isAuthenticated) {
    throw ApiException(401, message: 'Bạn chưa đăng nhập.');
  }
  return ref.watch(profileRepositoryProvider).preferences();
});
