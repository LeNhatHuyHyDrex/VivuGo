import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/api/json.dart';
import '../../core/providers.dart';
import '../../core/widgets/widgets.dart';

class AppNotification {
  const AppNotification({
    required this.id,
    required this.type,
    required this.title,
    required this.body,
    required this.deepLink,
    required this.createdAt,
    required this.read,
  });

  factory AppNotification.fromJson(Map<String, dynamic> j) => AppNotification(
        id: str(j['id']),
        type: str(j['type']),
        title: strOrNull(j['title']) ?? 'Thông báo',
        body: strOrNull(j['body']),
        deepLink: strOrNull(j['deepLink']),
        createdAt: dateOrNull(j['createdAt']),
        read: j['readAt'] != null || j['status'] == 'READ',
      );

  final String id;
  final String type;
  final String title;
  final String? body;
  final String? deepLink;
  final DateTime? createdAt;
  final bool read;

  AppNotification asRead() => AppNotification(
      id: id,
      type: type,
      title: title,
      body: body,
      deepLink: deepLink,
      createdAt: createdAt,
      read: true);

  IconData get icon {
    final t = type.toUpperCase();
    if (t.contains('BOOKING') || t.contains('RESERVATION')) {
      return Icons.event_available_outlined;
    }
    if (t.contains('PAYMENT')) return Icons.payments_outlined;
    if (t.contains('REVIEW')) return Icons.star_outline_rounded;
    if (t.contains('PARTNER') || t.contains('CLAIM')) {
      return Icons.storefront_outlined;
    }
    if (t.contains('TRIP')) return Icons.luggage_outlined;
    return Icons.notifications_none_rounded;
  }
}

class NotificationsState {
  const NotificationsState(
      {this.items = const [], this.nextCursor, this.unread = 0});
  final List<AppNotification> items;
  final String? nextCursor;
  final int unread;
}

class NotificationsController
    extends AutoDisposeAsyncNotifier<NotificationsState> {
  @override
  Future<NotificationsState> build() async {
    if (!ref.watch(sessionProvider).isAuthenticated) {
      return const NotificationsState();
    }
    return _fetch();
  }

  Future<NotificationsState> _fetch(
      {String? cursor, List<AppNotification> previous = const []}) async {
    final payload = await ref.read(apiClientProvider).get(
      '/me/notifications',
      query: {'limit': '20', if (cursor != null) 'cursor': cursor},
    );
    final meta = asMap(payload['meta']);
    final fresh = dataList(payload)
        .map(AppNotification.fromJson)
        .where((n) => n.id.isNotEmpty);
    return NotificationsState(
      items: [...previous, ...fresh],
      nextCursor: strOrNull(meta['nextCursor']),
      unread: intOrNull(meta['unreadCount']) ?? 0,
    );
  }

  Future<void> refresh() async {
    state = await AsyncValue.guard(_fetch);
  }

  Future<void> loadMore() async {
    final current = state.valueOrNull;
    if (current?.nextCursor == null) return;
    state = await AsyncValue.guard(
        () => _fetch(cursor: current!.nextCursor, previous: current.items));
  }

  Future<void> markRead(AppNotification n) async {
    final current = state.valueOrNull;
    if (current == null || n.read) return;
    state = AsyncData(NotificationsState(
      items: [for (final i in current.items) i.id == n.id ? i.asRead() : i],
      nextCursor: current.nextCursor,
      unread: (current.unread - 1).clamp(0, 1 << 30),
    ));
    try {
      await ref.read(apiClientProvider).post('/me/notifications/${n.id}/read');
    } catch (_) {
      state = AsyncData(current);
    }
  }
}

final notificationsProvider = AsyncNotifierProvider.autoDispose<
    NotificationsController, NotificationsState>(NotificationsController.new);

class NotificationsScreen extends ConsumerWidget {
  const NotificationsScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final signedIn =
        ref.watch(sessionProvider.select((s) => s.isAuthenticated));
    if (!signedIn) {
      return const Scaffold(
        appBar: VAppBar(title: 'Thông báo'),
        body: SignInRequired(
            message: 'Đăng nhập để xem thông báo của bạn.',
            from: '/notifications'),
      );
    }
    final value = ref.watch(notificationsProvider);
    final unread = value.valueOrNull?.unread ?? 0;
    return Scaffold(
      appBar:
          VAppBar(title: unread > 0 ? 'Thông báo ($unread mới)' : 'Thông báo'),
      body: AsyncView<NotificationsState>(
        value: value,
        onRetry: () => ref.invalidate(notificationsProvider),
        loading: const SkeletonList(count: 6, itemHeight: 76),
        data: (state) {
          if (state.items.isEmpty) {
            return const EmptyView(
              icon: Icons.notifications_off_outlined,
              title: 'Chưa có thông báo',
              message:
                  'Cập nhật về đặt chỗ, chuyến đi và tài khoản sẽ xuất hiện ở đây.',
            );
          }
          return _List(state: state);
        },
      ),
    );
  }
}

