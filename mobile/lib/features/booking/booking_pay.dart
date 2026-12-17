import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../core/api/api_client.dart';
import '../../core/widgets/widgets.dart';
import 'booking_models.dart';
import 'booking_repository.dart';
import 'booking_screen.dart';

/// "Thanh toán" for an existing PENDING_PAYMENT booking with a live hold:
/// same `POST /payments` + PayOS launch as the booking flow, re-checks the
/// booking when the app resumes, and explains a 409 (hold gone).
class BookingPayButton extends ConsumerStatefulWidget {
  const BookingPayButton({super.key, required this.booking});
  final Booking booking;

  @override
  ConsumerState<BookingPayButton> createState() => _BookingPayButtonState();
}

class _BookingPayButtonState extends ConsumerState<BookingPayButton>
    with WidgetsBindingObserver {
  final String _key = newIdempotencyKey();
  bool _busy = false;
  bool _opened = false;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  void _refresh() {
    ref.invalidate(bookingProvider(widget.booking.id));
    ref.invalidate(bookingTimelineProvider(widget.booking.id));
    ref.invalidate(myBookingsProvider);
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed && _opened) _settle();
  }

  Future<void> _settle() async {
    await ref.read(bookingRepositoryProvider).syncPayment(widget.booking.id);
    if (mounted) _refresh();
  }

  Future<void> _pay() async {
    setState(() => _busy = true);
    try {
      final repo = ref.read(bookingRepositoryProvider);
      final payment = await repo.startPayment(widget.booking.id, _key);
      ref.invalidate(paymentModeProvider);
      final url = payment.checkoutUri;
      if (url != null) {
        _opened = true;
        await launchUrl(url, mode: LaunchMode.externalApplication);
      } else if (payment.isMock) {
        await repo.simulatePayment(payment.id);
        _refresh();
      }
    } catch (e) {
      if (mounted) {
        final conflict = e is ApiException && e.statusCode == 409;
        showSnack(
            context,
            conflict
                ? 'Hết hạn giữ phòng hoặc đơn không còn chờ thanh toán.'
                : bookingErrorText(e),
            error: true);
        if (conflict) _refresh();
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        mainAxisSize: MainAxisSize.min,
        children: [
          const PaymentModeNote(),
          VButton(
            label: 'Thanh toán',
            icon: Icons.payments_rounded,
            expand: true,
            loading: _busy,
            onPressed: _pay,
          ),
        ],
      );
}

/// Marks the demo mode, where paying moves no money. Real payments show nothing extra.
class PaymentModeNote extends ConsumerWidget {
  const PaymentModeNote({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    if (ref.watch(paymentModeProvider).valueOrNull != 'DEMO') {
      return const SizedBox.shrink();
    }
    return Container(
      margin: const EdgeInsets.only(bottom: 8),
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
      decoration: BoxDecoration(
        color: VBrand.warning.withValues(alpha: .12),
        border: Border.all(color: VBrand.warning.withValues(alpha: .5)),
        borderRadius: BorderRadius.circular(12),
      ),
      child: const Text('Thanh toán demo',
          style: TextStyle(fontWeight: FontWeight.w700, fontSize: 13)),
    );
  }
}
