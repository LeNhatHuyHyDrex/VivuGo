import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_animate/flutter_animate.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../core/api/api_client.dart';
import '../../core/providers.dart';
import '../../core/widgets/widgets.dart';
import '../../data/catalog.dart';
import 'booking_models.dart';
import 'booking_pay.dart';
import 'booking_repository.dart';
import 'booking_widgets.dart';

/// Stay booking flow (web `Stays/BookingWidget` + `bookingService.ts`):
/// room type → dates/guests with a live backend quote → contact → hold
/// (`POST /bookings`) → payment (`POST /payments`) → success.
class BookingScreen extends ConsumerWidget {
  const BookingScreen({super.key, required this.slug});
  final String slug;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    // Subscribe early so sign-in state is tracked while the item loads.
    ref.watch(sessionProvider);
    final detail = ref.watch(catalogDetailProvider(slug));
    return detail.when(
      skipLoadingOnRefresh: true,
      data: (item) {
        if (item.type != CatalogType.accommodation || !item.canBook) {
          return Scaffold(
            appBar: const VAppBar(title: 'Đặt phòng'),
            body: EmptyView(
              icon: Icons.event_busy_rounded,
              title: 'Chưa mở đặt phòng',
              message:
                  '${item.name} hiện chưa hỗ trợ đặt trực tiếp trên VivuGo.',
              actionLabel: 'Xem chỗ ở khác',
              onAction: () => context.push('/stays'),
            ),
          );
        }
        return BookingFlow(item: item);
      },
      loading: () => const Scaffold(
        appBar: VAppBar(title: 'Đặt phòng'),
        body: SkeletonList(count: 3, itemHeight: 140),
      ),
      error: (e, _) => Scaffold(
        appBar: const VAppBar(title: 'Đặt phòng'),
        body: ErrorView(
            error: e,
            onRetry: () => ref.invalidate(catalogDetailProvider(slug))),
      ),
    );
  }
}

/// Backend errors are partly English; show friendly Vietnamese text.
String bookingErrorText(Object error) {
  if (error is ApiException) {
    final m = error.message.toLowerCase();
    if (m.contains('inventory is unavailable')) {
      return 'Phòng vừa hết cho ngày đã chọn. Hãy đổi ngày hoặc loại phòng.';
    }
    if (m.contains('not configured')) return 'Loại phòng này chưa mở bán.';
    if (m.contains('invalid stay date')) {
      return 'Ngày lưu trú không hợp lệ (tối đa 30 đêm).';
    }
    if (m.contains('hold expired')) {
      return 'Thời gian giữ phòng đã hết. Hãy đặt lại.';
    }
    if (m.contains('not awaiting payment')) {
      return 'Đơn này không còn chờ thanh toán.';
    }
    if (error.statusCode == 409 && m.contains('payment')) {
      return 'Thời gian giữ phòng đã hết hoặc đơn không còn chờ thanh toán. Hãy đặt lại.';
    }
    if (m.contains('mock payment is disabled')) {
      return 'Thanh toán thử nghiệm không khả dụng trên máy chủ này.';
    }
    if (m.contains('payos payment provider is not configured')) {
      return 'Cổng thanh toán chưa được cấu hình.';
    }
    if (m.contains('cannot be cancelled')) {
      return 'Đơn này không thể huỷ ở trạng thái hiện tại.';
    }
    if (error.isUnauthorized) {
      return 'Phiên đăng nhập đã hết. Hãy đăng nhập lại.';
    }
  }
  return errorMessage(error);
}

class BookingFlow extends ConsumerStatefulWidget {
  const BookingFlow({super.key, required this.item});
  final CatalogItem item;

  @override
  ConsumerState<BookingFlow> createState() => _BookingFlowState();
}

enum _Step { room, contact, payment, done }

