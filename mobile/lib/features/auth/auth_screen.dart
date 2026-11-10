import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/api/api_client.dart';
import '../../core/auth/session.dart';
import '../../core/providers.dart';
import '../../core/widgets/widgets.dart';
import '../profile/profile_repository.dart';
import 'auth_widgets.dart';

/// Sign in / register (web `pages/Auth`). Email + password through Firebase.
/// Google/Facebook sign-in is not available on mobile yet, so no buttons.
class AuthScreen extends ConsumerStatefulWidget {
  const AuthScreen({super.key, this.from, this.register = false});

  final String? from;
  final bool register;

  @override
  ConsumerState<AuthScreen> createState() => _AuthScreenState();
}

class _AuthScreenState extends ConsumerState<AuthScreen> {
  final _formKey = GlobalKey<FormState>();
  final _name = TextEditingController();
  final _email = TextEditingController();
  final _password = TextEditingController();
  final _confirm = TextEditingController();
  late bool _register = widget.register;
  bool _terms = false;
  bool _loading = false;
  String? _error;

  @override
  void dispose() {
    _name.dispose();
    _email.dispose();
    _password.dispose();
    _confirm.dispose();
    super.dispose();
  }

  void _setMode(bool register) {
    if (_register == register) return;
    setState(() {
      _register = register;
      _error = null;
    });
  }

  String? _validateEmail(String? v) {
    final value = (v ?? '').trim();
    if (value.isEmpty) return 'Vui lòng nhập email';
    if (!emailPattern.hasMatch(value)) return 'Email không đúng định dạng';
    return null;
  }

  String? _validatePassword(String? v) {
    final value = v ?? '';
    if (value.isEmpty) return 'Vui lòng nhập mật khẩu';
    if (_register) {
      if (value.length < 8) return 'Mật khẩu tối thiểu 8 ký tự';
      if (!RegExp(r'[A-Za-z]').hasMatch(value) ||
          !RegExp(r'\d').hasMatch(value)) {
        return 'Mật khẩu cần có cả chữ và số';
      }
    } else if (value.length < 6) {
      return 'Mật khẩu tối thiểu 6 ký tự';
    }
    return null;
  }

