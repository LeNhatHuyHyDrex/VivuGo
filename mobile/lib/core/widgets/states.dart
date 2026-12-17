import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../api/api_client.dart';
import '../theme/tokens.dart';
import 'buttons.dart';
import 'surfaces.dart';

/// Centered icon + title + message + optional action. Base of empty/error views.
class StatusView extends StatelessWidget {
  const StatusView({
    super.key,
    required this.icon,
    required this.title,
    this.message,
    this.actionLabel,
    this.onAction,
    this.iconColor,
    this.compact = false,
  });

  final IconData icon;
  final String title;
  final String? message;
  final String? actionLabel;
  final VoidCallback? onAction;
  final Color? iconColor;
  final bool compact;

  @override
  Widget build(BuildContext context) {
    final c = context.vc;
    return Center(
      child: Padding(
        padding: EdgeInsets.symmetric(
            horizontal: VSpace.xl, vertical: compact ? VSpace.lg : VSpace.xxl),
        child: Column(mainAxisSize: MainAxisSize.min, children: [
          Container(
            width: compact ? 56 : 72,
            height: compact ? 56 : 72,
            decoration:
                BoxDecoration(color: c.primarySoft, shape: BoxShape.circle),
            child: Icon(icon,
                size: compact ? 26 : 32, color: iconColor ?? c.primaryText),
          ),
          const SizedBox(height: VSpace.md),
          Text(title,
              textAlign: TextAlign.center, style: context.tt.titleMedium),
          if (message != null) ...[
            const SizedBox(height: VSpace.xs),
            Text(message!,
                textAlign: TextAlign.center,
                style: context.tt.bodyMedium?.copyWith(color: c.textMuted)),
          ],
          if (actionLabel != null && onAction != null) ...[
            const SizedBox(height: VSpace.lg),
            VButton(label: actionLabel!, onPressed: onAction, compact: true),
          ],
        ]),
      ),
    );
  }
}

class EmptyView extends StatelessWidget {
  const EmptyView(
      {super.key,
      required this.title,
      this.message,
      this.icon = Icons.inbox_outlined,
      this.actionLabel,
      this.onAction,
      this.compact = false});
  final String title;
  final String? message;
  final IconData icon;
  final String? actionLabel;
  final VoidCallback? onAction;
  final bool compact;

  @override
  Widget build(BuildContext context) => StatusView(
        icon: icon,
        title: title,
        message: message,
        actionLabel: actionLabel,
        onAction: onAction,
        compact: compact,
      );
}

/// Error with the backend message (Vietnamese) and a retry button.
class ErrorView extends StatelessWidget {
  const ErrorView(
      {super.key, required this.error, this.onRetry, this.compact = false});
  final Object error;
  final VoidCallback? onRetry;
  final bool compact;

  @override
  Widget build(BuildContext context) {
    final isNetwork =
        error is ApiException && (error as ApiException).statusCode == 0;
    return StatusView(
      icon: isNetwork ? Icons.wifi_off_rounded : Icons.error_outline_rounded,
      iconColor: VBrand.danger,
      title: isNetwork ? 'Mất kết nối' : 'Đã có lỗi xảy ra',
      message: errorMessage(error),
      actionLabel: onRetry == null ? null : 'Thử lại',
      onAction: onRetry,
      compact: compact,
    );
  }
}

String errorMessage(Object error) => error is ApiException
    ? error.message
    : 'Không thể tải dữ liệu. Vui lòng thử lại.';

/// Renders an [AsyncValue] with consistent loading/error UI.
class AsyncView<T> extends StatelessWidget {
  const AsyncView(
      {super.key,
      required this.value,
      required this.data,
      this.loading,
      this.onRetry,
      this.compactError = false});

  final AsyncValue<T> value;
  final Widget Function(T data) data;
  final Widget? loading;
  final VoidCallback? onRetry;
  final bool compactError;

  @override
  Widget build(BuildContext context) => value.when(
        skipLoadingOnRefresh: true,
        skipLoadingOnReload: true,
        data: data,
        loading: () =>
            loading ??
            const Center(
                child: Padding(
                    padding: EdgeInsets.all(32),
                    child: CircularProgressIndicator())),
        error: (e, _) => Center(
          child: SingleChildScrollView(
            child: ErrorView(error: e, onRetry: onRetry, compact: compactError),
          ),
        ),
      );
}

/// Shown in place of a feature that needs an account.
class SignInRequired extends StatelessWidget {
  const SignInRequired(
      {super.key,
      this.message = 'Đăng nhập để sử dụng tính năng này.',
      this.from});
  final String message;

  /// Route to come back to after signing in.
  final String? from;

  @override
  Widget build(BuildContext context) => StatusView(
        icon: Icons.lock_outline_rounded,
        title: 'Bạn chưa đăng nhập',
        message: message,
        actionLabel: 'Đăng nhập',
        onAction: () => context.push(from == null
            ? '/auth'
            : '/auth?from=${Uri.encodeComponent(from!)}'),
      );
}

void showSnack(BuildContext context, String message, {bool error = false}) {
  ScaffoldMessenger.of(context)
    ..hideCurrentSnackBar()
    ..showSnackBar(SnackBar(
      content: Row(children: [
        Icon(
            error
                ? Icons.error_outline_rounded
                : Icons.check_circle_outline_rounded,
            color: error ? VBrand.dangerSoft : VBrand.primary,
            size: 20),
        const SizedBox(width: 10),
        Expanded(child: Text(message)),
      ]),
    ));
}

/// Loading placeholder for card grids/lists.
class LoadingList extends StatelessWidget {
  const LoadingList({super.key, this.count = 4, this.itemHeight = 220});
  final int count;
  final double itemHeight;
  @override
  Widget build(BuildContext context) =>
      SkeletonList(count: count, itemHeight: itemHeight);
}
