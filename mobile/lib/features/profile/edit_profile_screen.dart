import 'dart:typed_data';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:image_picker/image_picker.dart';

import '../../core/api/api_client.dart';
import '../../core/providers.dart';
import '../../core/widgets/widgets.dart';
import 'profile_repository.dart';
import 'profile_screen.dart' show ProfileAvatar;

/// Edit name + avatar (`PATCH /me` accepts `display_name`, `avatar_url`).
/// Email and phone are shown read-only because the backend does not let the
/// client change them.
class EditProfileScreen extends ConsumerStatefulWidget {
  const EditProfileScreen({super.key});

  @override
  ConsumerState<EditProfileScreen> createState() => _EditProfileScreenState();
}

class _EditProfileScreenState extends ConsumerState<EditProfileScreen> {
  final _formKey = GlobalKey<FormState>();
  final _name = TextEditingController();
  Uint8List? _pickedAvatar;
  bool _seeded = false;
  bool _saving = false;
  String? _error;

  @override
  void dispose() {
    _name.dispose();
    super.dispose();
  }

  Future<void> _pickAvatar() async {
    try {
      final file = await ImagePicker().pickImage(
        source: ImageSource.gallery,
        maxWidth: 1024,
        maxHeight: 1024,
        imageQuality: 85,
      );
      if (file == null) return;
      final bytes = await file.readAsBytes();
      if (!mounted) return;
      setState(() => _pickedAvatar = bytes);
    } catch (_) {
      if (mounted) {
        showSnack(context, 'Không thể mở thư viện ảnh.', error: true);
      }
    }
  }

  Future<void> _save(MeProfile me) async {
    FocusScope.of(context).unfocus();
    if (!(_formKey.currentState?.validate() ?? false)) return;
    setState(() {
      _saving = true;
      _error = null;
    });
    final repo = ref.read(profileRepositoryProvider);
    try {
      String? avatarUrl;
      if (_pickedAvatar != null) {
        avatarUrl = await repo.uploadAvatar(_pickedAvatar!);
      }
      await repo.updateProfile(
          displayName: _name.text.trim(), avatarUrl: avatarUrl);
      ref.invalidate(meProfileProvider);
      if (!mounted) return;
      showSnack(context, 'Đã lưu hồ sơ');
      if (context.canPop()) context.pop();
    } on ApiException catch (e) {
      if (mounted) setState(() => _error = e.message);
    } on UploadException catch (e) {
      if (mounted) setState(() => _error = e.message);
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final signedIn =
        ref.watch(sessionProvider.select((s) => s.isAuthenticated));
    if (!signedIn) {
      return const Scaffold(
        appBar: VAppBar(title: 'Chỉnh sửa hồ sơ'),
        body: SignInRequired(from: '/profile/edit'),
      );
    }
    final meAsync = ref.watch(meProfileProvider);
    return Scaffold(
      appBar: const VAppBar(title: 'Chỉnh sửa hồ sơ'),
      body: AsyncView<MeProfile>(
        value: meAsync,
        onRetry: () => ref.invalidate(meProfileProvider),
        data: (me) {
          if (!_seeded) {
            _seeded = true;
            _name.text = me.displayName ?? '';
          }
          return _form(context, me);
        },
      ),
    );
  }

  Widget _form(BuildContext context, MeProfile me) {
    final c = context.vc;
    final bottomInset = MediaQuery.viewInsetsOf(context).bottom;
    return Column(children: [
      Expanded(
        child: SingleChildScrollView(
          keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
          padding: const EdgeInsets.all(VSpace.gutter + 4),
          child: Form(
            key: _formKey,
            child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Center(
                    child: Stack(children: [
                      _pickedAvatar != null
                          ? Container(
                              width: 112,
                              height: 112,
                              decoration: BoxDecoration(
                                shape: BoxShape.circle,
                                border: Border.all(color: c.border, width: 3),
                                image: DecorationImage(
                                    image: MemoryImage(_pickedAvatar!),
                                    fit: BoxFit.cover),
                              ),
                            )
                          : ProfileAvatar(
                              url: me.avatarUrl,
                              name: me.displayName ?? me.email ?? '',
                              size: 112),
                      Positioned(
                        right: 0,
                        bottom: 0,
                        child: VIconButton(
                          icon: Icons.photo_camera_outlined,
                          tooltip: 'Đổi ảnh đại diện',
                          onPressed: _saving ? null : _pickAvatar,
                        ),
                      ),
                    ]),
                  ),
                  const SizedBox(height: VSpace.xs),
                  Center(
                    child: TextButton(
                        onPressed: _saving ? null : _pickAvatar,
                        child: const Text('Đổi ảnh đại diện')),
                  ),
                  const SizedBox(height: VSpace.sm),
                  TextFormField(
                    controller: _name,
                    enabled: !_saving,
                    textInputAction: TextInputAction.done,
                    textCapitalization: TextCapitalization.words,
                    maxLength: 80,
                    decoration: const InputDecoration(
                      labelText: 'Họ và tên',
                      prefixIcon: Icon(Icons.person_outline_rounded, size: 20),
                      counterText: '',
                    ),
                    validator: (v) => (v ?? '').trim().length < 2
                        ? 'Vui lòng nhập họ tên (tối thiểu 2 ký tự)'
                        : null,
                  ),
                  const SizedBox(height: VSpace.sm),
                  _ReadOnlyField(
                      icon: Icons.mail_outline_rounded,
                      label: 'Email',
                      value: me.email),
                  const SizedBox(height: VSpace.sm),
                  _ReadOnlyField(
                      icon: Icons.phone_outlined,
                      label: 'Số điện thoại',
                      value: me.phone),
                  const SizedBox(height: VSpace.xs),
                  Text(
                      'Email và số điện thoại hiện chưa thể thay đổi trong ứng dụng.',
                      style:
                          context.tt.bodySmall?.copyWith(color: c.textMuted)),
                  if (_error != null) ...[
                    const SizedBox(height: VSpace.md),
                    Container(
                      padding: const EdgeInsets.all(VSpace.sm),
                      decoration: BoxDecoration(
                        color: VBrand.danger.withValues(alpha: 0.1),
                        borderRadius: BorderRadius.circular(VRadius.md),
                      ),
                      child: Text(_error!,
                          style: context.tt.bodySmall
                              ?.copyWith(color: VBrand.danger)),
                    ),
                  ],
                  SizedBox(height: bottomInset > 0 ? VSpace.md : 0),
                ]),
          ),
        ),
      ),
      BottomActionBar(
        child: VButton(
            label: 'Lưu thay đổi',
            expand: true,
            loading: _saving,
            onPressed: () => _save(me)),
      ),
    ]);
  }
}

class _ReadOnlyField extends StatelessWidget {
  const _ReadOnlyField(
      {required this.icon, required this.label, required this.value});
  final IconData icon;
  final String label;
  final String? value;

  @override
  Widget build(BuildContext context) {
    final c = context.vc;
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
      decoration: BoxDecoration(
          color: c.surface2, borderRadius: BorderRadius.circular(VRadius.md)),
      child: Row(children: [
        Icon(icon, size: 20, color: c.textMuted),
        const SizedBox(width: 12),
        Expanded(
          child:
              Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text(label,
                style: context.tt.labelSmall?.copyWith(color: c.textMuted)),
            Text(value ?? 'Chưa cập nhật',
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: context.tt.bodyMedium
                    ?.copyWith(color: value == null ? c.textMuted : c.text)),
          ]),
        ),
        Icon(Icons.lock_outline_rounded, size: 16, color: c.textMuted),
      ]),
    );
  }
}
