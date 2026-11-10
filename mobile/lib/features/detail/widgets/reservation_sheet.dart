import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/providers.dart';
import '../../../core/widgets/widgets.dart';
import '../../../data/catalog.dart';
import '../../booking/booking_models.dart';
import '../../booking/booking_repository.dart';

/// Table booking sheet (web `ReservationWidget`): date → slot from
/// `GET /restaurants/:idOrSlug/availability` → guests/contact →
/// `POST /restaurants/:idOrSlug/reservations`.
/// Signed-out users are sent to sign-in first (awaited); the sheet only opens
/// once they are signed in, so nothing they type is lost.
Future<void> showReservationSheet(
    BuildContext context, CatalogItem item) async {
  final container = ProviderScope.containerOf(context);
  if (!container.read(sessionProvider).isAuthenticated) {
    final ok = await context.push<bool>(
        '/auth?from=${Uri.encodeComponent('/catalog/${item.slug}')}');
    if (ok != true ||
        !await container.read(sessionProvider).waitUntilReady() ||
        !context.mounted) {
      return;
    }
  }
  await showModalBottomSheet<void>(
    context: context,
    isScrollControlled: true,
    useSafeArea: true,
    showDragHandle: true,
    builder: (_) => ReservationSheet(item: item),
  );
}

final _tableAvailabilityProvider = FutureProvider.autoDispose
    .family<RestaurantAvailability, (String, String)>((ref, args) {
  return ref
      .watch(bookingRepositoryProvider)
      .tableAvailability(args.$1, DateTime.parse(args.$2));
});

class ReservationSheet extends ConsumerStatefulWidget {
  const ReservationSheet({super.key, required this.item});
  final CatalogItem item;

  @override
  ConsumerState<ReservationSheet> createState() => _ReservationSheetState();
}

class _ReservationSheetState extends ConsumerState<ReservationSheet> {
  late DateTime _date = DateUtils.dateOnly(DateTime.now());
  String? _time;
  int _party = 2;
  final _name = TextEditingController();
  final _phone = TextEditingController();
  final _note = TextEditingController();
  bool _busy = false;
  String? _error;
  TableReservation? _done;

  @override
  void initState() {
    super.initState();
    _name.text = ref.read(sessionProvider).profile?.displayName ?? '';
  }

  @override
  void dispose() {
    _name.dispose();
    _phone.dispose();
    _note.dispose();
    super.dispose();
  }

