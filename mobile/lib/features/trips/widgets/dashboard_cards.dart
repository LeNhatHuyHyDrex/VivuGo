import 'dart:async';
import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/widgets/widgets.dart';
import '../data/trip_models.dart';
import '../data/trips_repository.dart';
import '../data/weather.dart';
import '../trip_detail_screen.dart' show openDirections;

Color phaseColor(TripPhase p) => switch (p) {
      TripPhase.upcoming => const Color(0xFF0EA5E9),
      TripPhase.ongoing => VBrand.success,
      TripPhase.completed => const Color(0xFF64748B),
    };

/// Saved trip card (web Dashboard `TripCard`).
class TripCard extends StatelessWidget {
  const TripCard(
      {super.key,
      required this.trip,
      required this.onOpen,
      required this.onDelete});
  final TripSummary trip;
  final VoidCallback onOpen;
  final VoidCallback onDelete;

  @override
  Widget build(BuildContext context) {
    final c = context.vc;
    final t = trip;
    final image = t.image;
    return VCard(
      padding: EdgeInsets.zero,
      onTap: onOpen,
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        SizedBox(
          height: 136,
          width: double.infinity,
          child: Stack(fit: StackFit.expand, children: [
            if (image != null)
              NetImage(image, height: 136)
            else
              Container(
                decoration: const BoxDecoration(
                  gradient: LinearGradient(
                      colors: [VBrand.primaryDeep, VBrand.primaryInk],
                      begin: Alignment.topLeft,
                      end: Alignment.bottomRight),
                ),
                child: const Icon(Icons.luggage_rounded,
                    size: 44, color: Colors.white54),
              ),
            const DecoratedBox(
                decoration: BoxDecoration(gradient: VBrand.heroScrim)),
            Positioned(
              left: 12,
              top: 12,
              child: VBadge(t.phase.label,
                  color: Colors.white,
                  background: phaseColor(t.phase).withValues(alpha: 0.9)),
            ),
            Positioned(
              right: 4,
              top: 4,
              child: PopupMenuButton<String>(
                tooltip: 'Tùy chọn',
                icon: const Icon(Icons.more_vert_rounded, color: Colors.white),
                onSelected: (v) => v == 'open' ? onOpen() : onDelete(),
                itemBuilder: (_) => const [
                  PopupMenuItem(value: 'open', child: Text('Xem & chỉnh sửa')),
                  PopupMenuItem(
                      value: 'delete',
                      child: Text('Xóa lịch trình',
                          style: TextStyle(color: VBrand.danger))),
                ],
              ),
            ),
            Positioned(
              left: 12,
              right: 12,
              bottom: 10,
              child: Text(t.title,
                  maxLines: 2,
                  overflow: TextOverflow.ellipsis,
                  style: context.tt.titleMedium?.copyWith(color: Colors.white)),
            ),
          ]),
        ),
        Padding(
          padding: const EdgeInsets.all(VSpace.md),
          child:
              Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Wrap(spacing: 12, runSpacing: 6, children: [
              _Info(
                  icon: Icons.event_rounded,
                  text: '${t.dateRange} · ${t.days} ngày'),
              _Info(icon: Icons.groups_rounded, text: '${t.people} người'),
              _Info(
                  icon: Icons.payments_outlined,
                  text:
                      t.totalCost > 0 ? formatVnd(t.totalCost) : 'Chưa có giá'),
            ]),
            const SizedBox(height: VSpace.sm),
            Row(children: [
              Icon(Icons.fact_check_outlined, size: 15, color: c.textMuted),
              const SizedBox(width: 6),
              Expanded(
                  child: Text('CHUẨN BỊ LỘ TRÌNH',
                      style: context.tt.labelSmall
                          ?.copyWith(color: c.textMuted, letterSpacing: 0.5))),
              Text('${t.progressPct}%',
                  style:
                      context.tt.labelMedium?.copyWith(color: c.primaryText)),
            ]),
            const SizedBox(height: 6),
            ClipRRect(
              borderRadius: BorderRadius.circular(VRadius.pill),
              child: LinearProgressIndicator(
                  value: t.progressPct / 100,
                  minHeight: 6,
                  backgroundColor: c.surface2,
                  color: VBrand.primary),
            ),
            const SizedBox(height: VSpace.xs),
            Wrap(spacing: 10, runSpacing: 4, children: [
              for (final item in t.checklist)
                Row(mainAxisSize: MainAxisSize.min, children: [
                  Icon(
                      item.done
                          ? Icons.check_circle_rounded
                          : Icons.radio_button_unchecked_rounded,
                      size: 14,
                      color: item.done ? VBrand.success : c.textMuted),
                  const SizedBox(width: 4),
                  Text(item.label,
                      style: context.tt.labelSmall
                          ?.copyWith(color: item.done ? c.text : c.textMuted)),
                ]),
            ]),
          ]),
        ),
      ]),
    );
  }
}