class _BookingFlowState extends ConsumerState<BookingFlow>
    with WidgetsBindingObserver {
  final _formKey = GlobalKey<FormState>();
  final _name = TextEditingController();
  final _email = TextEditingController();
  final _request = TextEditingController();

  _Step _step = _Step.room;
  String? _roomTypeId;
  late DateTime _checkIn;
  late DateTime _checkOut;
  int _guests = 2;
  int _rooms = 1;

  String _bookingKey = newIdempotencyKey();
  final String _paymentKey = newIdempotencyKey();
  bool _busy = false;
  String? _error;
  Booking? _booking;
  Payment? _payment;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    final today = DateUtils.dateOnly(DateTime.now());
    _checkIn = today.add(const Duration(days: 1));
    _checkOut = today.add(const Duration(days: 3));
    _prefillContact();
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _name.dispose();
    _email.dispose();
    _request.dispose();
    super.dispose();
  }

  CatalogItem get item => widget.item;

  /// Any change to the stay invalidates the previous create attempt key.
  void _change(VoidCallback fn) => setState(() {
        fn();
        _bookingKey = newIdempotencyKey();
        _error = null;
      });

  RoomType? _selectedRoom(List<RoomType> rooms) {
    if (rooms.isEmpty) return null;
    return rooms.firstWhere((r) => r.id == _roomTypeId,
        orElse: () => rooms.first);
  }

  QuoteArgs? _quoteArgs(RoomType? room) => room == null
      ? null
      : QuoteArgs(
          roomTypeId: room.id,
          checkIn: _checkIn,
          checkOut: _checkOut,
          rooms: _rooms);

  Future<void> _pickDates() async {
    final today = DateUtils.dateOnly(DateTime.now());
    final picked = await showDateRangePicker(
      context: context,
      firstDate: today,
      lastDate: today.add(const Duration(days: 365)),
      initialDateRange: DateTimeRange(start: _checkIn, end: _checkOut),
      helpText: 'Chọn ngày nhận và trả phòng',
      saveText: 'Xong',
    );
    if (!mounted || picked == null) return;
    var end = picked.end;
    if (!end.isAfter(picked.start)) {
      end = picked.start.add(const Duration(days: 1));
    }
    if (end.difference(picked.start).inDays > 30) {
      if (mounted) showSnack(context, 'Mỗi đơn tối đa 30 đêm.', error: true);
      return;
    }
    _change(() {
      _checkIn = DateUtils.dateOnly(picked.start);
      _checkOut = DateUtils.dateOnly(end);
    });
  }

  /// Fill name/email from the session without overwriting what the user typed.
  void _prefillContact() {
    final profile = ref.read(sessionProvider).profile;
    if (profile == null) return;
    if (_name.text.trim().isEmpty) _name.text = profile.displayName ?? '';
    if (_email.text.trim().isEmpty) _email.text = profile.email ?? '';
  }

  /// Pushes the auth screen over this one (the form state stays alive) and,
  /// once signed in, continues to the contact step if the stay is available.
  Future<void> _requireSignIn(RoomType? room) async {
    final ok = await context.push<bool>(
        '/auth?from=${Uri.encodeComponent('/booking/${item.slug}')}');
    if (ok != true ||
        !await ref.read(sessionProvider).waitUntilReady() ||
        !mounted) {
      return;
    }
    _prefillContact();
    final args = room == null ? null : _quoteArgs(room);
    final q =
        args == null ? null : ref.read(stayQuoteProvider(args)).valueOrNull;
    if (q != null && q.available && _step == _Step.room) {
      setState(() {
        _step = _Step.contact;
        _error = null;
      });
    }
  }

  Future<void> _create(RoomType room) async {
    if (!(_formKey.currentState?.validate() ?? false)) return;
    FocusScope.of(context).unfocus();
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final booking = await ref.read(bookingRepositoryProvider).create(
            idempotencyKey: _bookingKey,
            accommodationId: item.id,
            roomTypeId: room.id,
            checkIn: _checkIn,
            checkOut: _checkOut,
            adults: _guests,
            rooms: _rooms,
            guestName: _name.text.trim(),
            guestEmail: _email.text.trim(),
            specialRequest: _request.text.trim(),
          );
      ref.invalidate(myBookingsProvider);
      if (!mounted) return;
      setState(() {
        _booking = booking;
        _step = _Step.payment;
      });
    } catch (e) {
      if (mounted) setState(() => _error = bookingErrorText(e));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _startPayment() async {
    final booking = _booking;
    if (booking == null) return;
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final payment = await ref
          .read(bookingRepositoryProvider)
          .startPayment(booking.id, _paymentKey);
      if (!mounted) return;
      ref.invalidate(paymentModeProvider);
      setState(() => _payment = payment);
      final url = payment.checkoutUri;
      if (url != null) {
        await launchUrl(url, mode: LaunchMode.externalApplication);
      }
    } catch (e) {
      if (mounted) {
        setState(() => _error = e is ApiException && e.statusCode == 409
            ? 'Hết hạn giữ phòng hoặc đơn không còn chờ thanh toán. Hãy đặt lại.'
            : bookingErrorText(e));
      }
      if (e is ApiException && e.statusCode == 409) {
        await _syncAfterConflict(booking.id);
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  /// A 409 from payments means the hold is gone: re-read the booking so the UI shows the real state.
  Future<void> _syncAfterConflict(String id) async {
    try {
      final fresh = await ref.read(bookingRepositoryProvider).booking(id);
      ref.invalidate(myBookingsProvider);
      if (mounted) setState(() => _booking = fresh);
    } catch (_) {
      // Keep the message above; the user can reopen the order.
    }
  }

  Future<void> _simulate() async {
    final payment = _payment;
    if (payment == null) return;
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await ref.read(bookingRepositoryProvider).simulatePayment(payment.id);
      await _refreshBooking();
    } catch (e) {
      if (mounted) setState(() => _error = bookingErrorText(e));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  /// After an external checkout: re-read the booking status from the backend.
  Future<void> _refreshBooking() async {
    final booking = _booking;
    if (booking == null) return;
    final repo = ref.read(bookingRepositoryProvider);
    await repo.syncPayment(booking.id);
    final fresh = await repo.booking(booking.id);
    ref.invalidate(myBookingsProvider);
    if (!mounted) return;
    setState(() {
      _booking = fresh;
      if (fresh.status == BookingStatus.paid ||
          fresh.status == BookingStatus.confirmed) {
        _step = _Step.done;
      }
    });
    if (_step != _Step.done && mounted) {
      showSnack(context,
          'Chưa ghi nhận thanh toán. Trạng thái: ${fresh.status.label}.',
          error: true);
    }
  }

  /// Back from the PayOS page in the browser: re-read the booking quietly so the
  /// success screen appears without tapping "Tôi đã thanh toán".
  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state != AppLifecycleState.resumed ||
        _step != _Step.payment ||
        _booking == null ||
        _busy) {
      return;
    }
    unawaited(() async {
      try {
        final fresh =
            await ref.read(bookingRepositoryProvider).booking(_booking!.id);
        ref.invalidate(myBookingsProvider);
        if (!mounted) return;
        if (fresh.status == BookingStatus.paid ||
            fresh.status == BookingStatus.confirmed) {
          setState(() {
            _booking = fresh;
            _step = _Step.done;
          });
        }
      } catch (_) {
        // Silent: the manual "Tôi đã thanh toán" button still works.
      }
    }());
  }

  Future<void> _checkPaid() async {
    setState(() => _busy = true);
    try {
      await _refreshBooking();
    } catch (e) {
      if (mounted) setState(() => _error = bookingErrorText(e));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  void _back() {
    switch (_step) {
      case _Step.contact:
        setState(() {
          _step = _Step.room;
          _error = null;
        });
      default:
        context.pop();
    }
  }

  @override
  Widget build(BuildContext context) {
    // The profile can arrive after sign-in: fill only still-empty contact fields.
    ref.listen(sessionProvider, (_, __) => _prefillContact());
    final roomsAsync = ref.watch(roomTypesProvider(item.id));
    final rooms = roomsAsync.valueOrNull ?? const <RoomType>[];
    final room = _selectedRoom(rooms);
    final args = _quoteArgs(room);
    final quote = args == null ? null : ref.watch(stayQuoteProvider(args));

    return PopScope(
      canPop: _step != _Step.contact,
      onPopInvokedWithResult: (didPop, _) {
        if (!didPop) _back();
      },
      child: Scaffold(
        appBar: AppBar(
          title:
              Text(_step == _Step.done ? 'Đặt phòng thành công' : 'Đặt phòng'),
          leading: _step == _Step.done
              ? IconButton(
                  icon: const Icon(Icons.close_rounded),
                  onPressed: () => context.pop())
              : IconButton(
                  icon: const Icon(Icons.arrow_back_rounded), onPressed: _back),
          bottom: _step == _Step.done
              ? null
              : PreferredSize(
                  preferredSize: const Size.fromHeight(44),
                  child: _StepHeader(step: _step.index)),
        ),
        body: roomsAsync.when(
          skipLoadingOnRefresh: true,
          loading: () => const SkeletonList(count: 3, itemHeight: 120),
          error: (e, _) => ErrorView(
              error: e,
              onRetry: () => ref.invalidate(roomTypesProvider(item.id))),
          data: (list) => list.isEmpty
              ? EmptyView(
                  icon: Icons.bed_outlined,
                  title: 'Chưa mở bán phòng',
                  message:
                      'Chỗ ở này chưa có loại phòng nào mở bán trên VivuGo.',
                  actionLabel: 'Xem chỗ ở khác',
                  onAction: () => context.push('/stays'),
                )
              : AnimatedSwitcher(
                  duration: const Duration(milliseconds: 250),
                  switchInCurve: Curves.easeOut,
                  child: KeyedSubtree(
                    key: ValueKey(_step),
                    child: switch (_step) {
                      _Step.room => _roomStep(list, room!, quote),
                      _Step.contact => _contactStep(room!, quote),
                      _Step.payment => _paymentStep(),
                      _Step.done => _doneStep(),
                    },
                  ),
                ),
        ),
        bottomNavigationBar:
            rooms.isEmpty || room == null ? null : _bottomBar(room, quote),
      ),
    );
  }

  // ─── Step 1: room, dates, guests ───

  Widget _roomStep(
      List<RoomType> list, RoomType room, AsyncValue<StayQuote>? quote) {
    final maxRooms = room.totalUnits.clamp(1, 5);
    final maxGuests = (room.maxOccupancy * _rooms).clamp(1, 40);
    return ListView(
      padding: const EdgeInsets.fromLTRB(
          VSpace.gutter, VSpace.md, VSpace.gutter, VSpace.xl),
      children: [
        _StayHeader(item: item),
        const SizedBox(height: VSpace.lg),
        Text('Chọn loại phòng', style: context.tt.titleMedium),
        const SizedBox(height: VSpace.sm),
        for (final (i, r) in list.indexed)
          Padding(
            padding: const EdgeInsets.only(bottom: VSpace.sm),
            child: _RoomCard(
              room: r,
              checkIn: _checkIn,
              checkOut: _checkOut,
              selected: r.id == room.id,
              onTap: () => _change(() {
                _roomTypeId = r.id;
                _rooms = _rooms.clamp(1, r.totalUnits.clamp(1, 5));
                _guests = _guests.clamp(1, r.maxOccupancy * _rooms);
              }),
            )
                .animate()
                .fadeIn(duration: 250.ms, delay: (40 * i.clamp(0, 6)).ms)
                .slideY(begin: .05),
          ),
        const SizedBox(height: VSpace.sm),
        SectionCard(
          title: 'Thời gian lưu trú',
          icon: Icons.calendar_month_rounded,
          child: TapScale(
            onTap: _pickDates,
            child: Row(children: [
              Expanded(child: _DateBox(label: 'Nhận phòng', date: _checkIn)),
              Padding(
                padding: const EdgeInsets.symmetric(horizontal: 8),
                child: Icon(Icons.arrow_forward_rounded,
                    size: 18, color: context.vc.textMuted),
              ),
              Expanded(child: _DateBox(label: 'Trả phòng', date: _checkOut)),
            ]),
          ),
        ),
        const SizedBox(height: VSpace.sm),
        SectionCard(
          title: 'Khách & phòng',
          icon: Icons.people_alt_rounded,
          child: Column(children: [
            _CounterRow(
              label: 'Số khách',
              hint: 'Tối đa ${room.maxOccupancy} khách/phòng',
              value: _guests.clamp(1, maxGuests),
              max: maxGuests,
              onChanged: (v) => setState(() => _guests = v),
            ),
            Divider(height: 20, color: context.vc.border),
            _CounterRow(
              label: 'Số phòng',
              hint: room.totalUnits > 0
                  ? 'Loại phòng có ${room.totalUnits} phòng'
                  : null,
              value: _rooms,
              max: maxRooms,
              onChanged: (v) => _change(() {
                _rooms = v;
                _guests = _guests.clamp(1, room.maxOccupancy * v);
              }),
            ),
          ]),
        ),
        const SizedBox(height: VSpace.sm),
        if (quote != null)
          _QuoteCard(
              quote: quote,
              rooms: _rooms,
              onRetry: () =>
                  ref.invalidate(stayQuoteProvider(_quoteArgs(room)!))),
        if (!ref.watch(sessionProvider).isAuthenticated) ...[
          const SizedBox(height: VSpace.sm),
          Row(children: [
            Icon(Icons.info_outline_rounded,
                size: 16, color: context.vc.textMuted),
            const SizedBox(width: 6),
            Expanded(
                child: Text(
                    'Bạn cần đăng nhập để giữ phòng và thanh toán qua VivuGo.',
                    style: context.tt.bodySmall)),
          ]),
        ],
      ],
    );
  }

  // ─── Step 2: contact ───

  Widget _contactStep(RoomType room, AsyncValue<StayQuote>? quote) {
    final q = quote?.valueOrNull;
    return Form(
      key: _formKey,
      child: ListView(
        keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
        padding: EdgeInsets.fromLTRB(VSpace.gutter, VSpace.md, VSpace.gutter,
            VSpace.xl + MediaQuery.viewInsetsOf(context).bottom),
        children: [
          SectionCard(
            title: 'Tóm tắt',
            icon: Icons.receipt_long_rounded,
            child: Column(children: [
              InfoRow('Chỗ ở', item.name),
              InfoRow('Loại phòng', room.name),
              InfoRow('Thời gian', stayRangeLabel(_checkIn, _checkOut)),
              InfoRow('Khách', '$_guests khách · $_rooms phòng'),
              if (q?.subtotal != null) ...[
                Divider(height: 20, color: context.vc.border),
                InfoRow('Tổng cộng', formatVnd(q!.subtotal),
                    strong: true, valueColor: context.vc.primaryText),
              ],
            ]),
          ),
          const SizedBox(height: VSpace.lg),
          Text('Thông tin liên hệ', style: context.tt.titleMedium),
          const SizedBox(height: 4),
          Text('Chỗ ở sẽ liên hệ qua thông tin này.',
              style: context.tt.bodySmall),
          const SizedBox(height: VSpace.md),
          TextFormField(
            controller: _name,
            textInputAction: TextInputAction.next,
            textCapitalization: TextCapitalization.words,
            autofillHints: const [AutofillHints.name],
            decoration: const InputDecoration(
                labelText: 'Họ và tên',
                prefixIcon: Icon(Icons.person_outline_rounded)),
            validator: (v) =>
                (v ?? '').trim().length < 2 ? 'Hãy nhập họ tên' : null,
          ),
          const SizedBox(height: VSpace.sm),
          TextFormField(
            controller: _email,
            keyboardType: TextInputType.emailAddress,
            textInputAction: TextInputAction.next,
            autofillHints: const [AutofillHints.email],
            decoration: const InputDecoration(
                labelText: 'Email',
                prefixIcon: Icon(Icons.alternate_email_rounded)),
            validator: (v) =>
                RegExp(r'^[^@\s]+@[^@\s]+\.[^@\s]+$').hasMatch((v ?? '').trim())
                    ? null
                    : 'Email chưa đúng',
          ),
          const SizedBox(height: VSpace.sm),
          TextFormField(
            controller: _request,
            maxLines: 3,
            maxLength: 500,
            decoration: const InputDecoration(
              labelText: 'Yêu cầu đặc biệt (tuỳ chọn)',
              hintText: 'Nhận phòng sớm, giường phụ…',
              alignLabelWithHint: true,
            ),
          ),
          if (_error != null) _ErrorBanner(_error!),
          const SizedBox(height: VSpace.sm),
          Text(
              'Phòng được giữ trong thời gian ngắn để bạn thanh toán. Quá hạn, đơn sẽ tự huỷ.',
              style: context.tt.bodySmall),
        ],
      ),
    );
  }

  // ─── Step 3: payment ───

  Widget _paymentStep() {
    final b = _booking!;
    final p = _payment;
    return ListView(
      padding: const EdgeInsets.fromLTRB(
          VSpace.gutter, VSpace.md, VSpace.gutter, VSpace.xl),
      children: [
        VCard(
          gradient: VBrand.gradient,
          border: false,
          child:
              Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            const Text('Đã giữ phòng',
                style: TextStyle(
                    color: VBrand.onPrimary, fontWeight: FontWeight.w700)),
            const SizedBox(height: 4),
            Text(b.code,
                style: const TextStyle(
                    color: VBrand.onPrimary,
                    fontSize: 22,
                    fontWeight: FontWeight.w800,
                    letterSpacing: 0.5)),
            if (b.expiresAt != null) ...[
              const SizedBox(height: 6),
              if (b.holdLapsed)
                const Text('Hết hạn giữ phòng',
                    style: TextStyle(
                        color: Color(0xCC04201F),
                        fontSize: 13,
                        fontWeight: FontWeight.w700))
              else ...[
                Text('Giữ phòng đến ${formatDateTime(b.expiresAt)}',
                    style: const TextStyle(
                        color: Color(0xCC04201F), fontSize: 13)),
                HoldCountdown(
                  expiresAt: b.expiresAt!,
                  onExpired: () => setState(() {}),
                  style: const TextStyle(
                      color: Color(0xCC04201F),
                      fontSize: 13,
                      fontWeight: FontWeight.w700),
                ),
              ],
            ],
          ]),
        )
            .animate()
            .fadeIn(duration: 250.ms)
            .scale(begin: const Offset(.97, .97)),
        const SizedBox(height: VSpace.md),
        SectionCard(
          title: 'Chi tiết thanh toán',
          icon: Icons.receipt_long_rounded,
          child: BookingPriceBreakdown(booking: b),
        ),
        const SizedBox(height: VSpace.md),
        if (!b.holdLapsed) const PaymentModeNote(),
        if (p != null && !b.holdLapsed)
          SectionCard(
            title: 'Phiên thanh toán',
            icon: Icons.account_balance_wallet_rounded,
            child:
                Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              InfoRow('Mã giao dịch', p.orderCode.isEmpty ? '—' : p.orderCode),
              InfoRow('Số tiền', formatVnd(p.amount)),
              const SizedBox(height: 8),
              if (p.isMock && p.checkoutUrl == null) ...[
                Text(
                    'Máy chủ đang ở chế độ thanh toán thử nghiệm. Không có tiền thật được trừ.',
                    style: context.tt.bodySmall),
                const SizedBox(height: VSpace.sm),
                VButton(
                  label: 'Xác nhận thanh toán thử',
                  icon: Icons.science_outlined,
                  variant: VButtonVariant.secondary,
                  loading: _busy,
                  expand: true,
                  onPressed: _simulate,
                ),
              ] else ...[
                Text(
                    p.isMock
                        ? 'Bấm xác nhận trên trang thanh toán thử rồi quay lại đây.'
                        : 'Hoàn tất thanh toán trên cổng thanh toán rồi quay lại đây.',
                    style: context.tt.bodySmall),
                const SizedBox(height: VSpace.sm),
                Row(children: [
                  if (p.checkoutUrl != null)
                    Expanded(
                      child: VButton(
                        label: 'Mở cổng',
                        icon: Icons.open_in_new_rounded,
                        variant: VButtonVariant.outline,
                        compact: true,
                        onPressed: () async {
                          final uri = p.checkoutUri;
                          if (uri == null) {
                            showSnack(
                                context, 'Không mở được trang thanh toán.',
                                error: true);
                            return;
                          }
                          try {
                            final ok = await launchUrl(uri,
                                mode: LaunchMode.externalApplication);
                            if (!ok && mounted) {
                              showSnack(
                                  context, 'Không mở được trang thanh toán.',
                                  error: true);
                            }
                          } catch (_) {
                            if (mounted) {
                              showSnack(
                                  context, 'Không mở được trang thanh toán.',
                                  error: true);
                            }
                          }
                        },
                      ),
                    ),
                  if (p.checkoutUrl != null) const SizedBox(width: 8),
                  Expanded(
                    child: VButton(
                        label: 'Tôi đã thanh toán',
                        compact: true,
                        loading: _busy,
                        onPressed: _checkPaid),
                  ),
                ]),
              ],
            ]),
          ),
        if (_error != null) _ErrorBanner(_error!),
        const SizedBox(height: VSpace.sm),
        Center(
          child: TextButton(
            onPressed: () => context.pushReplacement('/bookings/${b.id}'),
            child: const Text('Thanh toán sau · xem đơn'),
          ),
        ),
      ],
    );
  }

  Widget _doneStep() {
    final b = _booking!;
    return ListView(
      padding: const EdgeInsets.all(VSpace.gutter),
      children: [
        const SizedBox(height: VSpace.xl),
        Center(
          child: Container(
            width: 96,
            height: 96,
            decoration: const BoxDecoration(
                gradient: VBrand.gradient, shape: BoxShape.circle),
            child: const Icon(Icons.check_rounded,
                size: 56, color: VBrand.onPrimary),
          ).animate().scale(duration: 400.ms, curve: Curves.easeOutBack),
        ),
        const SizedBox(height: VSpace.lg),
        Text('Đặt phòng thành công!',
            textAlign: TextAlign.center, style: context.tt.headlineSmall),
        const SizedBox(height: VSpace.xs),
        Text('Mã đặt phòng ${b.code} · ${b.status.label}',
            textAlign: TextAlign.center,
            style:
                context.tt.bodyMedium?.copyWith(color: context.vc.textMuted)),
        const SizedBox(height: VSpace.xl),
        SectionCard(
          title: item.name,
          icon: Icons.hotel_rounded,
          child: Column(children: [
            InfoRow('Thời gian',
                stayRangeLabel(b.checkIn, b.checkOut, nights: b.nights)),
            InfoRow('Phòng', '${b.rooms} phòng · ${b.adults} khách'),
            InfoRow('Đã thanh toán', formatVnd(b.total),
                strong: true, valueColor: context.vc.primaryText),
          ]),
        ),
        const SizedBox(height: VSpace.lg),
        VButton(
            label: 'Về trang chủ',
            variant: VButtonVariant.outline,
            expand: true,
            onPressed: () => context.go('/home')),
      ],
    );
  }

  // ─── Bottom CTA ───

  Widget _bottomBar(RoomType room, AsyncValue<StayQuote>? quote) {
    final signedIn = ref.watch(sessionProvider).isAuthenticated;
    final q = quote?.valueOrNull;
    final checking = quote?.isLoading ?? false;
    Widget summary(String label, String value) => Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(label, style: context.tt.bodySmall),
            Text(value,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: context.tt.titleMedium?.copyWith(
                    color: context.vc.primaryText,
                    fontWeight: FontWeight.w800)),
          ],
        );

    final (Widget left, Widget button) = switch (_step) {
      _Step.room => (
          checking
              ? summary('Đang kiểm tra…', '—')
              : q == null
                  ? summary('Tổng', '—')
                  : q.available
                      ? summary('${q.nights} đêm · $_rooms phòng',
                          formatVnd(q.subtotal, fallback: 'Chưa có giá'))
                      : summary('Ngày đã chọn', 'Hết phòng'),
          VButton(
            label: signedIn ? 'Tiếp tục' : 'Đăng nhập để đặt',
            icon: signedIn ? Icons.arrow_forward_rounded : Icons.login_rounded,
            onPressed: !signedIn
                ? () => _requireSignIn(room)
                : (q != null && q.available && !checking)
                    ? () => setState(() {
                          _step = _Step.contact;
                          _error = null;
                        })
                    : null,
          ),
        ),
      _Step.contact => (
          summary('Tổng cộng', formatVnd(q?.subtotal, fallback: '—')),
          VButton(
              label: 'Giữ phòng',
              icon: Icons.lock_clock_rounded,
              loading: _busy,
              onPressed: () => _create(room)),
        ),
      _Step.payment when _booking?.holdLapsed == true => (
          summary('Hết hạn giữ phòng', 'Đơn không còn thanh toán được'),
          VButton(
            label: 'Đặt lại',
            icon: Icons.refresh_rounded,
            onPressed: () => context.pushReplacement('/booking/${item.slug}'),
          ),
        ),
      _Step.payment => (
          summary('Cần thanh toán', formatVnd(_booking?.total)),
          _payment == null
              ? VButton(
                  label: 'Thanh toán',
                  icon: Icons.payments_rounded,
                  loading: _busy,
                  onPressed: _startPayment)
              : VButton(
                  label: 'Kiểm tra',
                  icon: Icons.refresh_rounded,
                  loading: _busy,
                  variant: VButtonVariant.secondary,
                  onPressed: _checkPaid),
        ),
      _Step.done => (
          summary('Mã đặt phòng', _booking?.code ?? ''),
          VButton(
            label: 'Xem đơn',
            icon: Icons.receipt_long_rounded,
            onPressed: () =>
                context.pushReplacement('/bookings/${_booking!.id}'),
          ),
        ),
    };

    return BottomActionBar(
      child: Row(children: [
        Expanded(child: left),
        const SizedBox(width: VSpace.sm),
        Flexible(child: button),
      ]),
    );
  }
}

