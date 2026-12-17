import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../core/api/json.dart';
import '../../core/providers.dart';
import '../../core/widgets/widgets.dart';
import '../../data/favorites.dart';
import 'data/trip_models.dart';
import 'data/trips_repository.dart';
import 'data/weather.dart';
import 'widgets/lodging_card.dart';
import 'widgets/stop_card.dart';
import 'widgets/trip_map.dart';
import 'widgets/trip_sheets.dart';

final _uuidRe = RegExp(
    r'^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$',
    caseSensitive: false);

/// Opens Google Maps directions to a point (web NavigationModal fallback).
Future<void> openDirections(
    BuildContext context, double lat, double lng) async {
  final uri =
      Uri.parse('https://www.google.com/maps/dir/?api=1&destination=$lat,$lng');
  final ok = await launchUrl(uri, mode: LaunchMode.externalApplication)
      .catchError((_) => false);
  if (!ok && context.mounted) {
    showSnack(context, 'Không mở được Google Maps.', error: true);
  }
}

/// Itinerary detail / editor (web `pages/ItineraryDetail`).
///
/// `id == "preview"` shows the unsaved planner result passed as [draft];
/// "Lưu" creates the trip (`POST /trips` then `PATCH /trips/:id/status`
/// PLANNED). Saved trips load via `GET /trips/:id` and save with
/// `PATCH /trips/:id/customize`.
class TripDetailScreen extends ConsumerStatefulWidget {
  const TripDetailScreen({super.key, required this.id, this.draft});
  final String id;

  /// Unsaved planner result passed via `GoRouterState.extra` when id == "preview".
  final Object? draft;

  @override
  ConsumerState<TripDetailScreen> createState() => _TripDetailScreenState();
}

class _TripDetailScreenState extends ConsumerState<TripDetailScreen> {
  ItineraryState? _state;
  String? _tripId;
  bool _dirty = false;
  bool _optimized = false;
  bool _saving = false;
  bool _loadStarted = false;
  bool _loading = false;
  Object? _loadError;
  int _day = 1;
  final _scroll = ScrollController();

  bool get _isPreview => widget.id == 'preview';
  bool get _expired => _isPreview && !isPlannerPlan(widget.draft);

  @override
  void initState() {
    super.initState();
    if (_isPreview && isPlannerPlan(widget.draft)) {
      _state = planToState(asMap(widget.draft));
      // An unsaved plan lives only in memory: warn before it is lost.
      _dirty = true;
    }
  }