class _Info extends StatelessWidget {
  const _Info({required this.icon, required this.text});
  final IconData icon;
  final String text;
  @override
  Widget build(BuildContext context) =>
      Row(mainAxisSize: MainAxisSize.min, children: [
        Icon(icon, size: 15, color: context.vc.textMuted),
        const SizedBox(width: 4),
        Flexible(
            child: Text(text,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: context.tt.labelMedium)),
      ]);
}

/// "Hôm nay" for a trip under way (web `TodayPanel`): today's stops, next one
/// highlighted with a live countdown.
class TodayPanel extends StatefulWidget {
  const TodayPanel({super.key, required this.trip});
  final TripSummary trip;

  @override
  State<TodayPanel> createState() => _TodayPanelState();
}

class _TodayPanelState extends State<TodayPanel> {
  late Timer _timer;
  DateTime _now = DateTime.now();

  @override
  void initState() {
    super.initState();
    _timer = Timer.periodic(const Duration(seconds: 30),
        (_) => setState(() => _now = DateTime.now()));
  }

  @override
  void dispose() {
    _timer.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final c = context.vc;
    final t = widget.trip;
    final today = todayIso(_now);
    final stops = t.state.points
        .where((p) => dateOfDay(t.startDate, p.day) == today)
        .toList()
      ..sort((a, b) => a.time.compareTo(b.time));
    final nowMin = _now.hour * 60 + _now.minute;
    final next = stops.where((p) => toMinutes(p.time) >= nowMin).firstOrNull;
    final summary = stops.isEmpty
        ? 'Hôm nay chưa có điểm nào trong lịch trình.'
        : next != null
            ? 'Tiếp theo: ${next.name} lúc ${next.time} (còn ${math.max(toMinutes(next.time) - nowMin, 0)} phút)'
            : 'Bạn đã đi hết các điểm của hôm nay.';
    return Container(
      padding: const EdgeInsets.all(VSpace.md),
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(VRadius.lg),
        gradient: LinearGradient(colors: [
          VBrand.primary.withValues(alpha: 0.16),
          const Color(0xFF0EA5E9).withValues(alpha: 0.10)
        ]),
        border: Border.all(color: VBrand.primary.withValues(alpha: 0.35)),
      ),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Row(children: [
          const Icon(Icons.today_rounded, color: VBrand.primaryDeep),
          const SizedBox(width: 8),
          Expanded(
              child: Text('Hôm nay · ${t.title}',
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: context.tt.titleMedium)),
        ]),
        const SizedBox(height: 4),
        Text(summary, style: context.tt.bodySmall),
        for (final p in stops) ...[
          const SizedBox(height: VSpace.xs),
          _TodayStop(
            p: p,
            isNext: p.id == next?.id,
            done: toMinutes(p.endTime ?? p.time) < nowMin,
          ),
        ],
        const SizedBox(height: VSpace.xs),
        TextButton.icon(
          style: TextButton.styleFrom(
              foregroundColor: c.primaryText, padding: EdgeInsets.zero),
          onPressed: () => context.push('/trips/${t.id}'),
          icon: const Icon(Icons.arrow_forward_rounded, size: 18),
          label: const Text('Mở toàn bộ lịch trình'),
        ),
      ]),
    );
  }
}

class _TodayStop extends StatelessWidget {
  const _TodayStop({required this.p, required this.isNext, required this.done});
  final RoutePoint p;
  final bool isNext;
  final bool done;