// ─── Pieces ───

class _StepHeader extends StatelessWidget {
  const _StepHeader({required this.step});
  final int step;

  @override
  Widget build(BuildContext context) {
    const labels = ['Phòng', 'Thông tin', 'Thanh toán'];
    final c = context.vc;
    return Padding(
      padding: const EdgeInsets.fromLTRB(VSpace.gutter, 0, VSpace.gutter, 10),
      child: Row(children: [
        for (var i = 0; i < labels.length; i++) ...[
          if (i > 0)
            AnimatedContainer(
              duration: const Duration(milliseconds: 250),
              width: 14,
              height: 2,
              margin: const EdgeInsets.symmetric(horizontal: 6),
              color: i <= step ? VBrand.primary : c.border,
            ),
          AnimatedContainer(
            duration: const Duration(milliseconds: 250),
            width: 24,
            height: 24,
            alignment: Alignment.center,
            decoration: BoxDecoration(
              shape: BoxShape.circle,
              gradient: i <= step ? VBrand.gradient : null,
              color: i <= step ? null : c.surface2,
            ),
            child: i < step
                ? const Icon(Icons.check_rounded,
                    size: 14, color: VBrand.onPrimary)
                : Text('${i + 1}',
                    style: context.tt.labelSmall?.copyWith(
                        color: i <= step ? VBrand.onPrimary : c.textMuted)),
          ),
          const SizedBox(width: 6),
          Flexible(
            child: Text(labels[i],
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: context.tt.labelMedium
                    ?.copyWith(color: i <= step ? c.text : c.textMuted)),
          ),
        ],
      ]),
    );
  }
}

