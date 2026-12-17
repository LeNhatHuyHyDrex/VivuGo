import 'package:flutter/material.dart';
import 'package:flutter_animate/flutter_animate.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../core/providers.dart';
import '../../core/widgets/widgets.dart';
import 'booking_models.dart';
import 'booking_repository.dart';
import 'booking_widgets.dart';

/// "Đặt bàn của tôi" (`GET /me/reservations`, cancel `POST /me/reservations/:id/cancel`),
/// web Profile → MyReservations.
class MyReservationsScreen extends ConsumerWidget {
  const MyReservationsScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final signedIn = ref.watch(sessionProvider).isAuthenticated;
    return Scaffold(
      appBar: const VAppBar(title: 'Đặt bàn của tôi'),
      body: !signedIn
          ? const SignInRequired(
              message: 'Đăng nhập để xem các đơn đặt bàn.',
              from: '/reservations')
          : const _List(),
    );
  }
}

class _List extends ConsumerWidget {
  const _List();

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final value = ref.watch(myReservationsProvider);
    Future<void> refresh() async {
      ref.invalidate(myReservationsProvider);
      await ref
          .read(myReservationsProvider.future)
          .catchError((_) => const <TableReservation>[]);
    }

    return AsyncView<List<TableReservation>>(
      value: value,
      onRetry: () => ref.invalidate(myReservationsProvider),
      loading: const SkeletonList(count: 3, itemHeight: 130),
      data: (list) => RefreshIndicator(
        onRefresh: refresh,
        child: list.isEmpty
            ? ListView(
                physics: const AlwaysScrollableScrollPhysics(),
                children: [
                    const SizedBox(height: 40),
                    EmptyView(
                      icon: Icons.restaurant_rounded,
                      title: 'Chưa có đơn đặt bàn',
                      message:
                          'Đặt bàn miễn phí tại các nhà hàng đối tác của VivuGo.',
                      actionLabel: 'Khám phá nhà hàng',
                      onAction: () => context.push('/explore?type=RESTAURANT'),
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
                  final card = ReservationCard(reservation: list[i]);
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

class ReservationCard extends ConsumerStatefulWidget {
  const ReservationCard({super.key, required this.reservation});
  final TableReservation reservation;

  @override
  ConsumerState<ReservationCard> createState() => _ReservationCardState();
}

class _ReservationCardState extends ConsumerState<ReservationCard> {
  bool _busy = false;

  Future<void> _cancel() async {
    final r = widget.reservation;
    final ok = await confirmDialog(
      context,
      title: 'Huỷ đặt bàn?',
      message:
          'Huỷ bàn ${r.partySize} khách lúc ${r.time} ngày ${formatDate(r.date)} tại ${r.restaurantName}.',
      confirmLabel: 'Huỷ đặt bàn',
      danger: true,
    );
    if (!ok || !mounted) return;
    setState(() => _busy = true);
    try {
      await ref.read(bookingRepositoryProvider).cancelReservation(r.id);
      await ref
          .refresh(myReservationsProvider.future)
          .catchError((_) => <TableReservation>[]);
      if (mounted) showSnack(context, 'Đã huỷ đặt bàn.');
    } catch (e) {
      if (mounted) showSnack(context, errorMessage(e), error: true);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final r = widget.reservation;
    final c = context.vc;
    return VCard(
      padding: const EdgeInsets.all(14),
      shadow: false,
      onTap: r.restaurantSlug == null
          ? null
          : () => context.push('/catalog/${r.restaurantSlug}'),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Container(
            width: 52,
            padding: const EdgeInsets.symmetric(vertical: 8),
            decoration: BoxDecoration(
                color: c.primarySoft,
                borderRadius: BorderRadius.circular(VRadius.md)),
            child: Column(children: [
              Text(r.date == null ? '--' : '${r.date!.day}',
                  style: context.tt.titleLarge?.copyWith(
                      color: c.primaryText,
                      fontWeight: FontWeight.w800,
                      height: 1)),
              Text(r.date == null ? '' : 'Th ${r.date!.month}',
                  style: context.tt.labelSmall?.copyWith(color: c.primaryText)),
            ]),
          ),
          const SizedBox(width: 12),
          Expanded(
            child:
                Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(r.restaurantName,
                  maxLines: 2,
                  overflow: TextOverflow.ellipsis,
                  style: context.tt.titleSmall),
              const SizedBox(height: 2),
              Text('${r.time} · ${r.partySize} khách · Mã ${r.code}',
                  style: context.tt.bodySmall),
              const SizedBox(height: 6),
              StatusChip(label: r.status.label, color: r.status.color),
            ]),
          ),
        ]),
        if (r.restaurantAddress != null && r.restaurantAddress!.isNotEmpty) ...[
          const SizedBox(height: 10),
          Row(children: [
            Icon(Icons.location_on_outlined, size: 15, color: c.textMuted),
            const SizedBox(width: 4),
            Expanded(
                child: Text(r.restaurantAddress!,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: context.tt.bodySmall)),
          ]),
        ],
        if (r.note != null) ...[
          const SizedBox(height: 6),
          Text('Ghi chú: ${r.note}', style: context.tt.bodySmall),
        ],
        if (r.partnerNote != null) ...[
          const SizedBox(height: 6),
          Text('Nhà hàng: ${r.partnerNote}',
              style: context.tt.bodySmall?.copyWith(color: c.text)),
        ],
        if (r.canCancel || r.restaurantPhone != null) ...[
          const SizedBox(height: 10),
          Row(mainAxisAlignment: MainAxisAlignment.end, children: [
            if (r.restaurantPhone != null)
              VButton(
                label: 'Gọi',
                icon: Icons.call_rounded,
                compact: true,
                variant: VButtonVariant.ghost,
                onPressed: () async {
                  final phone =
                      r.restaurantPhone!.replaceAll(RegExp(r'[^\d+]'), '');
                  if (phone.isEmpty) {
                    showSnack(context, 'Không mở được ứng dụng gọi điện.',
                        error: true);
                    return;
                  }
                  try {
                    final ok = await launchUrl(Uri(scheme: 'tel', path: phone));
                    if (!ok && context.mounted) {
                      showSnack(context, 'Không mở được ứng dụng gọi điện.',
                          error: true);
                    }
                  } catch (_) {
                    if (context.mounted) {
                      showSnack(context, 'Không mở được ứng dụng gọi điện.',
                          error: true);
                    }
                  }
                },
              ),
            if (r.canCancel)
              VButton(
                  label: 'Huỷ',
                  icon: Icons.close_rounded,
                  compact: true,
                  variant: VButtonVariant.danger,
                  loading: _busy,
                  onPressed: _cancel),
          ]),
        ],
      ]),
    );
  }
}