  @override
  Widget build(BuildContext context) {
    final c = context.vc;
    return Opacity(
      opacity: done ? 0.55 : 1,
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
        decoration: BoxDecoration(
          color: isNext ? c.surface : c.surface.withValues(alpha: 0.6),
          borderRadius: BorderRadius.circular(VRadius.md),
          border: isNext ? Border.all(color: VBrand.primary) : null,
        ),
        child: Row(children: [
          SizedBox(
            width: 92,
            child: Text('${p.time}${p.endTime != null ? '–${p.endTime}' : ''}',
                style: context.tt.labelMedium?.copyWith(color: c.primaryText)),
          ),
          Expanded(
            child: Text(
              p.name,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: context.tt.bodyMedium?.copyWith(
                  decoration: done ? TextDecoration.lineThrough : null,
                  fontWeight: FontWeight.w600),
            ),
          ),
          if (p.hasCoords)
            IconButton(
              tooltip: 'Chỉ đường',
              visualDensity: VisualDensity.compact,
              icon: Icon(Icons.near_me_rounded, color: c.primaryText, size: 20),
              onPressed: () => openDirections(context, p.lat!, p.lng!),
            ),
        ]),
      ),
    );
  }
}

/// Rule-based tip grounded in the saved trip (web `AIInsightCard`).
class InsightCard extends StatelessWidget {
  const InsightCard({super.key, required this.trip});
  final TripSummary? trip;

  ({String message, String action, String to}) _insight() {
    final t = trip;
    if (t == null) {
      return (
        message:
            'Bạn chưa có chuyến đi nào. Hãy để VivuGo lên lịch trình đầu tiên với chỗ ở, giờ giấc và ngân sách phù hợp.',
        action: 'Lên lịch trình ngay',
        to: '/planner',
      );
    }
    final detail = '/trips/${t.id}';
    final l = t.state.lodging;
    final name = t.destination.isNotEmpty ? t.destination : t.title;
    if (t.phase == TripPhase.completed) {
      return (
        message:
            'Chuyến đi $name đã kết thúc. Xem lại lịch trình hoặc chia sẻ trải nghiệm với cộng đồng.',
        action: 'Xem lại lịch trình',
        to: detail
      );
    }
    if (t.days > 1 && l == null) {
      return (
        message:
            'Chuyến đi $name (${t.dateRange}) chưa có chỗ ở. Chọn một nơi lưu trú để lịch đi về mỗi ngày hợp lý.',
        action: 'Chọn chỗ ở',
        to: detail
      );
    }
    if (t.budget > 0 && t.totalCost > t.budget) {
      return (
        message:
            'Chi phí dự kiến của $name vượt ngân sách ${formatVnd(t.totalCost - t.budget)}. Bạn có thể đổi chỗ ở hoặc bỏ bớt mục đắt.',
        action: 'Điều chỉnh lịch trình',
        to: detail,
      );
    }
    if (l != null && l.canBook && t.booking != null) {
      return (
        message:
            'Bạn đã đặt phòng ${l.name} cho chuyến $name (mã ${t.booking!.bookingCode}). Kiểm tra giờ nhận phòng trước ngày đi.',
        action: 'Xem lịch trình',
        to: detail,
      );
    }
    if (l != null && l.canBook && l.slug != null) {
      return (
        message:
            'Chỗ ở ${l.name} của chuyến $name là đối tác VivuGo — bạn có thể giữ phòng ngay cho ${l.nights} đêm.',
        action: 'Đặt phòng',
        to: '/booking/${l.slug}',
      );
    }
    final unknown =
        t.checklist.where((c) => c.id == 'prices' && !c.done).firstOrNull;
    if (unknown != null) {
      return (
        message:
            'Chuyến $name còn ${unknown.label.toLowerCase()} nên tổng chi phí mới là ước tính một phần. Bổ sung giá để ngân sách chính xác hơn.',
        action: 'Bổ sung giá',
        to: detail,
      );
    }
    return (
      message:
          'Lịch trình $name đã đủ chỗ ở, giá và nằm trong ngân sách. Hãy xem dự báo thời tiết trước ngày khởi hành.',
      action: 'Xem lịch trình',
      to: detail,
    );
  }