class _StayHeader extends StatelessWidget {
  const _StayHeader({required this.item});
  final CatalogItem item;

  @override
  Widget build(BuildContext context) => Row(children: [
        NetImage(item.coverUrl,
            width: 72,
            height: 72,
            radius: VRadius.md,
            placeholderIcon: Icons.hotel_rounded,
            showPlaceholderLabel: false),
        const SizedBox(width: 12),
        Expanded(
          child:
              Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text(item.name,
                maxLines: 2,
                overflow: TextOverflow.ellipsis,
                style: context.tt.titleMedium),
            const SizedBox(height: 4),
            Text(
                item.location.isEmpty
                    ? (item.accommodationTypeLabel ?? 'Lưu trú')
                    : item.location,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: context.tt.bodySmall),
          ]),
        ),
      ]);
}

class _RoomCard extends ConsumerWidget {
  const _RoomCard(
      {required this.room,
      required this.checkIn,
      required this.checkOut,
      required this.selected,
      required this.onTap});
  final RoomType room;
  final DateTime checkIn;
  final DateTime checkOut;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final c = context.vc;
    // Show what these dates actually cost, not the room's everyday base price.
    final nights = ref
            .watch(stayQuoteProvider(QuoteArgs(
                roomTypeId: room.id,
                checkIn: checkIn,
                checkOut: checkOut,
                rooms: 1)))
            .valueOrNull
            ?.days
            .map((d) => d.price)
            .whereType<double>()
            .toList() ??
        const <double>[];
    final sorted = [...nights]..sort();
    final price = sorted.isEmpty
        ? formatVnd(room.basePrice, fallback: 'Liên hệ')
        : sorted.first == sorted.last
            ? formatVnd(sorted.first)
            : '${formatVnd(sorted.first)} – ${formatVnd(sorted.last)}';
    final meta = [
      'Tối đa ${room.maxOccupancy} khách',
      if (room.bedConfig != null) room.bedConfig!,
      if (room.sizeSqm != null) '${room.sizeSqm!.round()} m²',
    ].join(' · ');
    return TapScale(
      onTap: onTap,
      haptic: true,
      child: AnimatedContainer(
        duration: const Duration(milliseconds: 200),
        padding: const EdgeInsets.all(14),
        decoration: BoxDecoration(
          color: selected ? c.primarySoft : c.surface,
          borderRadius: BorderRadius.circular(VRadius.lg),
          border: Border.all(
              color: selected ? VBrand.primary : c.border,
              width: selected ? 1.6 : 1),
        ),
        child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Padding(
            padding: const EdgeInsets.only(top: 2),
            child: Icon(
                selected
                    ? Icons.radio_button_checked_rounded
                    : Icons.radio_button_off_rounded,
                size: 22,
                color: selected ? VBrand.primaryDeep : c.textMuted),
          ),
          const SizedBox(width: 10),
          Expanded(
            child:
                Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(room.name, style: context.tt.titleSmall),
              const SizedBox(height: 2),
              Text(meta, style: context.tt.bodySmall),
              if (room.amenities.isNotEmpty) ...[
                const SizedBox(height: 6),
                Wrap(spacing: 6, runSpacing: 6, children: [
                  for (final a in room.amenities.take(4))
                    VBadge(a, color: c.textMuted, background: c.surface2),
                ]),
              ],
            ]),
          ),
          const SizedBox(width: 8),
          Column(crossAxisAlignment: CrossAxisAlignment.end, children: [
            Text(price,
                style: context.tt.labelLarge?.copyWith(
                    color: c.primaryText, fontWeight: FontWeight.w800)),
            if (room.basePrice != null)
              Text('/đêm', style: context.tt.bodySmall),
          ]),
        ]),
      ),
    );
  }
}

