import 'package:flutter/material.dart';

import '../../../core/widgets/widgets.dart';
import '../data/trip_models.dart';

enum LodgingRole {
  arrive('Nhận phòng · gửi hành lý'),
  stay('Xuất phát từ chỗ ở · về nghỉ tối'),
  depart('Trả phòng cuối chuyến');

  const LodgingRole(this.label);
  final String label;
}

/// The trip's single stay (web `LodgingCard`).
class LodgingCard extends StatelessWidget {
  const LodgingCard({
    super.key,
    required this.lodging,
    required this.role,
    required this.onSwap,
    required this.onEditPrice,
    this.onBook,
    this.onNavigate,
    this.booking,
  });

  final LodgingStay lodging;
  final LodgingRole role;
  final VoidCallback onSwap;
  final VoidCallback onEditPrice;

  /// Null when the stay has no catalog page.
  final VoidCallback? onBook;
  final VoidCallback? onNavigate;
  final MyBooking? booking;

  @override
  Widget build(BuildContext context) {
    final c = context.vc;
    final l = lodging;
    const purple = Color(0xFF8B5CF6);
    return VCard(
      padding: const EdgeInsets.all(VSpace.sm),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Row(children: [
          const Icon(Icons.bed_rounded, size: 15, color: purple),
          const SizedBox(width: 6),
          Expanded(
            child: Text(role.label,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: context.tt.labelSmall?.copyWith(color: purple)),
          ),
          if (l.isPartner)
            const VBadge('Đối tác VivuGo', icon: Icons.handshake_rounded),
        ]),
        const SizedBox(height: VSpace.xs),
        Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
          NetImage(l.imageUrl,
              width: 76,
              height: 76,
              radius: VRadius.md,
              placeholderIcon: Icons.hotel_rounded,
              showPlaceholderLabel: false),
          const SizedBox(width: VSpace.sm),
          Expanded(
            child:
                Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(l.name,
                  maxLines: 2,
                  overflow: TextOverflow.ellipsis,
                  style: context.tt.titleSmall),
              if (l.address.isNotEmpty)
                Text(l.address,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: context.tt.bodySmall),
              const SizedBox(height: 4),
              Wrap(
                  spacing: 10,
                  runSpacing: 2,
                  crossAxisAlignment: WrapCrossAlignment.center,
                  children: [
                    Text(
                        '${shortDate(l.checkInDate)} → ${shortDate(l.checkOutDate)}',
                        style: context.tt.labelMedium),
                    Text('${l.nights} đêm · ${l.rooms} phòng',
                        style: context.tt.labelMedium
                            ?.copyWith(color: c.textMuted)),
                    if ((l.rating ?? 0) > 0) RatingPill(rating: l.rating),
                  ]),
            ]),
          ),
        ]),
        const SizedBox(height: VSpace.sm),
        InkWell(
          borderRadius: BorderRadius.circular(VRadius.sm),
          onTap: onEditPrice,
          child: Container(
            padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
            decoration: BoxDecoration(
                color: c.surface2,
                borderRadius: BorderRadius.circular(VRadius.sm)),
            child: Row(children: [
              Icon(Icons.payments_outlined, size: 18, color: c.textMuted),
              const SizedBox(width: 8),
              Expanded(
                child: l.total > 0
                    ? Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                            Text(formatVnd(l.total),
                                style: context.tt.titleSmall),
                            Text(
                                'trọn ${l.nights} đêm · ${formatVnd(l.pricePerNight)}/đêm/phòng',
                                style: context.tt.bodySmall),
                          ])
                    : Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                            Text('Chưa có giá', style: context.tt.titleSmall),
                            Text('Chạm để nhập giá tay',
                                style: context.tt.bodySmall),
                          ]),
              ),
              Icon(Icons.edit_rounded, size: 16, color: c.textMuted),
            ]),
          ),
        ),
        const SizedBox(height: VSpace.sm),
        Wrap(
            spacing: 8,
            runSpacing: 8,
            crossAxisAlignment: WrapCrossAlignment.center,
            children: [
              if (onNavigate != null)
                VButton(
                    label: 'Chỉ đường',
                    icon: Icons.near_me_rounded,
                    compact: true,
                    variant: VButtonVariant.outline,
                    onPressed: onNavigate),
              VButton(
                  label: 'Đổi chỗ ở',
                  icon: Icons.swap_horiz_rounded,
                  compact: true,
                  variant: VButtonVariant.outline,
                  onPressed: onSwap),
              if (booking != null)
                VBadge(
                    'Đã đặt · ${booking!.bookingCode} · ${booking!.statusLabel}',
                    icon: Icons.check_circle_rounded)
              else if (l.canBook && onBook != null)
                VButton(
                    label: 'Đặt phòng',
                    icon: Icons.event_available_rounded,
                    compact: true,
                    onPressed: onBook)
              else if (onBook != null)
                VButton(
                    label: 'Xem chi tiết',
                    compact: true,
                    variant: VButtonVariant.ghost,
                    onPressed: onBook),
            ]),
      ]),
    );
  }
}