  @override
  Widget build(BuildContext context) {
    final c = context.vc;
    final i = _insight();
    return VCard(
      color: c.primarySoft,
      border: false,
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Row(children: [
          Icon(Icons.auto_awesome_rounded, size: 16, color: c.primaryText),
          const SizedBox(width: 6),
          Text('GỢI Ý THÔNG MINH',
              style: context.tt.labelSmall
                  ?.copyWith(color: c.primaryText, letterSpacing: 0.8)),
        ]),
        const SizedBox(height: VSpace.xs),
        Text(i.message, style: context.tt.bodyMedium?.copyWith(height: 1.45)),
        const SizedBox(height: VSpace.sm),
        VButton(
            label: i.action,
            icon: Icons.arrow_forward_rounded,
            compact: true,
            onPressed: () => context.push(i.to)),
      ]),
    );
  }
}

/// Cost mix / budget used of one trip (web `BudgetAnalysis`).
class BudgetCard extends StatelessWidget {
  const BudgetCard({super.key, required this.trip, this.onChangeTrip});
  final TripSummary trip;
  final VoidCallback? onChangeTrip;

  static const _colors = [
    Color(0xFF8B5CF6),
    Color(0xFFF59E0B),
    Color(0xFF14B8A6)
  ];

  @override
  Widget build(BuildContext context) {
    final c = context.vc;
    final b = costBuckets(trip.state);
    final total = trip.totalCost;
    final rows = [
      ('Lưu trú', b.lodging),
      ('Ăn uống', b.food),
      ('Tham quan & hoạt động', b.activities)
    ];
    final over = trip.budget > 0 && total > trip.budget;
    final center = trip.budget > 0
        ? '${(total / trip.budget * 100).round()}%'
        : (total > 0 ? '100%' : '—');
    final centerLabel = trip.budget > 0
        ? (over ? 'Vượt ngân sách' : 'Đã dùng')
        : 'Cơ cấu chi phí';
    return VCard(
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Row(children: [
          Expanded(
            child:
                Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text('Phân tích ngân sách', style: context.tt.titleMedium),
              Text(trip.title,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: context.tt.bodySmall),
            ]),
          ),
          if (onChangeTrip != null)
            TextButton(
                onPressed: onChangeTrip, child: const Text('Đổi chuyến')),
        ]),
        const SizedBox(height: VSpace.sm),
        Row(children: [
          SizedBox(
            width: 112,
            height: 112,
            child: CustomPaint(
              painter: _Donut(
                values: rows.map((r) => r.$2.toDouble()).toList(),
                colors: _colors,
                track: c.surface2,
              ),
              child: Center(
                child: Column(mainAxisSize: MainAxisSize.min, children: [
                  Text(center,
                      style: context.tt.titleLarge
                          ?.copyWith(color: over ? VBrand.danger : c.text)),
                  Text(centerLabel,
                      textAlign: TextAlign.center,
                      style:
                          context.tt.labelSmall?.copyWith(color: c.textMuted)),
                ]),
              ),
            ),
          ),
          const SizedBox(width: VSpace.md),
          Expanded(
            child:
                Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              for (var i = 0; i < rows.length; i++)
                Padding(
                  padding: const EdgeInsets.only(bottom: 6),
                  child: Row(children: [
                    Container(
                        width: 10,
                        height: 10,
                        decoration: BoxDecoration(
                            color: _colors[i], shape: BoxShape.circle)),
                    const SizedBox(width: 6),
                    Expanded(
                        child: Text(rows[i].$1,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style:
                                context.tt.bodySmall?.copyWith(color: c.text))),
                    Text(
                        rows[i].$2 > 0 && total > 0
                            ? '${(rows[i].$2 / total * 100).round()}%'
                            : '—',
                        style: context.tt.labelMedium),
                  ]),
                ),
              const SizedBox(height: 4),
              Text(total > 0 ? formatVnd(total) : 'Chưa có giá',
                  style: context.tt.titleSmall),
              if (trip.budget > 0)
                Text('Ngân sách ${formatVnd(trip.budget)}',
                    style: context.tt.bodySmall),
            ]),
          ),
        ]),
      ]),
    );
  }
}

