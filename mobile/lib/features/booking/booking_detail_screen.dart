import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/providers.dart';
import '../../core/widgets/widgets.dart';
import 'booking_models.dart';
import 'booking_pay.dart';
import 'booking_repository.dart';
import 'booking_screen.dart';
import 'booking_widgets.dart';

/// One booking: summary, price breakdown, status timeline and cancel
/// (`GET /bookings/:id`, `GET /bookings/:id/timeline`, `POST /bookings/:id/cancel`).
class BookingDetailScreen extends ConsumerWidget {
  const BookingDetailScreen({super.key, required this.id});
  final String id;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    if (!ref.watch(sessionProvider).isAuthenticated) {
      return Scaffold(
        appBar: const VAppBar(title: 'Chi tiết đặt phòng'),
        body: SignInRequired(from: '/bookings/$id'),
      );
    }
    final booking = ref.watch(bookingProvider(id));
    Future<void> refresh() async {
      await ref.read(bookingRepositoryProvider).syncPayment(id);
      ref.invalidate(bookingProvider(id));
      ref.invalidate(bookingTimelineProvider(id));
      try {
        await ref.read(bookingProvider(id).future);
      } catch (_) {
        // The error is rendered by AsyncView.
      }
    }

    return Scaffold(
      appBar: const VAppBar(title: 'Chi tiết đặt phòng'),
      body: AsyncView<Booking>(
        value: booking,
        onRetry: () => ref.invalidate(bookingProvider(id)),
        loading: const SkeletonList(count: 3, itemHeight: 140),
        data: (b) => RefreshIndicator(
          onRefresh: refresh,
          child: _Body(booking: b),
        ),
      ),
      bottomNavigationBar: switch (booking.valueOrNull) {
        final b? when b.status.cancellable =>
          b.status == BookingStatus.pendingPayment && !b.holdExpired
              ? Column(mainAxisSize: MainAxisSize.min, children: [
                  Padding(
                      padding: const EdgeInsets.fromLTRB(
                          VSpace.gutter, VSpace.sm, VSpace.gutter, 0),
                      child: BookingPayButton(booking: b)),
                  _CancelBar(booking: b),
                ])
              : _CancelBar(booking: b),
        _ => null,
      },
    );
  }
}

class _Body extends ConsumerWidget {
  const _Body({required this.booking});
  final Booking booking;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final b = booking;
    final c = context.vc;
    final stay = ref.watch(stayIndexProvider).valueOrNull?[b.accommodationId];
    final timeline = ref.watch(bookingTimelineProvider(b.id));
    void onHoldExpired() {
      ref.invalidate(bookingProvider(b.id));
      ref.invalidate(myBookingsProvider);
    }