  Future<void> _submit(RestaurantAvailability? availability) async {
    if (!ref.read(sessionProvider).isAuthenticated) {
      // Session expired mid-way: sign in on top of the sheet so the entered values stay.
      final ok = await context.push<bool>(
          '/auth?from=${Uri.encodeComponent('/catalog/${widget.item.slug}')}');
      if (ok != true ||
          !await ref.read(sessionProvider).waitUntilReady() ||
          !mounted) {
        return;
      }
      if (_name.text.trim().isEmpty) {
        _name.text = ref.read(sessionProvider).profile?.displayName ?? '';
      }
    }
    final phone = _phone.text.replaceAll(RegExp(r'[\s.-]'), '');
    String? error;
    if (_time == null) {
      error = 'Hãy chọn khung giờ.';
    } else if (_name.text.trim().length < 2) {
      error = 'Hãy nhập tên người đặt.';
    } else if (!RegExp(r'^\+?\d{9,15}$').hasMatch(phone)) {
      error = 'Số điện thoại chưa đúng.';
    }
    if (error != null) {
      setState(() => _error = error);
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final r = await ref.read(bookingRepositoryProvider).reserveTable(
            widget.item.slug,
            date: _date,
            time: _time!,
            partySize: _party,
            guestName: _name.text.trim(),
            guestPhone: phone,
            note: _note.text.trim(),
          );
      ref.invalidate(myReservationsProvider);
      if (mounted) setState(() => _done = r);
    } catch (e) {
      if (mounted) setState(() => _error = errorMessage(e));
      ref.invalidate(
          _tableAvailabilityProvider((widget.item.slug, isoDate(_date))));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final done = _done;
    final inset = MediaQuery.viewInsetsOf(context).bottom;
    return AnimatedPadding(
      duration: const Duration(milliseconds: 150),
      padding: EdgeInsets.only(bottom: inset),
      child: AnimatedSize(
        duration: const Duration(milliseconds: 250),
        child: done != null ? _success(done) : _form(),
      ),
    );
  }

  Widget _success(TableReservation r) => Padding(
        padding: const EdgeInsets.fromLTRB(
            VSpace.gutter, 0, VSpace.gutter, VSpace.xl),
        child: Column(mainAxisSize: MainAxisSize.min, children: [
          const Icon(Icons.check_circle_rounded,
              size: 64, color: VBrand.success),
          const SizedBox(height: VSpace.sm),
          Text('Đã gửi yêu cầu đặt bàn', style: context.tt.titleLarge),
          const SizedBox(height: VSpace.xs),
          Text(
            '${r.partySize} khách · ${r.time} ${formatWeekday(r.date ?? _date)}\nMã đặt bàn ${r.code}. Nhà hàng sẽ xác nhận sớm.',
            textAlign: TextAlign.center,
            style: context.tt.bodyMedium?.copyWith(color: context.vc.textMuted),
          ),
          const SizedBox(height: VSpace.lg),
          VButton(
            label: 'Xem đặt bàn của tôi',
            expand: true,
            onPressed: () {
              Navigator.pop(context);
              context.push('/reservations');
            },
          ),
          const SizedBox(height: VSpace.xs),
          TextButton(
              onPressed: () => Navigator.pop(context),
              child: const Text('Đóng')),
        ]),
      );

  Widget _form() {
    final c = context.vc;
    final signedIn = ref.watch(sessionProvider).isAuthenticated;
    final today = DateUtils.dateOnly(DateTime.now());
    final avail = ref
        .watch(_tableAvailabilityProvider((widget.item.slug, isoDate(_date))));
    final a = avail.valueOrNull;
    final days = (a?.daysAhead ?? 30).clamp(1, 60);
    final chosen = a?.slots.where((s) => s.time == _time).firstOrNull;
    final maxParty = [
      a?.maxPartySize ?? 10,
      if (chosen != null) chosen.remaining
    ].reduce((x, y) => x < y ? x : y).clamp(1, 50);
    if (_party > maxParty) _party = maxParty;

    return SingleChildScrollView(
      padding:
          const EdgeInsets.fromLTRB(VSpace.gutter, 0, VSpace.gutter, VSpace.lg),
      child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          mainAxisSize: MainAxisSize.min,
          children: [
            Row(children: [
              Container(
                width: 44,
                height: 44,
                decoration: BoxDecoration(
                    color: c.primarySoft,
                    borderRadius: BorderRadius.circular(VRadius.md)),
                child: Icon(Icons.restaurant_rounded, color: c.primaryText),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text('Đặt bàn', style: context.tt.titleLarge),
                      Text('Miễn phí · nhà hàng xác nhận qua VivuGo',
                          style: context.tt.bodySmall),
                    ]),
              ),
            ]),
            const SizedBox(height: VSpace.md),
            Text('Ngày', style: context.tt.titleSmall),
            const SizedBox(height: VSpace.xs),
            SizedBox(
              height: 64,
              child: ListView.separated(
                scrollDirection: Axis.horizontal,
                itemCount: days.clamp(1, 30),
                separatorBuilder: (_, __) => const SizedBox(width: 8),
                itemBuilder: (_, i) {
                  final d = today.add(Duration(days: i));
                  final sel = DateUtils.isSameDay(d, _date);
                  return TapScale(
                    haptic: true,
                    onTap: () => setState(() {
                      _date = d;
                      _time = null;
                      _error = null;
                    }),
                    child: AnimatedContainer(
                      duration: const Duration(milliseconds: 180),
                      width: 56,
                      decoration: BoxDecoration(
                        gradient: sel ? VBrand.gradient : null,
                        color: sel ? null : c.surface2,
                        borderRadius: BorderRadius.circular(VRadius.md),
                      ),
                      child: Column(
                          mainAxisAlignment: MainAxisAlignment.center,
                          children: [
                            Text(
                                i == 0
                                    ? 'Nay'
                                    : (d.weekday == 7
                                        ? 'CN'
                                        : 'T${d.weekday + 1}'),
                                style: context.tt.labelSmall?.copyWith(
                                    color:
                                        sel ? VBrand.onPrimary : c.textMuted)),
                            Text('${d.day}/${d.month}',
                                style: context.tt.titleSmall?.copyWith(
                                    color: sel ? VBrand.onPrimary : c.text)),
                          ]),
                    ),
                  );
                },
              ),
            ),
            const SizedBox(height: VSpace.md),
            Text('Khung giờ', style: context.tt.titleSmall),
            const SizedBox(height: VSpace.xs),
            avail.when(
              loading: () => const Skeleton(height: 44, radius: VRadius.md),
              error: (e, _) => Row(children: [
                Expanded(
                    child: Text(errorMessage(e), style: context.tt.bodySmall)),
                TextButton(
                  onPressed: () => ref.invalidate(_tableAvailabilityProvider(
                      (widget.item.slug, isoDate(_date)))),
                  child: const Text('Thử lại'),
                ),
              ]),
              data: (a) => a.slots.isEmpty
                  ? Text('Không có khung giờ cho ngày này.',
                      style: context.tt.bodySmall)
                  : Wrap(spacing: 8, runSpacing: 8, children: [
                      for (final s in a.slots)
                        Opacity(
                          opacity: s.available ? 1 : 0.4,
                          child: VChip(
                            label: s.time,
                            selected: s.time == _time,
                            onTap: s.available
                                ? () => setState(() => _time = s.time)
                                : null,
                          ),
                        ),
                    ]),
            ),
            if (chosen != null) ...[
              const SizedBox(height: 4),
              Text('Còn ${chosen.remaining} chỗ ở khung giờ này',
                  style: context.tt.bodySmall),
            ],
            const SizedBox(height: VSpace.md),
            Row(children: [
              Expanded(child: Text('Số khách', style: context.tt.titleSmall)),
              Stepper2(
                  value: _party,
                  min: 1,
                  max: maxParty,
                  onChanged: (v) => setState(() => _party = v)),
            ]),
            if (signedIn) ...[
              const SizedBox(height: VSpace.md),
              TextField(
                controller: _name,
                textCapitalization: TextCapitalization.words,
                textInputAction: TextInputAction.next,
                maxLength: 120,
                decoration: const InputDecoration(
                    labelText: 'Tên người đặt',
                    counterText: '',
                    prefixIcon: Icon(Icons.person_outline_rounded)),
              ),
              const SizedBox(height: VSpace.sm),
              TextField(
                controller: _phone,
                keyboardType: TextInputType.phone,
                textInputAction: TextInputAction.next,
                decoration: const InputDecoration(
                    labelText: 'Số điện thoại',
                    hintText: '0905 123 456',
                    prefixIcon: Icon(Icons.call_outlined)),
              ),
              const SizedBox(height: VSpace.sm),
              TextField(
                controller: _note,
                maxLines: 2,
                maxLength: 500,
                decoration: const InputDecoration(
                    labelText: 'Ghi chú (tuỳ chọn)',
                    hintText: 'Sinh nhật, ghế em bé…'),
              ),
            ],
            if (_error != null) ...[
              const SizedBox(height: VSpace.xs),
              Text(_error!,
                  style: context.tt.bodyMedium?.copyWith(color: VBrand.danger)),
            ],
            const SizedBox(height: VSpace.md),
            VButton(
              label: signedIn ? 'Gửi yêu cầu đặt bàn' : 'Đăng nhập để đặt bàn',
              icon: signedIn ? Icons.send_rounded : Icons.login_rounded,
              expand: true,
              loading: _busy,
              onPressed: () => _submit(a),
            ),
          ]),
    );
  }
}