class _DateBox extends StatelessWidget {
  const _DateBox({required this.label, required this.date});
  final String label;
  final DateTime date;

  @override
  Widget build(BuildContext context) => Container(
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
        decoration: BoxDecoration(
            color: context.vc.surface2,
            borderRadius: BorderRadius.circular(VRadius.md)),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text(label, style: context.tt.bodySmall),
          const SizedBox(height: 2),
          FittedBox(
            fit: BoxFit.scaleDown,
            alignment: Alignment.centerLeft,
            child: Text(formatWeekday(date), style: context.tt.titleSmall),
          ),
        ]),
      );
}

class _CounterRow extends StatelessWidget {
  const _CounterRow(
      {required this.label,
      required this.value,
      required this.max,
      required this.onChanged,
      this.hint});
  final String label;
  final String? hint;
  final int value;
  final int max;
  final ValueChanged<int> onChanged;

  @override
  Widget build(BuildContext context) => Row(children: [
        Expanded(
          child:
              Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text(label, style: context.tt.titleSmall),
            if (hint != null) Text(hint!, style: context.tt.bodySmall),
          ]),
        ),
        Stepper2(value: value, min: 1, max: max, onChanged: onChanged),
      ]);
}

class _QuoteCard extends StatelessWidget {
  const _QuoteCard(
      {required this.quote, required this.rooms, required this.onRetry});
  final AsyncValue<StayQuote> quote;
  final int rooms;
  final VoidCallback onRetry;

