import 'package:flutter/material.dart';

import 'session.dart';

/// Email sign-in and registration surface for the Profile tab.
class AuthView extends StatefulWidget {
  const AuthView({required this.session, super.key});

  final SessionController session;

  @override
  State<AuthView> createState() => _AuthViewState();
}

class _AuthViewState extends State<AuthView> {
  final _name = TextEditingController();
  final _email = TextEditingController();
  final _password = TextEditingController();
  final _confirmPassword = TextEditingController();
  bool _register = false;
  bool _busy = false;
  String? _validationError;

  @override
  void dispose() {
    _name.dispose();
    _email.dispose();
    _password.dispose();
    _confirmPassword.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    final name = _name.text.trim();
    final address = _email.text.trim();
    final secret = _password.text;
    final confirmation = _confirmPassword.text;
    String? validationError;

    if (!_register && (address.isEmpty || secret.isEmpty)) {
      validationError = 'Nhập email và mật khẩu để tiếp tục.';
    } else if (_register && name.length < 2) {
      validationError = 'Nhập họ tên để tạo tài khoản.';
    } else if (address.isEmpty || !address.contains('@')) {
      validationError = 'Nhập email hợp lệ để tiếp tục.';
    } else if (_register && secret.length < 6) {
      validationError = 'Mật khẩu cần tối thiểu 6 ký tự.';
    } else if (_register && secret != confirmation) {
      validationError = 'Mật khẩu nhập lại chưa khớp.';
    }
    if (validationError != null) {
      setState(() => _validationError = validationError);
      return;
    }

    setState(() {
      _busy = true;
      _validationError = null;
    });
    try {
      if (_register) {
        await widget.session.register(
          email: address,
          password: secret,
          displayName: name,
        );
      } else {
        await widget.session.signIn(email: address, password: secret);
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => ListenableBuilder(
        listenable: widget.session,
        builder: (context, _) {
          switch (widget.session.status) {
            case SessionStatus.loading:
              return const Center(
                child: Padding(
                  padding: EdgeInsets.all(24),
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      CircularProgressIndicator(),
                      SizedBox(height: 16),
                      Text('Đang kiểm tra phiên đăng nhập…'),
                    ],
                  ),
                ),
              );
            case SessionStatus.authenticated:
              return _profile(context, widget.session.profile);
            case SessionStatus.unauthenticated:
            case SessionStatus.error:
              return _form(context);
          }
        },
      );

  Widget _form(BuildContext context) {
    final message = _validationError ?? widget.session.error;
    return ListView(
      key: const Key('auth-form'),
      padding: const EdgeInsets.fromLTRB(20, 24, 20, 28),
      children: [
        Text(
          _register ? 'Tạo tài khoản VivuGo' : 'Đăng nhập VivuGo',
          style: const TextStyle(fontSize: 25, fontWeight: FontWeight.w800),
        ),
        const SizedBox(height: 8),
        Text(
          _register
              ? 'Lưu lịch trình, chuyến đi và đặt phòng trong một tài khoản.'
              : 'Đăng nhập để đồng bộ chuyến đi và lịch trình của bạn.',
          style: const TextStyle(color: Color(0xFF6E6E66)),
        ),
        const SizedBox(height: 22),
        if (_register) ...[
          TextField(
            key: const Key('auth-name'),
            controller: _name,
            enabled: !_busy,
            textCapitalization: TextCapitalization.words,
            autofillHints: const [AutofillHints.name],
            decoration: const InputDecoration(labelText: 'Họ và tên'),
          ),
          const SizedBox(height: 12),
        ],
        TextField(
          key: const Key('auth-email'),
          controller: _email,
          enabled: !_busy,
          keyboardType: TextInputType.emailAddress,
          autofillHints: const [AutofillHints.email],
          decoration: const InputDecoration(labelText: 'Email'),
        ),
        const SizedBox(height: 12),
        TextField(
          key: const Key('auth-password'),
          controller: _password,
          enabled: !_busy,
          obscureText: true,
          autofillHints: const [AutofillHints.password],
          decoration: const InputDecoration(labelText: 'Mật khẩu'),
        ),
        if (_register) ...[
          const SizedBox(height: 12),
          TextField(
            key: const Key('auth-confirm-password'),
            controller: _confirmPassword,
            enabled: !_busy,
            obscureText: true,
            decoration: const InputDecoration(labelText: 'Nhập lại mật khẩu'),
          ),
        ],
        const SizedBox(height: 18),
        FilledButton(
          key: Key(_register ? 'auth-register-submit' : 'auth-sign-in'),
          onPressed: _busy ? null : _submit,
          child: Text(_busy
              ? 'Đang xử lý…'
              : (_register ? 'Tạo tài khoản' : 'Đăng nhập')),
        ),
        if (!_register)
          TextButton(
            key: const Key('auth-register'),
            onPressed: _busy
                ? null
                : () => setState(() {
                      _register = true;
                      _validationError = null;
                    }),
            child: const Text('Tạo tài khoản'),
          ),
        if (_register)
          TextButton(
            key: const Key('auth-mode-toggle'),
            onPressed: _busy
                ? null
                : () => setState(() {
                      _register = false;
                      _validationError = null;
                    }),
            child: const Text('Đã có tài khoản? Đăng nhập'),
          ),
        if (message != null)
          Padding(
            key: const Key('auth-error'),
            padding: const EdgeInsets.only(top: 12),
            child: Text(
              message,
              textAlign: TextAlign.center,
              style: TextStyle(color: Theme.of(context).colorScheme.error),
            ),
          ),
      ],
    );
  }

  Widget _profile(BuildContext context, SessionProfile? profile) {
    final roles = profile?.roles ?? const <String>[];
    final candidateName = profile?.displayName?.trim();
    final email = profile?.email?.trim();
    final displayName = candidateName != null &&
            candidateName.isNotEmpty &&
            candidateName.toLowerCase() != email?.toLowerCase()
        ? candidateName
        : 'Bạn du lịch';
    return ListView(
      padding: const EdgeInsets.fromLTRB(20, 20, 20, 28),
      children: [
        Container(
          padding: const EdgeInsets.all(20),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(28),
            gradient: const LinearGradient(
              colors: [Color(0xFF0B5C46), Color(0xFF168064)],
              begin: Alignment.topLeft,
              end: Alignment.bottomRight,
            ),
          ),
          child: Row(
            children: [
              const CircleAvatar(
                radius: 32,
                backgroundColor: Color(0xFF9AF1D0),
                child: Icon(Icons.person, color: Color(0xFF07523E), size: 34),
              ),
              const SizedBox(width: 16),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const Text('Hành trình của bạn',
                        style: TextStyle(color: Colors.white70, fontSize: 12)),
                    const SizedBox(height: 4),
                    Text(displayName,
                        maxLines: 2,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(
                            color: Colors.white,
                            fontSize: 21,
                            fontWeight: FontWeight.w800)),
                    if (profile?.email != null) ...[
                      const SizedBox(height: 4),
                      Text(profile!.email!,
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(color: Colors.white70)),
                    ],
                  ],
                ),
              ),
            ],
          ),
        ),
        const SizedBox(height: 14),
        Row(
          children: [
            Expanded(
                child: _profileStat(Icons.map_outlined, 'Khám phá', 'Đà Nẵng')),
            const SizedBox(width: 10),
            Expanded(
                child: _profileStat(Icons.auto_awesome, 'Gợi ý', 'AI Planner')),
          ],
        ),
        if (roles.isNotEmpty) ...[
          const SizedBox(height: 14),
          Wrap(
            spacing: 8,
            children: [for (final role in roles) Chip(label: Text(role))],
          ),
        ],
        const SizedBox(height: 18),
        OutlinedButton.icon(
          key: const Key('auth-sign-out'),
          onPressed: () => widget.session.signOut(),
          icon: const Icon(Icons.logout),
          label: const Text('Đăng xuất'),
        ),
      ],
    );
  }

  Widget _profileStat(IconData icon, String label, String value) => Container(
        padding: const EdgeInsets.all(14),
        decoration: BoxDecoration(
          color: const Color(0xFFEAF4F1),
          borderRadius: BorderRadius.circular(18),
          border: Border.all(color: const Color(0xFFD2E8E0)),
        ),
        child: Row(
          children: [
            Icon(icon, color: const Color(0xFF0B5C46), size: 20),
            const SizedBox(width: 8),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(label,
                      style: const TextStyle(
                          fontSize: 11, color: Color(0xFF6E6E66))),
                  Text(value,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(fontWeight: FontWeight.w700)),
                ],
              ),
            ),
          ],
        ),
      );
}
