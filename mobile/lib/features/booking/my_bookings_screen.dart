import 'package:flutter/material.dart';
import 'package:flutter_animate/flutter_animate.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/providers.dart';
import '../../core/widgets/widgets.dart';
import '../../data/catalog.dart';
import 'booking_models.dart';
import 'booking_repository.dart';
import 'booking_widgets.dart';

/// "Đặt phòng của tôi" (`GET /bookings`), web Profile/Dashboard bookings.
class MyBookingsScreen extends ConsumerWidget {
  const MyBookingsScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final signedIn = ref.watch(sessionProvider).isAuthenticated;
    return Scaffold(
      appBar: VAppBar(
        title: 'Đặt phòng của tôi',
        actions: [
          if (signedIn)
            IconButton(
              tooltip: 'Đặt bàn của tôi',
              icon: const Icon(Icons.restaurant_menu_rounded),
              onPressed: () => context.push('/reservations'),
            ),
        ],
      ),
      body: !signedIn
          ? const SignInRequired(
              message: 'Đăng nhập để xem các đơn đặt phòng.', from: '/bookings')
          : const _BookingList(),
    );
  }
}

class _BookingList extends ConsumerWidget {
  const _BookingList();

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final bookings = ref.watch(myBookingsProvider);
    final stays = ref.watch(stayIndexProvider).valueOrNull ??
        const <String, CatalogItem>{};
    Future<void> refresh() async {
      ref.invalidate(myBookingsProvider);
      await ref
          .read(myBookingsProvider.future)
          .catchError((_) => const <Booking>[]);
    }

    return AsyncView<List<Booking>>(
      value: bookings,
      onRetry: () => ref.invalidate(myBookingsProvider),
      loading: const SkeletonList(count: 3, itemHeight: 150),
      data: (list) => RefreshIndicator(
        onRefresh: refresh,
        child: list.isEmpty
            ? ListView(
                physics: const AlwaysScrollableScrollPhysics(),
                children: [
                    const SizedBox(height: 40),
                    EmptyView(
                      icon: Icons.hotel_outlined,
                      title: 'Chưa có đơn đặt phòng',
                      message: 'Tìm chỗ ở ưng ý và đặt ngay trên VivuGo.',
                      actionLabel: 'Tìm chỗ ở',
                      onAction: () => context.push('/stays'),
                    ),
                  ])
            : ListView.separated(
                physics: const AlwaysScrollableScrollPhysics(),
                padding: EdgeInsets.fromLTRB(
                  VSpace.gutter,
                  VSpace.gutter,
                  VSpace.gutter,
                  VSpace.gutter + MediaQuery.paddingOf(context).bottom,
                ),
                itemCount: list.length,
                separatorBuilder: (_, __) => const SizedBox(height: VSpace.sm),
                itemBuilder: (_, i) {
                  final card = BookingCard(
                      booking: list[i], stay: stays[list[i].accommodationId]);
                  return i < 6
                      ? card
                          .animate()
                          .fadeIn(duration: 250.ms, delay: (40 * i).ms)
                          .slideY(begin: .05)
                      : card;
                },
              ),
      ),
    );
  }
}

class BookingCard extends StatelessWidget {
  const BookingCard({super.key, required this.booking, this.stay});
  final Booking booking;
  final CatalogItem? stay;

  @override
  Widget build(BuildContext context) {
    final b = booking;
    final c = context.vc;
    return VCard(
      padding: const EdgeInsets.all(12),
      shadow: false,
      onTap: () => context.push('/bookings/${b.id}'),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Row(children: [
          NetImage(stay?.coverUrl,
              width: 64,
              height: 64,
              radius: VRadius.md,
              placeholderIcon: Icons.hotel_rounded,
              showPlaceholderLabel: false),
          const SizedBox(width: 12),
          Expanded(
            child:
                Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(stay?.name ?? 'Đơn ${b.code}',
                  maxLines: 2,
                  overflow: TextOverflow.ellipsis,
                  style: context.tt.titleSmall),
              const SizedBox(height: 4),
              Text('Mã ${b.code}', style: context.tt.bodySmall),
              const SizedBox(height: 6),
              StatusChip(
                  label: b.displayStatus.label,
                  color: b.displayStatus.color,
                  icon: b.displayStatus.icon),
            ]),
          ),
        ]),
        Divider(height: 20, color: c.border),
        Row(children: [
          Icon(Icons.calendar_month_rounded, size: 16, color: c.textMuted),
          const SizedBox(width: 6),
          Expanded(
            child: Text(stayRangeLabel(b.checkIn, b.checkOut, nights: b.nights),
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: context.tt.bodySmall?.copyWith(color: c.text)),
          ),
          const SizedBox(width: 8),
          Text(formatVnd(b.total, fallback: '—'),
              style: context.tt.labelLarge?.copyWith(
                  color: c.primaryText, fontWeight: FontWeight.w800)),
        ]),
      ]),
    );
  }
}