  @override
  Widget build(BuildContext context) {
    final c = context.vc;
    return SectionCard(
      title: 'Giá & tình trạng phòng',
      icon: Icons.sell_outlined,
      trailing: quote.isLoading
          ? const SizedBox(
              width: 16,
              height: 16,
              child: CircularProgressIndicator(strokeWidth: 2))
          : null,
      child: quote.when(
        skipLoadingOnReload: false,
        loading: () => const Skeleton(height: 60, radius: VRadius.md),
        error: (e, _) => Row(children: [
          const Icon(Icons.error_outline_rounded,
              color: VBrand.danger, size: 18),
          const SizedBox(width: 8),
          Expanded(
              child: Text(bookingErrorText(e), style: context.tt.bodySmall)),
          TextButton(onPressed: onRetry, child: const Text('Thử lại')),
        ]),
        data: (q) {
          final minUnits = q.days.isEmpty
              ? 0
              : q.days
                  .map((d) => d.availableUnits)
                  .reduce((a, b) => a < b ? a : b);
          final shown = q.days.take(7).toList();
          return Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(children: [
                  Icon(
                      q.available
                          ? Icons.check_circle_rounded
                          : Icons.cancel_rounded,
                      size: 18,
                      color: q.available ? VBrand.success : VBrand.danger),
                  const SizedBox(width: 6),
                  Expanded(
                    child: Text(
                      q.available
                          ? (minUnits > 0 && minUnits <= 3
                              ? 'Còn phòng · chỉ còn $minUnits phòng'
                              : 'Còn phòng cho ngày đã chọn')
                          : 'Hết phòng cho ngày đã chọn',
                      style: context.tt.labelLarge?.copyWith(
                          color: q.available ? VBrand.success : VBrand.danger),
                    ),
                  ),
                ]),
                const SizedBox(height: 8),
                for (final d in shown)
                  InfoRow(
                    '${formatWeekday(d.date)}${rooms > 1 ? ' × $rooms phòng' : ''}',
                    !d.open || d.availableUnits < rooms
                        ? 'Hết phòng'
                        : formatVnd(d.price == null ? null : d.price! * rooms,
                            fallback: '—'),
                    valueColor: !d.open || d.availableUnits < rooms
                        ? VBrand.danger
                        : null,
                  ),
                if (q.days.length > shown.length)
                  Text('+ ${q.days.length - shown.length} đêm nữa',
                      style: context.tt.bodySmall),
                Divider(height: 20, color: c.border),
                InfoRow('Tạm tính (${q.nights} đêm)',
                    formatVnd(q.subtotal, fallback: '—'),
                    strong: true, valueColor: c.primaryText),
                Text(
                    'Giá do chỗ ở công bố trên VivuGo, đã gồm trong tổng thanh toán.',
                    style: context.tt.bodySmall),
              ]);
        },
      ),
    );
  }
}

