import 'package:flutter/material.dart';

import '../../../core/widgets/widgets.dart';
import '../../../data/catalog.dart';
import '../data/trip_models.dart';

/// Colour per stop type (map pins + number badges).
Color stopColor(StopType t) => switch (t) {
      StopType.restaurant => const Color(0xFFF59E0B),
      StopType.hotel => const Color(0xFF8B5CF6),
      StopType.shopping => const Color(0xFFEC4899),
      StopType.other => const Color(0xFF64748B),
      StopType.attraction => VBrand.primaryDeep,
    };

IconData stopIcon(StopType t) => switch (t) {
      StopType.restaurant => Icons.restaurant_rounded,
      StopType.hotel => Icons.hotel_rounded,
      StopType.shopping => Icons.shopping_bag_rounded,
      StopType.other => Icons.place_rounded,
      StopType.attraction => Icons.photo_camera_rounded,
    };

String formatDuration(int minutes) {
  if (minutes < 60) return '$minutes phút';
  final h = minutes ~/ 60;
  final m = minutes % 60;
  return m == 0 ? '$h giờ' : '$h giờ $m phút';
}

String priceLabel(RoutePoint p) =>
    p.priceKnown ? formatVnd(p.estimatedCost) : 'Chưa có giá';

/// One stop of the day timeline (web `PlaceCard`, phone layout).
class StopCard extends StatelessWidget {
  const StopCard({
    super.key,
    required this.point,
    required this.index,
    required this.onTap,
    this.conflict = false,
    this.dragHandle,
    this.selected = false,
  });

  final RoutePoint point;
  final int index;
  final VoidCallback onTap;
  final bool conflict;
  final Widget? dragHandle;
  final bool selected;

  @override
  Widget build(BuildContext context) {
    final c = context.vc;
    final p = point;
    final color = stopColor(p.type);
    final closed = p.openStatus == 'CLOSED';
    return TapScale(
      onTap: onTap,
      child: AnimatedContainer(
        duration: const Duration(milliseconds: 200),
        padding: const EdgeInsets.all(VSpace.sm),
        decoration: BoxDecoration(
          color: c.surface,
          borderRadius: BorderRadius.circular(VRadius.lg),
          border: Border.all(
            color: conflict
                ? VBrand.warning
                : (selected ? VBrand.primary : c.border),
            width: conflict || selected ? 1.5 : 1,
          ),
          boxShadow: [
            BoxShadow(
                color: c.shadow, blurRadius: 16, offset: const Offset(0, 6))
          ],
        ),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Stack(clipBehavior: Clip.none, children: [
              NetImage(p.imageUrl,
                  width: 76,
                  height: 76,
                  radius: VRadius.md,
                  placeholderIcon: stopIcon(p.type),
                  showPlaceholderLabel: false),
              Positioned(
                left: -6,
                top: -6,
                child: Container(
                  width: 26,
                  height: 26,
                  alignment: Alignment.center,
                  decoration: BoxDecoration(
                    color: color,
                    shape: BoxShape.circle,
                    border: Border.all(color: c.surface, width: 2),
                  ),
                  child: Text('$index',
                      style: const TextStyle(
                          color: Colors.white,
                          fontWeight: FontWeight.w800,
                          fontSize: 12)),
                ),
              ),
            ]),
            const SizedBox(width: VSpace.sm),
            Expanded(
              child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(children: [
                      Icon(stopIcon(p.type), size: 13, color: color),
                      const SizedBox(width: 4),
                      Flexible(
                        child: Text(p.type.label,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style:
                                context.tt.labelSmall?.copyWith(color: color)),
                      ),
                      if ((p.rating ?? 0) > 0) ...[
                        const SizedBox(width: 8),
                        RatingPill(rating: p.rating),
                      ],
                    ]),
                    const SizedBox(height: 2),
                    Text(p.name,
                        maxLines: 2,
                        overflow: TextOverflow.ellipsis,
                        style: context.tt.titleSmall),
                    const SizedBox(height: 4),
                    Wrap(
                        spacing: 10,
                        runSpacing: 2,
                        crossAxisAlignment: WrapCrossAlignment.center,
                        children: [
                          _Meta(
                            icon: Icons.schedule_rounded,
                            text:
                                '${p.time}${p.endTime != null ? ' – ${p.endTime}' : ''}',
                            color: conflict ? VBrand.warning : null,
                          ),
                          _Meta(
                            icon: Icons.payments_outlined,
                            text: priceLabel(p) +
                                ((p.unitCost ?? 0) > 0 &&
                                        (p.quantity ?? 0) > 1 &&
                                        p.priceKnown
                                    ? ' (${formatVndCompact(p.unitCost)}×${p.quantity})'
                                    : ''),
                            color: p.priceKnown ? null : c.textMuted,
                          ),
                        ]),
                  ]),
            ),
            if (dragHandle != null) dragHandle!,
          ]),
          if (p.hours != null || closed || p.provider != null) ...[
            const SizedBox(height: 6),
            Wrap(spacing: 10, runSpacing: 2, children: [
              if (p.hours != null)
                _Meta(
                    icon: Icons.access_time_rounded,
                    text: 'Mở cửa: ${p.hours}',
                    color: closed ? VBrand.danger : null,
                    small: true),
              if (closed)
                _Meta(
                    icon: Icons.warning_amber_rounded,
                    text: 'Có thể đóng cửa lúc ${p.time}',
                    color: VBrand.danger,
                    small: true),
              if (sourceDisplayLabel(p.provider) != null)
                _Meta(
                    icon: Icons.verified_outlined,
                    text: 'Nguồn: ${sourceDisplayLabel(p.provider)}',
                    small: true),
            ]),
          ],
          if (conflict) ...[
            const SizedBox(height: 6),
            Row(children: [
              const Icon(Icons.warning_amber_rounded,
                  size: 15, color: VBrand.warning),
              const SizedBox(width: 6),
              Expanded(
                child: Text(
                    'Giờ kết thúc trùng điểm tiếp theo — bấm "Tối ưu" để xếp lại.',
                    style:
                        context.tt.bodySmall?.copyWith(color: VBrand.warning)),
              ),
            ]),
          ] else if (p.note != null && p.note!.isNotEmpty) ...[
            const SizedBox(height: 6),
            Container(
              width: double.infinity,
              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
              decoration: BoxDecoration(
                  color: c.surface2,
                  borderRadius: BorderRadius.circular(VRadius.sm)),
              child: Text(p.note!,
                  maxLines: 3,
                  overflow: TextOverflow.ellipsis,
                  style: context.tt.bodySmall?.copyWith(height: 1.4)),
            ),
          ],
        ]),
      ),
    );
  }
}