    return ListView(
      physics: const AlwaysScrollableScrollPhysics(),
      padding: const EdgeInsets.fromLTRB(
          VSpace.gutter, VSpace.md, VSpace.gutter, VSpace.xl),
      children: [
        VCard(
          shadow: false,
          onTap:
              stay == null ? null : () => context.push('/catalog/${stay.slug}'),
          child: Row(children: [
            NetImage(stay?.coverUrl,
                width: 72,
                height: 72,
                radius: VRadius.md,
                placeholderIcon: Icons.hotel_rounded,
                showPlaceholderLabel: false),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(stay?.name ?? 'Đơn đặt phòng',
                        maxLines: 2,
                        overflow: TextOverflow.ellipsis,
                        style: context.tt.titleMedium),
                    const SizedBox(height: 4),
                    Text('Mã ${b.code}', style: context.tt.bodySmall),
                    const SizedBox(height: 6),
                    StatusChip(
                        label: b.displayStatus.label,
                        color: b.displayStatus.color,
                        icon: b.displayStatus.icon),
                  ]),
            ),
            if (stay != null)
              Icon(Icons.chevron_right_rounded, color: c.textMuted),
          ]),
        ),
        if (b.status == BookingStatus.pendingPayment &&
            b.expiresAt != null) ...[
          const SizedBox(height: VSpace.sm),
          _Notice(
            icon: Icons.timer_outlined,
            color: VBrand.warning,
            text: b.holdExpired
                ? 'Hết hạn giữ phòng. Đơn này không còn thanh toán được, hãy đặt lại.'
                : 'Phòng được giữ đến ${formatDateTime(b.expiresAt)}. Hãy thanh toán trước thời hạn.',
            trailing: b.holdExpired
                ? null
                : HoldCountdown(
                    expiresAt: b.expiresAt!,
                    onExpired: onHoldExpired,
                    style: context.tt.labelMedium),
          ),
        ],
        if (b.cancelReason != null) ...[
          const SizedBox(height: VSpace.sm),
          _Notice(
              icon: Icons.info_outline_rounded,
              color: VBrand.danger,
              text: 'Lý do huỷ: ${b.cancelReason}'),
        ],
        const SizedBox(height: VSpace.sm),
        if (b.demoPayment) ...[
          const _Notice(
              icon: Icons.science_outlined,
              color: VBrand.warning,
              text: 'Thanh toán thử — không có tiền nào bị trừ.'),
          const SizedBox(height: VSpace.sm),
        ],
        SectionCard(
            title: 'Thanh toán',
            icon: Icons.receipt_long_rounded,
            child: BookingPriceBreakdown(booking: b)),
        const SizedBox(height: VSpace.sm),
        SectionCard(
          title: 'Khách liên hệ',
          icon: Icons.person_outline_rounded,
          child: Column(children: [
            if (b.guestName.isNotEmpty) InfoRow('Họ tên', b.guestName),
            if (b.guestEmail.isNotEmpty) InfoRow('Email', b.guestEmail),
            if (b.specialRequest != null) InfoRow('Yêu cầu', b.specialRequest!),
            if (b.createdAt != null)
              InfoRow('Đặt lúc', formatDateTime(b.createdAt)),
          ]),
        ),
        const SizedBox(height: VSpace.sm),
        SectionCard(
          title: 'Lịch sử trạng thái',
          icon: Icons.timeline_rounded,
          child: timeline.when(
            skipLoadingOnRefresh: true,
            loading: () => const Skeleton(height: 80, radius: VRadius.md),
            error: (e, _) => Text(errorMessage(e), style: context.tt.bodySmall),
            data: (events) => events.isEmpty
                ? Text('Chưa có sự kiện.', style: context.tt.bodySmall)
                : Column(children: [
                    for (final (i, e) in events.reversed.indexed)
                      _TimelineRow(event: e, last: i == events.length - 1),
                  ]),
          ),
        ),
      ],
    );
  }
}

class _Notice extends StatelessWidget {
  const _Notice(
      {required this.icon,
      required this.color,
      required this.text,
      this.trailing});
  final IconData icon;
  final Color color;
  final String text;
  final Widget? trailing;

  @override
  Widget build(BuildContext context) => Container(
        padding: const EdgeInsets.all(12),
        decoration: BoxDecoration(
            color: color.withValues(alpha: 0.12),
            borderRadius: BorderRadius.circular(VRadius.md)),
        child: Row(children: [
          Icon(icon, color: color, size: 18),
          const SizedBox(width: 8),
          Expanded(
            child:
                Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(text, style: context.tt.bodyMedium),
              if (trailing != null) trailing!,
            ]),
          ),
        ]),
      );
}

class _TimelineRow extends StatelessWidget {
  const _TimelineRow({required this.event, required this.last});
  final BookingEvent event;
  final bool last;

  @override
  Widget build(BuildContext context) {
    final c = context.vc;
    return IntrinsicHeight(
      child: Row(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        SizedBox(
          width: 20,
          child: Column(children: [
            const SizedBox(height: 4),
            Container(
                width: 12,
                height: 12,
                decoration: BoxDecoration(
                    color: event.to.color, shape: BoxShape.circle)),
            if (!last) Expanded(child: Container(width: 2, color: c.border)),
          ]),
        ),
        const SizedBox(width: 10),
        Expanded(
          child: Padding(
            padding: EdgeInsets.only(bottom: last ? 0 : 14),
            child:
                Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(event.to.label, style: context.tt.titleSmall),
              Text('${event.actorLabel} · ${formatDateTime(event.at)}',
                  style: context.tt.bodySmall),
              if (event.reason != null)
                Text(event.reason!,
                    style: context.tt.bodySmall?.copyWith(color: c.text)),
            ]),
          ),
        ),
      ]),
    );
  }
}