  Future<void> _google() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    final session = ref.read(sessionProvider);
    final ok = await session.signInWithGoogle();
    if (!mounted) return;
    setState(() {
      _loading = false;
      if (!ok) {
        _error = session.error; // null when the user just closed the chooser
      }
    });
    if (ok) _leave();
  }

  Future<void> _submit() async {
    if (_loading) return;
    FocusScope.of(context).unfocus();
    if (!(_formKey.currentState?.validate() ?? false)) return;
    if (_register && !_terms) {
      setState(() => _error = 'Vui lòng đồng ý với Điều khoản và Chính sách.');
      return;
    }
    setState(() {
      _loading = true;
      _error = null;
    });
    final session = ref.read(sessionProvider);
    final name = _name.text.trim();
    final ok = _register
        ? await session.register(
            email: _email.text, password: _password.text, displayName: name)
        : await session.signIn(email: _email.text, password: _password.text);
    if (!mounted) return;
    if (!ok) {
      setState(() {
        _loading = false;
        _error = session.error ?? 'Không thể xác thực. Vui lòng thử lại.';
      });
      return;
    }
    if (_register && name.isNotEmpty) {
      // Grab everything from `ref` now: this screen is gone before the save finishes.
      unawaited(_saveDisplayName(name, session, ref.read(apiClientProvider),
          ProviderScope.containerOf(context)));
    }
    setState(() => _loading = false);
    _leave();
  }

  /// Registration auto-logs in; once the backend session exists, store the
  /// chosen name on the VivuGo profile too (best effort).
  Future<void> _saveDisplayName(String name, SessionController session,
      ApiClient api, ProviderContainer container) async {
    for (var i = 0; i < 20 && !session.isAuthenticated; i++) {
      await Future<void>.delayed(const Duration(milliseconds: 300));
    }
    if (!session.isAuthenticated) return;
    try {
      await api.patch('/me', {'display_name': name});
      container.invalidate(meProfileProvider);
      await session.reload();
    } on ApiException {
      // Non-critical: the user can edit the name from the profile screen.
    }
  }

  /// Finishes the screen. When it was pushed over another screen, pop with
  /// [signedIn] so the caller keeps its state and can continue; on a cold
  /// start / deep link there is nothing to pop, so go to `from` (internal
  /// paths only) or Home.
  void _leave({bool signedIn = true}) {
    if (context.canPop()) {
      context.pop(signedIn);
      return;
    }
    final from = widget.from;
    final safe = from != null && from.startsWith('/') && !from.startsWith('//');
    context.go(safe ? from : '/home');
  }

  @override
  Widget build(BuildContext context) {
    final c = context.vc;
    return Scaffold(
      backgroundColor: c.bg,
      body: SingleChildScrollView(
        keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
        child: Column(children: [
          AuthHeader(
            title: _register ? 'Tạo tài khoản VivuGo' : 'Chào mừng trở lại',
            subtitle: _register
                ? 'Gia nhập cộng đồng du lịch thông minh'
                : 'Đăng nhập để lưu chuyến đi và đặt chỗ',
            onBack: () => _leave(signedIn: false),
          ),
          Transform.translate(
            offset: const Offset(0, -28),
            child: Container(
              width: double.infinity,
              padding: const EdgeInsets.fromLTRB(
                  VSpace.gutter + 4, VSpace.lg, VSpace.gutter + 4, VSpace.xl),
              decoration: BoxDecoration(
                color: c.bg,
                borderRadius: const BorderRadius.vertical(
                    top: Radius.circular(VRadius.xl)),
              ),
              child: Form(
                key: _formKey,
                child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      _ModeSwitch(register: _register, onChanged: _setMode),
                      const SizedBox(height: VSpace.lg),
                      AnimatedSize(
                        duration: const Duration(milliseconds: 200),
                        alignment: Alignment.topCenter,
                        child: Column(
                            crossAxisAlignment: CrossAxisAlignment.stretch,
                            children: [
                              if (_register) ...[
                                AuthField(
                                  controller: _name,
                                  label: 'Họ và tên',
                                  hint: 'Nguyễn Văn A',
                                  icon: Icons.person_outline_rounded,
                                  autofillHints: const [AutofillHints.name],
                                  enabled: !_loading,
                                  validator: (v) => (v ?? '').trim().length < 2
                                      ? 'Vui lòng nhập họ tên'
                                      : null,
                                ),
                                const SizedBox(height: VSpace.sm),
                              ],
                              AuthField(
                                controller: _email,
                                label: 'Email',
                                hint: 'name@example.com',
                                icon: Icons.mail_outline_rounded,
                                keyboardType: TextInputType.emailAddress,
                                autofillHints: const [AutofillHints.email],
                                enabled: !_loading,
                                validator: _validateEmail,
                              ),
                              const SizedBox(height: VSpace.sm),
                              AuthField(
                                controller: _password,
                                label: 'Mật khẩu',
                                hint: _register
                                    ? 'Tối thiểu 8 ký tự, có chữ và số'
                                    : null,
                                icon: Icons.lock_outline_rounded,
                                obscure: true,
                                enabled: !_loading,
                                textInputAction: _register
                                    ? TextInputAction.next
                                    : TextInputAction.done,
                                onSubmitted: _register ? null : _submit,
                                autofillHints: [
                                  _register
                                      ? AutofillHints.newPassword
                                      : AutofillHints.password
                                ],
                                validator: _validatePassword,
                              ),
                              if (_register) ...[
                                const SizedBox(height: VSpace.sm),
                                AuthField(
                                  controller: _confirm,
                                  label: 'Xác nhận mật khẩu',
                                  icon: Icons.lock_outline_rounded,
                                  obscure: true,
                                  enabled: !_loading,
                                  textInputAction: TextInputAction.done,
                                  onSubmitted: _submit,
                                  validator: (v) => v != _password.text
                                      ? 'Mật khẩu xác nhận không khớp'
                                      : null,
                                ),
                                const SizedBox(height: VSpace.xs),
                                _TermsRow(
                                    value: _terms,
                                    onChanged: _loading
                                        ? null
                                        : (v) => setState(() => _terms = v)),
                              ],
                            ]),
                      ),
                      if (!_register)
                        Align(
                          alignment: Alignment.centerRight,
                          child: TextButton(
                            onPressed: _loading
                                ? null
                                : () => context.push('/forgot-password'),
                            child: const Text('Quên mật khẩu?'),
                          ),
                        ),
                      if (_error != null) ...[
                        const SizedBox(height: VSpace.xs),
                        AuthError(_error!),
                      ],
                      const SizedBox(height: VSpace.md),
                      VButton(
                        label: _register ? 'Đăng ký' : 'Đăng nhập',
                        expand: true,
                        loading: _loading,
                        onPressed: _submit,
                      ),
                      const SizedBox(height: VSpace.md),
                      Row(children: [
                        Expanded(child: Divider(color: c.border)),
                        Padding(
                          padding: const EdgeInsets.symmetric(horizontal: 12),
                          child: Text('hoặc', style: context.tt.bodySmall),
                        ),
                        Expanded(child: Divider(color: c.border)),
                      ]),
                      const SizedBox(height: VSpace.md),
                      VButton(
                        label: 'Tiếp tục với Google',
                        icon: Icons.g_mobiledata_rounded,
                        variant: VButtonVariant.outline,
                        expand: true,
                        onPressed: _loading ? null : _google,
                      ),
                      const SizedBox(height: VSpace.md),
                      Wrap(
                          alignment: WrapAlignment.center,
                          crossAxisAlignment: WrapCrossAlignment.center,
                          children: [
                            Text(
                                _register
                                    ? 'Đã có tài khoản?'
                                    : 'Chưa có tài khoản?',
                                style: context.tt.bodyMedium),
                            TextButton(
                              onPressed:
                                  _loading ? null : () => _setMode(!_register),
                              child: Text(
                                  _register ? 'Đăng nhập' : 'Đăng ký ngay'),
                            ),
                          ]),
                    ]),
              ),
            ),
          ),
        ]),
      ),
    );
  }
}