  @override
  void dispose() {
    _scroll.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    _loadStarted = true;
    setState(() {
      _loading = true;
      _loadError = null;
    });
    try {
      final trip = await ref.read(tripsRepositoryProvider).get(widget.id);
      if (!mounted) return;
      setState(() {
        _apply(tripToState(trip));
        _tripId = str(trip['id']);
        _dirty = false;
      });
    } catch (e) {
      if (mounted) setState(() => _loadError = e);
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  void _apply(ItineraryState s) {
    _state = s;
    _day = _day.clamp(1, s.dayCount);
  }

  void _update(ItineraryState s, {String? toast}) {
    setState(() {
      _state = s;
      _dirty = true;
    });
    if (toast != null) showSnack(context, toast);
  }

  ItineraryState _with(
      {List<RoutePoint>? points,
      Object? lodging = const _Keep(),
      TripMeta? meta}) {
    final s = _state!;
    return ItineraryState(
      points: points ?? s.points,
      lodging: lodging is _Keep ? s.lodging : lodging as LodgingStay?,
      meta: meta ?? s.meta,
    );
  }

  // ─── Editing (mirrors web handlers) ───

  void _optimize() {
    final s = _state!;
    if (s.pointsOfDay(_day).length < 2) {
      showSnack(context, 'Ngày này cần ít nhất 2 địa điểm để tối ưu.');
      return;
    }
    HapticFeedback.mediumImpact();
    _optimized = true;
    _update(
      _with(
          points:
              optimizeDay(s.points, _day, s.lodging, isFirstDay: _day == 1)),
      toast:
          'Đã xếp lại Ngày $_day theo đường đi gần nhất. Nhấn Lưu để giữ thay đổi.',
    );
  }

  Future<void> _addStop() async {
    final s = _state!;
    final p = await showAddStopSheet(context,
        city: s.meta.destination,
        day: _day,
        maxDays: s.dayCount,
        travelers: s.meta.travelers);
    if (p == null || !mounted) return;
    if (p.type == StopType.hotel) {
      // A hotel added by hand becomes THE lodging of the trip, never a daily row.
      final cur = s.lodging;
      final nights = cur?.nights ?? math.max(s.meta.dayCount - 1, 1);
      final rooms = cur?.rooms ?? math.max(1, (s.meta.travelers / 2).ceil());
      final perNight = p.estimatedCost;
      _update(
        _with(
          lodging: LodgingStay(
            entityId: p.entityId,
            slug: p.slug,
            name: p.name,
            address: p.address,
            city: p.city ?? s.meta.destination,
            lat: p.lat,
            lng: p.lng,
            imageUrl: p.imageUrl,
            rating: p.rating,
            nights: nights,
            rooms: rooms,
            checkInDate: cur?.checkInDate ?? s.meta.startDate,
            checkOutDate:
                cur?.checkOutDate ?? dateOfDay(s.meta.startDate, nights + 1),
            pricePerNight: perNight,
            total: perNight * nights * rooms,
            costSource: perNight > 0 ? CostSource.manual : CostSource.unknown,
            costNote: perNight > 0 ? null : 'Chưa có giá',
          ),
        ),
        toast: 'Đã đặt "${p.name}" làm chỗ ở cho cả chuyến.',
      );
      return;
    }
    final point =
        p.copyWith(id: 'manual-${DateTime.now().microsecondsSinceEpoch}');
    setState(() => _day = point.day);
    _update(_with(points: resolveOverlaps([...s.points, point])),
        toast: 'Đã thêm "${p.name}".');
  }

  Future<void> _onStopTap(RoutePoint p) async {
    final favKey = p.entityId != null && _uuidRe.hasMatch(p.entityId!)
        ? favoriteKey(toolType(p.type), p.entityId!)
        : null;
    final isFav = favKey != null &&
        (ref.read(favoritesProvider).valueOrNull?.contains(favKey) ?? false);
    final action = await showStopActions(context, p,
        isFavorite: isFav, canFavorite: favKey != null);
    if (action == null || !mounted) return;
    switch (action) {
      case StopAction.navigate:
        await openDirections(context, p.lat!, p.lng!);
      case StopAction.edit:
        final next = await showEditStopSheet(context, p, _state!.dayCount);
        if (next == null || !mounted) return;
        setState(() => _day = next.day);
        _update(
            _with(
                points: resolveOverlaps(_state!.points
                    .map((x) => x.id == next.id ? next : x)
                    .toList())),
            toast: 'Đã cập nhật địa điểm.');
      case StopAction.replace:
        await _replace(p);
      case StopAction.price:
        await _askPrice(p);
      case StopAction.detail:
        if (mounted) context.push('/catalog/${p.slug}');
      case StopAction.favorite:
        try {
          await ref
              .read(favoritesProvider.notifier)
              .toggle(toolType(p.type), p.entityId!);
          if (mounted) {
            showSnack(context,
                isFav ? 'Đã bỏ khỏi yêu thích.' : 'Đã lưu vào yêu thích.');
          }
        } catch (e) {
          if (mounted) showSnack(context, errorMessage(e), error: true);
        }
      case StopAction.delete:
        _update(
            _with(points: _state!.points.where((x) => x.id != p.id).toList()),
            toast: 'Đã xóa "${p.name}" khỏi lịch trình.');
    }
  }

  Future<void> _replace(RoutePoint p) async {
    final repo = ref.read(tripsRepositoryProvider);
    final c = await showReplacementsSheet(
      context,
      title: 'Đổi "${p.name}"',
      subtitle: 'Cùng loại, cùng khu vực · giữ nguyên khung giờ ${p.time}',
      load: () => repo.suggestReplacements(
          entityId: p.entityId!,
          type: toolType(p.type),
          city: p.city,
          limit: 4),
      priceText: (c) => c.estimatedCostMinor > 0
          ? '${formatVnd(c.estimatedCostMinor)}/người'
          : 'Chưa có giá',
    );
    if (c == null || !mounted) return;
    final travelers = _state!.meta.travelers;
    final known =
        c.costSource == CostSource.catalog && c.estimatedCostMinor > 0;
    final updated = p.copyWith(
      entityId: c.entityId,
      name: c.title,
      type: toStopType(c.type),
      address: c.address.isNotEmpty ? c.address : p.address,
      city: c.city.isNotEmpty ? c.city : p.city,
      lat: c.lat,
      lng: c.lng,
      imageUrl: c.imageUrl,
      rating: c.rating,
      slug: c.slug,
      unitCost: known ? c.estimatedCostMinor : null,
      quantity: known ? travelers : null,
      estimatedCost: known ? c.estimatedCostMinor * travelers : 0,
      costSource: known ? CostSource.catalog : CostSource.unknown,
      costNote: known ? null : (c.costNote ?? 'Chưa có giá'),
      travelMinutes: null,
      travelMeters: null,
      hours: null,
      openStatus: null,
      provider: 'VivuGo',
    );
    _update(
        _with(
            points: resolveOverlaps(_state!.points
                .map((x) => x.id == p.id ? updated : x)
                .toList())),
        toast: 'Đã đổi sang "${c.title}", giữ nguyên khung giờ.');
  }

  Future<void> _askPrice(RoutePoint p) async {
    try {
      final res = await ref.read(tripsRepositoryProvider).estimatePrice(
          entityId: p.entityId!, type: toolType(p.type), city: p.city);
      if (!mounted) return;
      if (res.costSource == CostSource.catalog && res.estimatedCostMinor > 0) {
        // Catalog prices are per person: scale by the party size the plan was made for.
        final qty = math.max(1, p.quantity ?? 1);
        final next = p.copyWith(
          unitCost: res.estimatedCostMinor,
          quantity: qty,
          estimatedCost: res.estimatedCostMinor * qty,
          costSource: CostSource.catalog,
          costNote: null,
        );
        _update(
            _with(
                points: _state!.points
                    .map((x) => x.id == p.id ? next : x)
                    .toList()),
            toast: 'Đã cập nhật giá catalog: ${formatVnd(next.estimatedCost)}');
      } else {
        final note = res.costNote ?? 'Chưa có giá';
        _update(_with(
            points: _state!.points
                .map((x) => x.id == p.id
                    ? p.copyWith(costSource: CostSource.unknown, costNote: note)
                    : x)
                .toList()));
        showSnack(context,
            '$note${res.referenceLabel != null ? ' (${res.referenceLabel})' : ''}');
      }
    } catch (e) {
      if (mounted) showSnack(context, errorMessage(e), error: true);
    }
  }

  void _reorder(int oldIndex, int newIndex) {
    if (newIndex == oldIndex) return;
    HapticFeedback.selectionClick();
    _update(
        _with(points: reorderDay(_state!.points, _day, oldIndex, newIndex)));
  }

  // ─── Lodging ───

  Future<void> _swapLodging() async {
    final l = _state!.lodging!;
    if (l.entityId == null) {
      showSnack(context,
          'Chỗ ở này chưa có mã catalog nên chưa gợi ý được lựa chọn thay thế.');
      return;
    }
    final budget = _state!.meta.budget;
    final repo = ref.read(tripsRepositoryProvider);
    final c = await showReplacementsSheet(
      context,
      title: 'Đổi chỗ ở',
      subtitle: 'Áp dụng cho cả chuyến · ${l.nights} đêm · ${l.rooms} phòng',
      partnersFirst: true,
      load: () => repo.suggestReplacements(
          entityId: l.entityId!, type: 'ACCOMMODATION', city: l.city, limit: 8),
      priceText: (c) => c.estimatedCostMinor > 0
          ? formatVnd(c.estimatedCostMinor * l.nights * l.rooms)
          : 'Chưa có giá',
      warning: (c) =>
          budget > 0 && c.estimatedCostMinor * l.nights * l.rooms > budget * 0.4
              ? 'Vượt ~40% ngân sách'
              : null,
    );
    if (c == null || !mounted) return;
    final perNight = c.estimatedCostMinor;
    final known = c.costSource == CostSource.catalog;
    _update(
      _with(
        lodging: l.copyWith(
          entityId: c.entityId,
          slug: c.slug,
          name: c.title,
          address: c.address,
          city: c.city.isNotEmpty ? c.city : l.city,
          lat: c.lat,
          lng: c.lng,
          imageUrl: c.imageUrl,
          rating: c.rating,
          pricePerNight: perNight,
          total: perNight * l.nights * l.rooms,
          costSource: known ? CostSource.catalog : CostSource.unknown,
          costNote: known ? null : (c.costNote ?? 'Chưa có giá'),
          isPartner: c.isPartner,
          canBook: c.canBook,
        ),
      ),
      toast: 'Đã đổi chỗ ở sang "${c.title}" cho cả chuyến.',
    );
  }

  Future<void> _editLodgingPrice() async {
    final l = _state!.lodging!;
    final v = await showPriceDialog(context,
        title: 'Giá mỗi đêm / phòng', initial: l.pricePerNight);
    if (v == null || !mounted) return;
    _update(_with(
        lodging: l.copyWith(
            pricePerNight: v,
            total: v * l.nights * l.rooms,
            costSource: CostSource.manual,
            costNote: null)));
  }

  void _bookLodging() {
    final l = _state!.lodging!;
    if (l.slug == null) {
      showSnack(context, 'Chỗ ở này chưa có trang chi tiết để đặt phòng.');
      return;
    }
    // Only bookable partner stays go to the booking flow; the rest show their page.
    context.push(l.canBook ? '/booking/${l.slug}' : '/catalog/${l.slug}');
  }

  // ─── Save / share / status ───

  Future<void> _save() async {
    final s = _state!;
    if (s.points.isEmpty && s.lodging == null) {
      showSnack(context, 'Chưa có gì để lưu.');
      return;
    }
    final hasConflict = [
      for (var d = 1; d <= s.dayCount; d++)
        for (final pair in _pairs(s.pointsOfDay(d)))
          overlapsNext(pair.$1, pair.$2),
    ].any((x) => x);
    if (hasConflict) {
      showSnack(context,
          'Lịch trình có giờ trùng nhau — vẫn lưu, bạn có thể bấm "Tối ưu" để xếp lại.');
    }
    setState(() => _saving = true);
    final repo = ref.read(tripsRepositoryProvider);
    try {
      final payload = buildTripPayload(s);
      Map<String, dynamic> trip;
      if (_tripId != null) {
        trip = await repo.customize(_tripId!, payload);
      } else {
        trip = await repo.create(payload);
        await repo.markPlanned(str(trip['id']));
        trip = {...trip, if (trip['status'] == 'DRAFT') 'status': 'PLANNED'};
      }
      if (!mounted) return;
      final saved = tripToState(trip);
      setState(() {
        _apply(saved);
        _tripId = str(trip['id']);
        _dirty = false;
        _optimized = false;
      });
      ref.invalidate(myTripsProvider);
      HapticFeedback.lightImpact();
      final total = totalTripCost(saved);
      if (saved.meta.budget > 0 && total > saved.meta.budget) {
        showSnack(context,
            'Đã lưu. Chi phí ước tính vượt ngân sách ${formatVnd(total - saved.meta.budget)}.');
      } else {
        showSnack(context, 'Đã lưu lịch trình vào tài khoản của bạn!');
      }
      // A saved preview becomes the real trip page, so going back and saving again
      // can never create a duplicate.
      if (_isPreview) context.pushReplacement('/trips/$_tripId');
    } catch (e) {
      if (mounted) showSnack(context, errorMessage(e), error: true);
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  Future<void> _share() async {
    if (_tripId == null) {
      return showSnack(context, 'Hãy lưu lịch trình trước khi chia sẻ.');
    }
    if (_dirty) {
      return showSnack(context, 'Hãy lưu các thay đổi trước khi chia sẻ.');
    }
    final ok = await confirmDialog(
      context,
      title: 'Chia sẻ lên cộng đồng?',
      message: 'Lịch trình sẽ hiển thị công khai sau khi được kiểm duyệt.',
      confirm: 'Chia sẻ',
    );
    if (!ok || !mounted) return;
    try {
      await ref.read(tripsRepositoryProvider).publish(_tripId!);
      if (!mounted) return;
      setState(() => _state = _with(
          meta: _state!.meta.copyWith(published: true, moderation: 'PENDING')));
      showSnack(
          context, 'Đã gửi lịch trình lên cộng đồng, đang chờ kiểm duyệt.');
    } catch (e) {
      if (mounted) showSnack(context, errorMessage(e), error: true);
    }
  }

  Future<void> _changeStatus() async {
    final current = _state!.meta.status ?? 'DRAFT';
    final options = (tripStatusTransitions[current] ?? const [])
        .where((s) => s != 'ARCHIVED')
        .toList();
    if (options.isEmpty) {
      return showSnack(context, 'Không có trạng thái tiếp theo.');
    }
    final picked = await showModalBottomSheet<String>(
      context: context,
      useSafeArea: true,
      showDragHandle: true,
      backgroundColor: context.vc.surface,
      builder: (ctx) => SheetFrame(
        title: 'Trạng thái chuyến đi',
        subtitle: 'Hiện tại: ${tripStatusLabels[current] ?? current}',
        child: Column(children: [
          for (final s in options)
            ListTile(
              contentPadding: EdgeInsets.zero,
              leading: Icon(Icons.flag_rounded, color: ctx.vc.primaryText),
              title: Text(tripStatusLabels[s] ?? s),
              onTap: () => Navigator.pop(ctx, s),
            ),
        ]),
      ),
    );
    if (picked == null || !mounted) return;
    try {
      await ref.read(tripsRepositoryProvider).transition(_tripId!, picked);
      if (!mounted) return;
      setState(
          () => _state = _with(meta: _state!.meta.copyWith(status: picked)));
      ref.invalidate(myTripsProvider);
      showSnack(context, 'Đã chuyển sang "${tripStatusLabels[picked]}".');
    } catch (e) {
      if (mounted) showSnack(context, errorMessage(e), error: true);
    }
  }

  Future<void> _archive() async {
    final ok = await confirmDialog(context,
        title: 'Xóa lịch trình?',
        message:
            '"${_state!.meta.title}" sẽ được lưu trữ và ẩn khỏi danh sách.',
        confirm: 'Xóa',
        danger: true);
    if (!ok || !mounted) return;
    try {
      await ref.read(tripsRepositoryProvider).transition(_tripId!, 'ARCHIVED');
      ref.invalidate(myTripsProvider);
      if (!mounted) return;
      showSnack(context, 'Đã xóa lịch trình.');
      _dirty = false;
      context.pop();
    } catch (e) {
      if (mounted) showSnack(context, errorMessage(e), error: true);
    }
  }

  Future<void> _rename() async {
    final t = await showTextDialog(context,
        title: 'Tên lịch trình', initial: _state!.meta.title);
    if (t == null || !mounted) return;
    _update(_with(meta: _state!.meta.copyWith(title: t)));
  }

  void _openFullMap() {
    final s = _state!;
    Navigator.of(context).push(MaterialPageRoute<void>(
      fullscreenDialog: true,
      builder: (_) => TripMapPage(
        title: 'Ngày $_day · ${shortDate(dateOfDay(s.meta.startDate, _day))}',
        stops: s.pointsOfDay(_day),
        lodging: s.lodging,
        onNavigate: (lat, lng) => openDirections(context, lat, lng),
      ),
    ));
  }

  Future<bool> _confirmLeave() => confirmDialog(
        context,
        title: _tripId == null
            ? 'Bỏ lịch trình chưa lưu?'
            : 'Bỏ thay đổi chưa lưu?',
        message: _tripId == null
            ? 'Lịch trình AI vừa tạo sẽ mất nếu bạn rời đi.'
            : 'Các chỉnh sửa gần đây sẽ không được lưu.',
        confirm: 'Rời đi',
        danger: true,
      );

  // ─── Build ───

  @override
  Widget build(BuildContext context) {
    final session = ref.watch(sessionProvider);
    if (!session.isAuthenticated) {
      return Scaffold(
        appBar: const VAppBar(title: 'Lịch trình'),
        body: SignInRequired(
            from: _isPreview ? '/planner' : '/trips/${widget.id}'),
      );
    }
    if (_expired) {
      return Scaffold(
        appBar: const VAppBar(title: 'Lịch trình'),
        body: EmptyView(
          icon: Icons.history_toggle_off_rounded,
          title: 'Phiên lập kế hoạch đã hết hạn',
          message: 'Hãy tạo lại lịch trình với AI.',
          actionLabel: 'Lập lịch trình mới',
          onAction: () => context.pushReplacement('/planner'),
        ),
      );
    }
    if (_state == null) {
      if (!_loadStarted) {
        WidgetsBinding.instance.addPostFrameCallback(
            (_) => mounted && !_loadStarted ? _load() : null);
      }
      return Scaffold(
        appBar: const VAppBar(title: 'Lịch trình'),
        body: _loadError != null && !_loading
            ? ErrorView(error: _loadError!, onRetry: _load)
            : const SkeletonList(count: 4, itemHeight: 120),
      );
    }

    final s = _state!;
    final dayCount = s.dayCount;
    final day = _day.clamp(1, dayCount);
    final stops = s.pointsOfDay(day);

    return PopScope(
      canPop: !_dirty,
      onPopInvokedWithResult: (didPop, _) async {
        if (didPop) return;
        if (await _confirmLeave() && context.mounted) {
          setState(() => _dirty = false);
          context.pop();
        }
      },
      child: Scaffold(
        backgroundColor: context.vc.bg,
        body: RefreshIndicator(
          notificationPredicate: (n) =>
              _tripId != null && !_dirty && n.depth == 0,
          onRefresh: _load,
          child: CustomScrollView(
            controller: _scroll,
            slivers: [
              _Header(
                state: s,
                saved: _tripId != null,
                onBudget: () => showBudgetSheet(context, s),
                onMap: _openFullMap,
                menu: _menu(),
              ),
              SliverPersistentHeader(
                pinned: true,
                delegate: _DaysBar(
                  state: s,
                  day: day,
                  onDay: (d) {
                    HapticFeedback.selectionClick();
                    setState(() => _day = d);
                  },
                  background: context.vc.bg,
                  extent:
                      (26 + MediaQuery.textScalerOf(context).scale(14) * 3.6)
                          .clamp(76.0, 180.0),
                ),
              ),
              SliverPadding(
                padding: const EdgeInsets.fromLTRB(
                    VSpace.gutter, VSpace.sm, VSpace.gutter, 0),
                sliver: SliverList.list(children: [
                  DayMapCard(
                    day: day,
                    stops: stops,
                    lodging: s.lodging,
                    onExpand: _openFullMap,
                    onTapStop: _onStopTap,
                  ),
                  const SizedBox(height: VSpace.md),
                  _DayInsights(state: s, day: day, stops: stops),
                  const SizedBox(height: VSpace.md),
                  if (s.lodging != null) ...[
                    _lodgingCard(s, day, dayCount),
                    if (stops.isNotEmpty)
                      LegRow(
                        leg: estimateLeg(s.lodging!.lat, s.lodging!.lng,
                            stops.first.lat, stops.first.lng),
                        label: 'Từ chỗ ở',
                        icon: Icons.bed_rounded,
                      ),
                  ],
                  Row(children: [
                    Flexible(
                      child: Text('Lộ trình Ngày $day',
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: context.tt.titleMedium),
                    ),
                    const SizedBox(width: 8),
                    VBadge('${stops.length} điểm'),
                    if (stops.length > 1) ...[
                      const SizedBox(width: 8),
                      Expanded(
                        child: Text('Giữ ⠿ để đổi thứ tự',
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            textAlign: TextAlign.end,
                            style: context.tt.labelSmall
                                ?.copyWith(color: context.vc.textMuted)),
                      ),
                    ],
                  ]),
                  const SizedBox(height: VSpace.xs),
                ]),
              ),
              SliverPadding(
                padding: const EdgeInsets.symmetric(horizontal: VSpace.gutter),
                sliver: SliverReorderableList(
                  itemCount: stops.length,
                  onReorderItem: _reorder,
                  proxyDecorator: (child, _, __) => Material(
                      color: Colors.transparent, elevation: 6, child: child),
                  itemBuilder: (context, i) {
                    final p = stops[i];
                    final next = i + 1 < stops.length ? stops[i + 1] : null;
                    final same = next != null &&
                        (distanceMeters(p.lat, p.lng, next.lat, next.lng) ??
                                999) <
                            25;
                    return Padding(
                      key: ValueKey(p.id),
                      padding: const EdgeInsets.only(bottom: VSpace.xxs),
                      child: Column(children: [
                        StopCard(
                          point: p,
                          index: i + 1,
                          conflict: overlapsNext(p, next),
                          onTap: () => _onStopTap(p),
                          dragHandle: ReorderableDragStartListener(
                            index: i,
                            child: Padding(
                              padding: const EdgeInsets.only(left: 4),
                              child: SizedBox(
                                width: 32,
                                height: 44,
                                child: Icon(Icons.drag_indicator_rounded,
                                    color: context.vc.textMuted),
                              ),
                            ),
                          ),
                        ),
                        if (next != null)
                          LegRow(leg: legBetween(p, next), samePlace: same),
                      ]),
                    );
                  },
                ),
              ),
              SliverPadding(
                padding: const EdgeInsets.fromLTRB(
                    VSpace.gutter, 0, VSpace.gutter, VSpace.xxl),
                sliver: SliverList.list(children: [
                  if (s.lodging != null && stops.isNotEmpty)
                    LegRow(
                      leg: estimateLeg(stops.last.lat, stops.last.lng,
                          s.lodging!.lat, s.lodging!.lng),
                      label: 'Về chỗ ở',
                      icon: Icons.home_rounded,
                    ),
                  if (stops.isEmpty)
                    EmptyView(
                      compact: true,
                      icon: Icons.event_busy_rounded,
                      title: 'Hôm nay chưa có lịch trình',
                      message: 'Thêm địa điểm hoặc nghỉ ngơi tại chỗ ở.',
                      actionLabel: 'Thêm địa điểm',
                      onAction: _addStop,
                    ),
                ]),
              ),
            ],
          ),
        ),
        bottomNavigationBar: _bottomBar(s),
      ),
    );
  }

  Iterable<(RoutePoint, RoutePoint)> _pairs(List<RoutePoint> l) sync* {
    for (var i = 0; i + 1 < l.length; i++) {
      yield (l[i], l[i + 1]);
    }
  }

  Widget _lodgingCard(ItineraryState s, int day, int dayCount) {
    final l = s.lodging!;
    final role = day == 1
        ? LodgingRole.arrive
        : (day >= dayCount && dayCount > 1
            ? LodgingRole.depart
            : LodgingRole.stay);
    final booking = _tripId != null && l.canBook
        ? bookingForLodging(
            ref.watch(myBookingsProvider).valueOrNull ?? const [], l)
        : null;
    return LodgingCard(
      lodging: l,
      role: role,
      booking: booking,
      onSwap: _swapLodging,
      onEditPrice: _editLodgingPrice,
      onBook: l.slug == null ? null : _bookLodging,
      onNavigate:
          l.hasCoords ? () => openDirections(context, l.lat!, l.lng!) : null,
    );
  }

  Widget _menu() => PopupMenuButton<String>(
        tooltip: 'Tùy chọn',
        icon: const Icon(Icons.more_vert_rounded, color: Colors.white),
        onSelected: (v) => switch (v) {
          'rename' => _rename(),
          'budget' => showBudgetSheet(context, _state!),
          'share' => _share(),
          'status' => _changeStatus(),
          'archive' => _archive(),
          _ => null,
        },
        itemBuilder: (_) => [
          const PopupMenuItem(value: 'rename', child: Text('Đổi tên')),
          const PopupMenuItem(
              value: 'budget', child: Text('Kiểm tra ngân sách')),
          if (_tripId != null && !_state!.meta.published)
            const PopupMenuItem(
                value: 'share', child: Text('Chia sẻ lên cộng đồng')),
          if (_tripId != null)
            const PopupMenuItem(value: 'status', child: Text('Đổi trạng thái')),
          if (_tripId != null)
            const PopupMenuItem(
                value: 'archive',
                child: Text('Xóa lịch trình',
                    style: TextStyle(color: VBrand.danger))),
        ],
      );

  Widget _bottomBar(ItineraryState s) {
    final saved = _tripId != null;
    final c = context.vc;
    Widget primary;
    if (_dirty || !saved) {
      primary = VButton(
        label: saved ? 'Lưu thay đổi' : 'Lưu lịch trình',
        icon: Icons.bookmark_add_rounded,
        expand: true,
        loading: _saving,
        onPressed: _save,
      );
    } else if (!s.meta.published) {
      primary = VButton(
          label: 'Chia sẻ cộng đồng',
          icon: Icons.ios_share_rounded,
          variant: VButtonVariant.secondary,
          expand: true,
          onPressed: _share);
    } else {
      primary = VButton(
        label: s.meta.moderation == 'PENDING'
            ? 'Đã lưu · chờ duyệt'
            : 'Đã lưu & chia sẻ',
        icon: Icons.check_circle_rounded,
        variant: VButtonVariant.secondary,
        expand: true,
      );
    }
    return BottomActionBar(
      child: Column(mainAxisSize: MainAxisSize.min, children: [
        if (_dirty && saved)
          Padding(
            padding: const EdgeInsets.only(bottom: 6),
            child: Text(
                _optimized ? 'Đã tối ưu — hãy lưu' : 'Có thay đổi chưa lưu',
                style: context.tt.labelSmall?.copyWith(color: c.primaryText)),
          ),
        Row(children: [
          VIconButton(
              icon: Icons.add_location_alt_rounded,
              tooltip: 'Thêm địa điểm',
              size: 48,
              onPressed: _addStop),
          const SizedBox(width: VSpace.xs),
          VIconButton(
              icon: Icons.auto_fix_high_rounded,
              tooltip: 'Tối ưu ngày này',
              size: 48,
              onPressed: _optimize),
          const SizedBox(width: VSpace.sm),
          Expanded(child: primary),
        ]),
      ]),
    );
  }
}

class _Keep {
  const _Keep();
}

// ─── Header ───

class _Header extends StatelessWidget {
  const _Header(
      {required this.state,
      required this.saved,
      required this.onBudget,
      required this.onMap,
      required this.menu});
  final ItineraryState state;
  final bool saved;
  final VoidCallback onBudget;
  final VoidCallback onMap;
  final Widget menu;

  @override
  Widget build(BuildContext context) {
    final m = state.meta;
    final total = totalTripCost(state);
    final over = m.budget > 0 && total > m.budget;
    final top = MediaQuery.paddingOf(context).top;
    final expanded = (164.0 + MediaQuery.textScalerOf(context).scale(14) * 6.0)
        .clamp(248.0, 340.0);
    return SliverAppBar(
      pinned: true,
      expandedHeight: expanded,
      backgroundColor: VBrand.primaryInk,
      foregroundColor: Colors.white,
      systemOverlayStyle: SystemUiOverlayStyle.light,
      iconTheme: const IconThemeData(color: Colors.white),
      actions: [
        IconButton(
            tooltip: 'Bản đồ',
            icon: const Icon(Icons.map_rounded),
            onPressed: onMap),
        menu,
      ],
      flexibleSpace: LayoutBuilder(builder: (context, box) {
        final minH = kToolbarHeight + top;
        final t =
            ((box.maxHeight - minH) / (expanded + top - minH)).clamp(0.0, 1.0);
        return Container(
          decoration: const BoxDecoration(
            gradient: LinearGradient(
                colors: [VBrand.primaryDeep, VBrand.primaryInk],
                begin: Alignment.topLeft,
                end: Alignment.bottomRight),
          ),
          child: Stack(children: [
            Positioned(
              left: 56,
              right: 104,
              top: top,
              height: kToolbarHeight,
              child: Opacity(
                opacity: (1 - t * 2.5).clamp(0.0, 1.0),
                child: Align(
                  alignment: Alignment.centerLeft,
                  child: Text(m.title,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: context.tt.titleMedium
                          ?.copyWith(color: Colors.white)),
                ),
              ),
            ),
            if (t > 0.05)
              Positioned(
                left: VSpace.gutter,
                right: VSpace.gutter,
                top: top + kToolbarHeight,
                bottom: VSpace.md,
                child: Opacity(
                  opacity: t,
                  child: SingleChildScrollView(
                    physics: const NeverScrollableScrollPhysics(),
                    reverse: true,
                    child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        mainAxisSize: MainAxisSize.min,
                        children: [
                        Wrap(spacing: 6, runSpacing: 6, children: [
                          if (!saved)
                            const _HeaderPill(
                                icon: Icons.auto_awesome_rounded,
                                text: 'Bản xem trước · chưa lưu'),
                          if (saved && m.status != null)
                            _HeaderPill(
                                icon: Icons.flag_rounded,
                                text: tripStatusLabels[m.status] ?? m.status!),
                          if (m.published)
                            _HeaderPill(
                                icon: Icons.public_rounded,
                                text: moderationLabels[m.moderation] ??
                                    'Đã chia sẻ'),
                        ]),
                        const SizedBox(height: 8),
                        Text(m.title,
                            maxLines: 2,
                            overflow: TextOverflow.ellipsis,
                            style: context.tt.headlineSmall
                                ?.copyWith(color: Colors.white)),
                        const SizedBox(height: 6),
                        Text(
                          [
                            if (m.destination.isNotEmpty) m.destination,
                            '${longDate(m.startDate)} · ${state.dayCount} ngày${state.lodging != null ? ' ${state.lodging!.nights} đêm' : ''}',
                            '${m.travelers} khách',
                          ].join(' · '),
                          maxLines: 2,
                          style: context.tt.bodySmall?.copyWith(
                              color: Colors.white.withValues(alpha: 0.85)),
                        ),
                        const SizedBox(height: 10),
                        GestureDetector(
                          onTap: onBudget,
                          child: Container(
                            padding: const EdgeInsets.symmetric(
                                horizontal: 12, vertical: 7),
                            decoration: BoxDecoration(
                              color: over
                                  ? VBrand.danger.withValues(alpha: 0.9)
                                  : Colors.white.withValues(alpha: 0.16),
                              borderRadius: BorderRadius.circular(VRadius.pill),
                            ),
                            child:
                                Row(mainAxisSize: MainAxisSize.min, children: [
                              Icon(
                                  over
                                      ? Icons.warning_amber_rounded
                                      : Icons.account_balance_wallet_rounded,
                                  size: 16,
                                  color: Colors.white),
                              const SizedBox(width: 6),
                              Flexible(
                                child: Text(
                                  '${total > 0 ? formatVnd(total) : 'Chưa có giá'}${m.budget > 0 ? ' / ${formatVnd(m.budget)}' : ''}${over ? ' · Vượt!' : ''}',
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                  style: context.tt.labelMedium
                                      ?.copyWith(color: Colors.white),
                                ),
                              ),
                              const SizedBox(width: 4),
                              const Icon(Icons.chevron_right_rounded,
                                  size: 16, color: Colors.white),
                            ]),
                          ),
                        ),
                      ]),
                  ),
                ),
              ),
          ]),
        );
      }),
    );
  }
}

class _HeaderPill extends StatelessWidget {
  const _HeaderPill({required this.icon, required this.text});
  final IconData icon;
  final String text;
  @override
  Widget build(BuildContext context) => VBadge(text, icon: icon, onImage: true);
}

// ─── Day selector ───

class _DaysBar extends SliverPersistentHeaderDelegate {
  _DaysBar(
      {required this.state,
      required this.day,
      required this.onDay,
      required this.background,
      required this.extent});
  final ItineraryState state;
  final int day;
  final ValueChanged<int> onDay;
  final Color background;
  final double extent;

  @override
  double get minExtent => extent;
  @override
  double get maxExtent => extent;

  @override
  bool shouldRebuild(_DaysBar old) =>
      old.state != state ||
      old.day != day ||
      old.background != background ||
      old.extent != extent;

  @override
  Widget build(
      BuildContext context, double shrinkOffset, bool overlapsContent) {
    final c = context.vc;
    final count = state.dayCount;
    return Container(
      color: background,
      child: ListView.separated(
        scrollDirection: Axis.horizontal,
        padding: const EdgeInsets.fromLTRB(VSpace.gutter, 10, VSpace.gutter, 8),
        itemCount: count,
        separatorBuilder: (_, __) => const SizedBox(width: 8),
        itemBuilder: (context, i) {
          final d = i + 1;
          final selected = d == day;
          final date = localDate(dateOfDay(state.meta.startDate, d));
          final w = state.meta.dayWeather[d];
          final fg = selected ? VBrand.onPrimary : c.text;
          return Semantics(
            selected: selected,
            button: true,
            label: 'Ngày $d',
            child: TapScale(
              onTap: () => onDay(d),
              child: AnimatedContainer(
                duration: const Duration(milliseconds: 180),
                padding: const EdgeInsets.symmetric(horizontal: 14),
                decoration: BoxDecoration(
                  gradient: selected ? VBrand.gradient : null,
                  color: selected ? null : c.surface,
                  borderRadius: BorderRadius.circular(VRadius.md),
                  border: Border.all(
                      color: selected ? Colors.transparent : c.border),
                ),
                child: Column(
                    mainAxisAlignment: MainAxisAlignment.center,
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text('Ngày $d',
                          style: context.tt.labelLarge?.copyWith(color: fg)),
                      Row(mainAxisSize: MainAxisSize.min, children: [
                        Text(date == null ? '' : formatWeekday(date),
                            style: context.tt.labelSmall
                                ?.copyWith(color: fg.withValues(alpha: 0.75))),
                        if (w != null) ...[
                          const SizedBox(width: 6),
                          Icon(rainIcon(w.rain),
                              size: 12, color: fg.withValues(alpha: 0.75)),
                          Text(' ${w.temp}°',
                              style: context.tt.labelSmall?.copyWith(
                                  color: fg.withValues(alpha: 0.75))),
                        ],
                      ]),
                    ]),
              ),
            ),
          );
        },
      ),
    );
  }
}

// ─── Day insights (theme, why, weather, tips, warnings) ───

class _DayInsights extends ConsumerWidget {
  const _DayInsights(
      {required this.state, required this.day, required this.stops});
  final ItineraryState state;
  final int day;
  final List<RoutePoint> stops;

  List<String> _tips() {
    if (stops.isEmpty) {
      return const [
        'Ngày này đang trống — hãy thêm địa điểm hoặc nghỉ ngơi tại chỗ ở.'
      ];
    }
    final tips = <String>[
      if (stops.any(
          (p) => p.type == StopType.attraction || p.type == StopType.other))
        'Mang theo kem chống nắng và mũ vì sẽ tham quan ngoài trời.',
      if (stops.any((p) => p.type == StopType.restaurant))
        'Giờ ăn cao điểm thường đông, nên đặt bàn trước.',
      if (stops.any(
          (p) => RegExp('biển|bãi', caseSensitive: false).hasMatch(p.name)))
        'Chuẩn bị đồ bơi và khăn tắm nếu bạn muốn xuống biển.',
      if (stops.length > 4)
        'Hôm nay di chuyển khá nhiều, nhớ mang sạc dự phòng.',
    ];
    return (tips.isEmpty
            ? ['Kiểm tra giờ mở cửa của các địa điểm trước khi khởi hành.']
            : tips)
        .take(2)
        .toList();
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final c = context.vc;
    final m = state.meta;
    final date = dateOfDay(m.startDate, day);
    final planned = m.dayWeather[day];

    // Live forecast only for dates in the provider window, never recycled from another day.
    ({double lat, double lng})? anchor;
    if (state.lodging?.hasCoords ?? false) {
      anchor = (lat: state.lodging!.lat!, lng: state.lodging!.lng!);
    } else {
      final first = state.points.where((p) => p.hasCoords).firstOrNull;
      anchor = first != null
          ? (lat: first.lat!, lng: first.lng!)
          : cityCenter(m.destination);
    }
    final today = todayIso();
    final inWindow =
        date.compareTo(today) >= 0 && date.compareTo(dateOfDay(today, 15)) <= 0;
    final live = planned == null && anchor != null && inWindow
        ? ref
            .watch(
                weatherProvider((lat: anchor.lat, lng: anchor.lng, date: date)))
            .valueOrNull
        : null;

    final temp = planned?.temp ?? live?.temperatureC.round();
    final rain = planned?.rain ?? live?.rainChance;
    final weatherText = planned != null
        ? '${planned.temp}°C · mưa ${planned.rain}%${planned.condition != null ? ' · ${weatherLabel(planned.condition)}' : ''}'
        : live != null
            ? '${live.label} · ${live.temperatureC.round()}°C${live.rainChance != null ? ' · mưa ${live.rainChance}%' : ''}'
            : null;

    final warnings = <String>[
      if ((rain ?? 0) >= 60)
        'Khả năng mưa cao — mang áo mưa, ưu tiên điểm trong nhà.',
      if ((temp ?? 0) >= 35)
        'Trời nắng nóng — tránh ngoài trời buổi trưa, uống đủ nước.',
      if (day == 1) ...m.warnings.take(3),
    ];

    return VCard(
      padding: const EdgeInsets.all(VSpace.md),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Row(children: [
          Container(
            width: 36,
            height: 36,
            decoration: BoxDecoration(
                gradient: VBrand.gradient,
                borderRadius: BorderRadius.circular(10)),
            child: const Icon(Icons.auto_awesome_rounded,
                size: 19, color: VBrand.onPrimary),
          ),
          const SizedBox(width: VSpace.sm),
          Expanded(
            child:
                Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(m.dayThemes[day] ?? 'Gợi ý cho Ngày $day',
                  maxLines: 2,
                  overflow: TextOverflow.ellipsis,
                  style: context.tt.titleSmall),
              Text(
                '${formatWeekday(localDate(date) ?? DateTime.now())} · ${dayActivityCost(state.points, day) > 0 ? formatVnd(dayActivityCost(state.points, day)) : 'Chưa có giá'}',
                style: context.tt.bodySmall,
              ),
            ]),
          ),
        ]),
        if (weatherText != null) ...[
          const SizedBox(height: VSpace.sm),
          Row(children: [
            Icon(planned != null ? rainIcon(planned.rain) : live!.icon,
                size: 18, color: c.primaryText),
            const SizedBox(width: 8),
            Expanded(child: Text(weatherText, style: context.tt.bodyMedium)),
            Text(planned != null ? 'Dự báo khi lập' : 'Dự báo',
                style: context.tt.labelSmall?.copyWith(color: c.textMuted)),
          ]),
        ],
        if (m.dayWhy[day] != null) ...[
          const SizedBox(height: VSpace.sm),
          Text.rich(
            TextSpan(children: [
              const TextSpan(
                  text: 'Vì sao xếp như vậy: ',
                  style: TextStyle(fontWeight: FontWeight.w700)),
              TextSpan(text: m.dayWhy[day]),
            ]),
            style: context.tt.bodySmall?.copyWith(color: c.text, height: 1.45),
          ),
        ],
        for (final w in warnings)
          _Line(
              icon: Icons.warning_amber_rounded,
              text: w,
              color: VBrand.warning),
        for (final t in _tips())
          _Line(icon: Icons.lightbulb_outline_rounded, text: t),
      ]),
    );
  }
}

class _Line extends StatelessWidget {
  const _Line({required this.icon, required this.text, this.color});
  final IconData icon;
  final String text;
  final Color? color;
  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.only(top: VSpace.xs),
        child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Icon(icon, size: 16, color: color ?? context.vc.textMuted),
          const SizedBox(width: 8),
          Expanded(
              child: Text(text,
                  style: context.tt.bodySmall
                      ?.copyWith(color: color ?? context.vc.textMuted))),
        ]),
      );
}