String _groupLabel(DateTime? d) {
  if (d == null) return 'Trước đó';
  final now = DateTime.now();
  final today = DateTime(now.year, now.month, now.day);
  final day = DateTime(d.year, d.month, d.day);
  final diff = today.difference(day).inDays;
  if (diff <= 0) return 'Hôm nay';
  if (diff == 1) return 'Hôm qua';
  if (diff < 7) return 'Tuần này';
  return 'Trước đó';
}

class _List extends ConsumerWidget {
  const _List({required this.state});
  final NotificationsState state;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final rows = <Object>[];
    String? last;
    for (final n in state.items) {
      final g = _groupLabel(n.createdAt);
      if (g != last) {
        rows.add(g);
        last = g;
      }
      rows.add(n);
    }
    if (state.nextCursor != null) rows.add(#more);

    return RefreshIndicator(
      onRefresh: () => ref.read(notificationsProvider.notifier).refresh(),
      child: ListView.builder(
        physics: const AlwaysScrollableScrollPhysics(),
        padding: const EdgeInsets.only(bottom: VSpace.xxl),
        itemCount: rows.length,
        itemBuilder: (context, i) {
          final row = rows[i];
          if (row is String) {
            return Padding(
              padding: const EdgeInsets.fromLTRB(
                  VSpace.gutter + 4, VSpace.md, VSpace.gutter, VSpace.xs),
              child: Text(row,
                  style: context.tt.titleSmall
                      ?.copyWith(color: context.vc.textMuted)),
            );
          }
          if (row is AppNotification) return _Tile(item: row);
          return Padding(
            padding: const EdgeInsets.all(VSpace.md),
            child: Center(
              child: VButton(
                label: 'Xem thêm',
                variant: VButtonVariant.secondary,
                compact: true,
                onPressed: () =>
                    ref.read(notificationsProvider.notifier).loadMore(),
              ),
            ),
          );
        },
      ),
    );
  }
}

class _Tile extends ConsumerWidget {
  const _Tile({required this.item});
  final AppNotification item;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final c = context.vc;
    return InkWell(
      onTap: () {
        ref.read(notificationsProvider.notifier).markRead(item);
        final link = item.deepLink;
        if (link != null && link.startsWith('/')) context.push(link);
      },
      child: Container(
        color: item.read ? null : c.primarySoft.withValues(alpha: 0.5),
        padding: const EdgeInsets.symmetric(
            horizontal: VSpace.gutter + 4, vertical: VSpace.sm),
        child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Container(
            width: 42,
            height: 42,
            decoration:
                BoxDecoration(color: c.primarySoft, shape: BoxShape.circle),
            child: Icon(item.icon, size: 21, color: c.primaryText),
          ),
          const SizedBox(width: VSpace.sm),
          Expanded(
            child:
                Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(item.title,
                  maxLines: 2,
                  overflow: TextOverflow.ellipsis,
                  style: context.tt.titleSmall?.copyWith(
                      fontWeight:
                          item.read ? FontWeight.w600 : FontWeight.w800)),
              if (item.body != null) ...[
                const SizedBox(height: 2),
                Text(item.body!,
                    maxLines: 3,
                    overflow: TextOverflow.ellipsis,
                    style: context.tt.bodySmall),
              ],
              const SizedBox(height: 4),
              Text(timeAgo(item.createdAt),
                  style: context.tt.labelSmall?.copyWith(color: c.textMuted)),
            ]),
          ),
          if (!item.read)
            Padding(
              padding: const EdgeInsets.only(left: 8, top: 6),
              child: Container(
                key: const ValueKey('unread-dot'),
                width: 10,
                height: 10,
                decoration: const BoxDecoration(
                    color: VBrand.primary, shape: BoxShape.circle),
              ),
            ),
        ]),
      ),
    );
  }
}