class _Donut extends CustomPainter {
  _Donut({required this.values, required this.colors, required this.track});
  final List<double> values;
  final List<Color> colors;
  final Color track;

  @override
  void paint(Canvas canvas, Size size) {
    const stroke = 12.0;
    final rect = Rect.fromLTWH(
        stroke / 2, stroke / 2, size.width - stroke, size.height - stroke);
    final base = Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = stroke
      ..color = track;
    canvas.drawArc(rect, 0, math.pi * 2, false, base);
    final total = values.fold<double>(0, (a, b) => a + b);
    if (total <= 0) return;
    var start = -math.pi / 2;
    for (var i = 0; i < values.length; i++) {
      final sweep = values[i] / total * math.pi * 2;
      if (sweep <= 0) continue;
      canvas.drawArc(
        rect,
        start,
        sweep,
        false,
        Paint()
          ..style = PaintingStyle.stroke
          ..strokeWidth = stroke
          ..strokeCap = StrokeCap.butt
          ..color = colors[i % colors.length],
      );
      start += sweep;
    }
  }

  @override
  bool shouldRepaint(_Donut old) =>
      old.values.toString() != values.toString() || old.track != track;
}

/// Forecast for the nearest trip's city (`GET /weather`).
class TripWeatherCard extends ConsumerWidget {
  const TripWeatherCard({super.key, required this.trip});
  final TripSummary trip;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final c = context.vc;
    final s = trip.state;
    ({double lat, double lng})? anchor;
    if (s.lodging?.hasCoords ?? false) {
      anchor = (lat: s.lodging!.lat!, lng: s.lodging!.lng!);
    } else {
      final first = s.points.where((p) => p.hasCoords).firstOrNull;
      anchor = first != null
          ? (lat: first.lat!, lng: first.lng!)
          : cityCenter(trip.destination);
    }
    if (anchor == null) return const SizedBox.shrink();
    final today = todayIso();
    final forStart = trip.phase == TripPhase.upcoming &&
        trip.startDate.compareTo(dateOfDay(today, 15)) <= 0;
    final date = forStart ? trip.startDate : today;
    final place = trip.destination.isNotEmpty ? trip.destination : 'điểm đến';
    final title = forStart
        ? 'Ngày khởi hành ${shortDate(date)} · $place'
        : 'Hôm nay tại $place';
    final value = ref
        .watch(weatherProvider((lat: anchor.lat, lng: anchor.lng, date: date)));
    return VCard(
      child: value.when(
        loading: () => const Skeleton(height: 72, radius: VRadius.md),
        error: (_, __) => Row(children: [
          Icon(Icons.cloud_off_rounded, color: c.textMuted),
          const SizedBox(width: 8),
          Expanded(
              child: Text('Chưa tải được dự báo thời tiết.',
                  style: context.tt.bodySmall)),
        ]),
        data: (w) => w == null
            ? Text('Chưa có dự báo cho $place.', style: context.tt.bodySmall)
            : Row(children: [
                Container(
                  width: 56,
                  height: 56,
                  decoration: BoxDecoration(
                      color: c.primarySoft,
                      borderRadius: BorderRadius.circular(VRadius.md)),
                  child: Icon(w.icon, color: c.primaryText, size: 30),
                ),
                const SizedBox(width: VSpace.sm),
                Expanded(
                  child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(title,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: context.tt.labelSmall
                                ?.copyWith(color: c.textMuted)),
                        Text('${w.temperatureC.round()}°C · ${w.label}',
                            style: context.tt.titleMedium),
                        Text(
                          [
                            if (w.minC != null && w.maxC != null)
                              '${w.minC!.round()}–${w.maxC!.round()}°',
                            if (w.rainChance != null) 'Mưa ${w.rainChance}%',
                            if (w.humidity != null) 'Ẩm ${w.humidity}%',
                            if (w.windKph != null)
                              'Gió ${w.windKph!.round()} km/h',
                          ].join(' · '),
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: context.tt.bodySmall,
                        ),
                      ]),
                ),
              ]),
      ),
    );
  }
}