class _ModeSwitch extends StatelessWidget {
  const _ModeSwitch({required this.register, required this.onChanged});
  final bool register;
  final ValueChanged<bool> onChanged;

  @override
  Widget build(BuildContext context) {
    final c = context.vc;
    Widget seg(String label, bool value) {
      final selected = register == value;
      return Expanded(
        child: GestureDetector(
          behavior: HitTestBehavior.opaque,
          onTap: () => onChanged(value),
          child: AnimatedContainer(
            duration: const Duration(milliseconds: 180),
            height: 44,
            alignment: Alignment.center,
            decoration: BoxDecoration(
              gradient: selected ? VBrand.gradient : null,
              borderRadius: BorderRadius.circular(VRadius.pill),
            ),
            child: Text(label,
                style: context.tt.labelLarge?.copyWith(
                    color: selected ? VBrand.onPrimary : c.textMuted)),
          ),
        ),
      );
    }

    return Container(
      padding: const EdgeInsets.all(4),
      decoration: BoxDecoration(
          color: c.surface2, borderRadius: BorderRadius.circular(VRadius.pill)),
      child: Row(children: [seg('Đăng nhập', false), seg('Đăng ký', true)]),
    );
  }
}

class _TermsRow extends StatelessWidget {
  const _TermsRow({required this.value, required this.onChanged});
  final bool value;
  final ValueChanged<bool>? onChanged;

  @override
  Widget build(BuildContext context) => InkWell(
        borderRadius: BorderRadius.circular(VRadius.md),
        onTap: onChanged == null ? null : () => onChanged!(!value),
        child: Padding(
          padding: const EdgeInsets.symmetric(vertical: 6),
          child: Row(children: [
            Checkbox(
                value: value,
                onChanged:
                    onChanged == null ? null : (v) => onChanged!(v ?? false)),
            Expanded(
                child: Text('Tôi đồng ý với Điều khoản và Chính sách',
                    style: context.tt.bodySmall)),
          ]),
        ),
      );
}