class _CancelBar extends ConsumerStatefulWidget {
  const _CancelBar({required this.booking});
  final Booking booking;

  @override
  ConsumerState<_CancelBar> createState() => _CancelBarState();
}

class _CancelBarState extends ConsumerState<_CancelBar> {
  bool _busy = false;

  Future<void> _cancel() async {
    final b = widget.booking;
    final reason = await showModalBottomSheet<String>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      builder: (_) =>
          _CancelSheet(confirmed: b.status == BookingStatus.confirmed),
    );
    if (reason == null || !mounted) return;
    setState(() => _busy = true);
    try {
      final updated =
          await ref.read(bookingRepositoryProvider).cancel(b.id, reason);
      ref.invalidate(bookingProvider(b.id));
      ref.invalidate(bookingTimelineProvider(b.id));
      ref.invalidate(myBookingsProvider);
      if (mounted) {
        showSnack(
            context,
            updated.status == BookingStatus.cancelRequested
                ? 'Đã gửi yêu cầu huỷ.'
                : 'Đã huỷ đơn đặt phòng.');
      }
    } catch (e) {
      if (mounted) showSnack(context, bookingErrorText(e), error: true);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => BottomActionBar(
        child: VButton(
          label: widget.booking.status == BookingStatus.confirmed
              ? 'Yêu cầu huỷ đặt phòng'
              : 'Huỷ đặt phòng',
          icon: Icons.cancel_outlined,
          variant: VButtonVariant.danger,
          expand: true,
          loading: _busy,
          onPressed: _cancel,
        ),
      );
}

class _CancelSheet extends StatefulWidget {
  const _CancelSheet({required this.confirmed});
  final bool confirmed;

  @override
  State<_CancelSheet> createState() => _CancelSheetState();
}

class _CancelSheetState extends State<_CancelSheet> {
  static const _reasons = [
    'Thay đổi kế hoạch',
    'Đặt nhầm ngày',
    'Tìm được chỗ khác',
    'Lý do khác'
  ];
  String _picked = _reasons.first;
  final _other = TextEditingController();

  @override
  void dispose() {
    _other.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final reason = _picked == 'Lý do khác' ? _other.text.trim() : _picked;
    return Padding(
      padding: EdgeInsets.fromLTRB(VSpace.gutter, VSpace.lg, VSpace.gutter,
          VSpace.lg + MediaQuery.viewInsetsOf(context).bottom),
      child: SingleChildScrollView(
        child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text('Huỷ đặt phòng?', style: context.tt.titleLarge),
              const SizedBox(height: 6),
              Text(
                widget.confirmed
                    ? 'Đơn đã được xác nhận: yêu cầu huỷ sẽ được chỗ ở xem xét theo chính sách của họ.'
                    : 'Đơn sẽ được huỷ ngay và phòng được trả lại.',
                style: context.tt.bodyMedium
                    ?.copyWith(color: context.vc.textMuted),
              ),
              const SizedBox(height: VSpace.md),
              Wrap(spacing: 8, runSpacing: 8, children: [
                for (final r in _reasons)
                  VChip(
                      label: r,
                      selected: r == _picked,
                      onTap: () => setState(() => _picked = r)),
              ]),
              if (_picked == 'Lý do khác') ...[
                const SizedBox(height: VSpace.sm),
                TextField(
                  controller: _other,
                  autofocus: true,
                  maxLength: 300,
                  onChanged: (_) => setState(() {}),
                  decoration: const InputDecoration(hintText: 'Nhập lý do'),
                ),
              ],
              const SizedBox(height: VSpace.md),
              Row(children: [
                Expanded(
                    child: VButton(
                        label: 'Giữ đơn',
                        variant: VButtonVariant.outline,
                        onPressed: () => Navigator.pop(context))),
                const SizedBox(width: 8),
                Expanded(
                  child: VButton(
                    label: 'Huỷ đơn',
                    variant: VButtonVariant.danger,
                    onPressed: reason.length < 2
                        ? null
                        : () => Navigator.pop(context, reason),
                  ),
                ),
              ]),
            ]),
      ),
    );
  }
}