/// Booking money lines straight from the backend record.
class BookingPriceBreakdown extends StatelessWidget {
  const BookingPriceBreakdown({super.key, required this.booking});
  final Booking booking;

  @override
  Widget build(BuildContext context) {
    final b = booking;
    final c = context.vc;
    return Column(children: [
      InfoRow(
          'Thời gian', stayRangeLabel(b.checkIn, b.checkOut, nights: b.nights)),
      InfoRow(
          'Phòng · khách', '${b.rooms} phòng · ${b.adults + b.children} khách'),
      Divider(height: 20, color: c.border),
      if (b.subtotal != null) InfoRow('Tiền phòng', formatVnd(b.subtotal)),
      if ((b.tax ?? 0) > 0) InfoRow('Thuế', formatVnd(b.tax)),
      if ((b.fee ?? 0) > 0) InfoRow('Phí dịch vụ', formatVnd(b.fee)),
      if ((b.discount ?? 0) > 0)
        InfoRow('Giảm giá', '-${formatVnd(b.discount)}',
            valueColor: VBrand.success),
      InfoRow('Tổng cộng', formatVnd(b.total),
          strong: true, valueColor: c.primaryText),
    ]);
  }
}

class _ErrorBanner extends StatelessWidget {
  const _ErrorBanner(this.message);
  final String message;

  @override
  Widget build(BuildContext context) => Container(
        margin: const EdgeInsets.only(top: VSpace.sm),
        padding: const EdgeInsets.all(12),
        decoration: BoxDecoration(
          color: VBrand.danger.withValues(alpha: 0.1),
          borderRadius: BorderRadius.circular(VRadius.md),
        ),
        child: Row(children: [
          const Icon(Icons.error_outline_rounded,
              color: VBrand.danger, size: 18),
          const SizedBox(width: 8),
          Expanded(
              child: Text(message,
                  style:
                      context.tt.bodyMedium?.copyWith(color: VBrand.danger))),
        ]),
      ).animate().fadeIn(duration: 200.ms).shakeX(hz: 3, amount: 3);
}