class _Meta extends StatelessWidget {
  const _Meta(
      {required this.icon, required this.text, this.color, this.small = false});
  final IconData icon;
  final String text;
  final Color? color;
  final bool small;

  @override
  Widget build(BuildContext context) {
    final fg = color ?? context.vc.text;
    return Row(mainAxisSize: MainAxisSize.min, children: [
      Icon(icon, size: small ? 12 : 14, color: color ?? context.vc.textMuted),
      const SizedBox(width: 3),
      Flexible(
        child: Text(
          text,
          maxLines: 1,
          overflow: TextOverflow.ellipsis,
          style: (small ? context.tt.labelSmall : context.tt.labelMedium)
              ?.copyWith(
                  color: small && color == null ? context.vc.textMuted : fg),
        ),
      ),
    ]);
  }
}

/// Travel connector between two stops ("2,3 km · 12 phút").
class LegRow extends StatelessWidget {
  const LegRow(
      {super.key,
      required this.leg,
      this.label,
      this.icon,
      this.samePlace = false});
  final Leg? leg;
  final String? label;
  final IconData? icon;
  final bool samePlace;

  @override
  Widget build(BuildContext context) {
    final c = context.vc;
    final l = leg;
    final IconData ic = icon ??
        (l == null
            ? Icons.more_vert_rounded
            : (l.meters < 1000
                ? Icons.directions_walk_rounded
                : (l.meters < 5000
                    ? Icons.two_wheeler_rounded
                    : Icons.directions_car_rounded)));
    final text = samePlace
        ? 'Cùng vị trí'
        : l == null
            ? '${label != null ? '$label · ' : ''}chưa tính được khoảng cách'
            : '${label != null ? '$label · ' : ''}${(l.meters / 1000).toStringAsFixed(1).replaceAll('.', ',')} km · ${l.minutes} phút';
    return Padding(
      padding: const EdgeInsets.only(left: 30),
      child: Row(children: [
        Container(width: 2, height: 34, color: c.border),
        const SizedBox(width: 14),
        Icon(ic, size: 15, color: c.textMuted),
        const SizedBox(width: 6),
        Expanded(
            child: Text(text,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: context.tt.labelSmall?.copyWith(color: c.textMuted))),
      ]),
    );
  }
}
