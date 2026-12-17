import 'package:flutter/material.dart';

import '../../core/theme/tokens.dart';

final RegExp emailPattern = RegExp(r'^[^\s@]+@[^\s@]+\.[^\s@]{2,}$');

/// Teal brand header (logo + title) used by every auth screen.
class AuthHeader extends StatelessWidget {
  const AuthHeader(
      {super.key,
      required this.title,
      required this.subtitle,
      this.height = 256,
      this.onBack});

  final String title;
  final String subtitle;
  final double height;
  final VoidCallback? onBack;

  @override
  Widget build(BuildContext context) {
    final top = MediaQuery.paddingOf(context).top;
    return Container(
      constraints: BoxConstraints(minHeight: height + top),
      width: double.infinity,
      decoration: const BoxDecoration(gradient: VBrand.gradient),
      child: Stack(alignment: Alignment.center, children: [
        Positioned(
          right: -50,
          top: -30,
          child: Container(
            width: 190,
            height: 190,
            decoration: BoxDecoration(
                shape: BoxShape.circle,
                color: Colors.white.withValues(alpha: 0.12)),
          ),
        ),
        Positioned(
          left: -40,
          bottom: 20,
          child: Container(
            width: 120,
            height: 120,
            decoration: BoxDecoration(
                shape: BoxShape.circle,
                color: Colors.white.withValues(alpha: 0.1)),
          ),
        ),
        Positioned(
          left: 8,
          top: top + 4,
          child: IconButton(
            tooltip: 'Quay lại',
            onPressed: onBack,
            icon: const Icon(Icons.arrow_back_rounded, color: VBrand.onPrimary),
          ),
        ),
        Padding(
          padding: EdgeInsets.fromLTRB(VSpace.xl, top + 24, VSpace.xl, 40),
          child: Column(
              mainAxisSize: MainAxisSize.min,
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
            Container(
              width: 68,
              height: 68,
              padding: const EdgeInsets.all(10),
              decoration: BoxDecoration(
                color: Colors.white,
                borderRadius: BorderRadius.circular(22),
                boxShadow: const [
                  BoxShadow(
                      color: Color(0x33000000),
                      blurRadius: 18,
                      offset: Offset(0, 8))
                ],
              ),
              child: Image.asset('assets/images/logo.png',
                  fit: BoxFit.contain,
                  errorBuilder: (_, __, ___) => const Icon(
                      Icons.travel_explore_rounded,
                      color: VBrand.primaryDeep)),
            ),
            const SizedBox(height: VSpace.md),
            Text(title,
                textAlign: TextAlign.center,
                style: context.tt.headlineSmall?.copyWith(
                    color: VBrand.onPrimary, fontWeight: FontWeight.w800)),
            const SizedBox(height: 4),
            Text(subtitle,
                textAlign: TextAlign.center,
                maxLines: 2,
                overflow: TextOverflow.ellipsis,
                style: context.tt.bodyMedium
                    ?.copyWith(color: const Color(0xFF0B3B39))),
          ]),
        ),
      ]),
    );
  }
}

/// Labelled text field with leading icon and optional show/hide toggle.
class AuthField extends StatefulWidget {
  const AuthField({
    super.key,
    required this.controller,
    required this.label,
    required this.icon,
    this.hint,
    this.keyboardType,
    this.obscure = false,
    this.validator,
    this.textInputAction = TextInputAction.next,
    this.onSubmitted,
    this.autofillHints,
    this.enabled = true,
  });

  final TextEditingController controller;
  final String label;
  final IconData icon;
  final String? hint;
  final TextInputType? keyboardType;
  final bool obscure;
  final String? Function(String?)? validator;
  final TextInputAction textInputAction;
  final VoidCallback? onSubmitted;
  final Iterable<String>? autofillHints;
  final bool enabled;

  @override
  State<AuthField> createState() => _AuthFieldState();
}

class _AuthFieldState extends State<AuthField> {
  late bool _hidden = widget.obscure;

  @override
  Widget build(BuildContext context) => TextFormField(
        controller: widget.controller,
        enabled: widget.enabled,
        obscureText: _hidden,
        keyboardType: widget.keyboardType,
        textInputAction: widget.textInputAction,
        autofillHints: widget.autofillHints,
        validator: widget.validator,
        autovalidateMode: AutovalidateMode.onUserInteraction,
        onFieldSubmitted: (_) => widget.onSubmitted?.call(),
        decoration: InputDecoration(
          labelText: widget.label,
          hintText: widget.hint,
          prefixIcon: Icon(widget.icon, size: 20),
          suffixIcon: widget.obscure
              ? IconButton(
                  tooltip: _hidden ? 'Hiện mật khẩu' : 'Ẩn mật khẩu',
                  icon: Icon(
                      _hidden
                          ? Icons.visibility_outlined
                          : Icons.visibility_off_outlined,
                      size: 20),
                  onPressed: () => setState(() => _hidden = !_hidden),
                )
              : null,
        ),
      );
}

/// Inline error banner shown above the submit button.
class AuthError extends StatelessWidget {
  const AuthError(this.message, {super.key});
  final String message;

  @override
  Widget build(BuildContext context) => Container(
        padding: const EdgeInsets.all(VSpace.sm),
        decoration: BoxDecoration(
          color: VBrand.danger.withValues(alpha: 0.1),
          borderRadius: BorderRadius.circular(VRadius.md),
          border: Border.all(color: VBrand.danger.withValues(alpha: 0.35)),
        ),
        child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
          const Icon(Icons.error_outline_rounded,
              size: 18, color: VBrand.danger),
          const SizedBox(width: 8),
          Expanded(
              child: Text(message,
                  style: context.tt.bodySmall?.copyWith(color: VBrand.danger))),
        ]),
      );
}
