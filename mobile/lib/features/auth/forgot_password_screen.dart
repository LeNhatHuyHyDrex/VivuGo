import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/providers.dart';
import '../../core/widgets/widgets.dart';
import 'auth_widgets.dart';

/// Sends a Firebase password-reset email (web `ForgotPassword`).
class ForgotPasswordScreen extends ConsumerStatefulWidget {
  const ForgotPasswordScreen({super.key});

  @override
  ConsumerState<ForgotPasswordScreen> createState() =>
      _ForgotPasswordScreenState();
}

class _ForgotPasswordScreenState extends ConsumerState<ForgotPasswordScreen> {
  final _formKey = GlobalKey<FormState>();
  final _email = TextEditingController();
  bool _loading = false;
  bool _sent = false;
  String? _error;

  @override
  void dispose() {
    _email.dispose();
    super.dispose();
  }

  void _back() => context.canPop() ? context.pop() : context.go('/home');

  Future<void> _submit() async {
    if (_loading) return;
    FocusScope.of(context).unfocus();
    if (!(_formKey.currentState?.validate() ?? false)) return;
    setState(() {
      _loading = true;
      _error = null;
    });
    final error =
        await ref.read(sessionProvider).sendPasswordReset(_email.text);
    if (!mounted) return;
    setState(() {
      _loading = false;
      _error = error;
      _sent = error == null;
    });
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
            title: 'Quên mật khẩu',
            subtitle:
                'Chúng tôi sẽ gửi liên kết đặt lại mật khẩu vào email của bạn',
            height: 256,
            onBack: _back,
          ),
          Transform.translate(
            offset: const Offset(0, -28),
            child: Container(
              width: double.infinity,
              padding: const EdgeInsets.fromLTRB(
                  VSpace.gutter + 4, VSpace.xl, VSpace.gutter + 4, VSpace.xl),
              decoration: BoxDecoration(
                color: c.bg,
                borderRadius: const BorderRadius.vertical(
                    top: Radius.circular(VRadius.xl)),
              ),
              child: _sent ? _buildSent() : _buildForm(),
            ),
          ),
        ]),
      ),
    );
  }

  Widget _buildForm() => Form(
        key: _formKey,
        child:
            Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          AuthField(
            controller: _email,
            label: 'Email',
            hint: 'name@example.com',
            icon: Icons.mail_outline_rounded,
            keyboardType: TextInputType.emailAddress,
            textInputAction: TextInputAction.done,
            onSubmitted: _submit,
            enabled: !_loading,
            validator: (v) {
              final value = (v ?? '').trim();
              if (value.isEmpty) return 'Vui lòng nhập email';
              return emailPattern.hasMatch(value)
                  ? null
                  : 'Email không đúng định dạng';
            },
          ),
          if (_error != null) ...[
            const SizedBox(height: VSpace.sm),
            AuthError(_error!)
          ],
          const SizedBox(height: VSpace.lg),
          VButton(
              label: 'Gửi liên kết đặt lại',
              expand: true,
              loading: _loading,
              onPressed: _submit),
          const SizedBox(height: VSpace.sm),
          TextButton(
              onPressed: _loading ? null : _back,
              child: const Text('Quay lại đăng nhập')),
        ]),
      );

  Widget _buildSent() => Column(children: [
        const StatusView(
          icon: Icons.mark_email_read_outlined,
          title: 'Đã gửi email',
          message:
              'Kiểm tra hộp thư (cả mục Spam) và làm theo hướng dẫn để đặt lại mật khẩu.',
          compact: true,
        ),
        const SizedBox(height: VSpace.md),
        VButton(label: 'Về đăng nhập', expand: true, onPressed: _back),
      ]);
}
