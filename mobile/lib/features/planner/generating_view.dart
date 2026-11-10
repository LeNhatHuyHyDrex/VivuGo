import 'dart:async';
import 'dart:math' as math;

import 'package:flutter/material.dart';

import '../../core/widgets/widgets.dart';

/// Full-screen "AI đang lên lịch" state. Steps rotate on a timer only as a
/// progress narrative of what the backend planner does; nothing is faked as
/// a result. [onCancel] drops the pending result.
class GeneratingView extends StatefulWidget {
  const GeneratingView(
      {super.key,
      required this.city,
      required this.days,
      required this.onCancel});
  final String city;
  final int days;
  final VoidCallback onCancel;

  @override
  State<GeneratingView> createState() => _GeneratingViewState();
}

class _GeneratingViewState extends State<GeneratingView>
    with SingleTickerProviderStateMixin {
  late final AnimationController _spin =
      AnimationController(vsync: this, duration: const Duration(seconds: 6))
        ..repeat();
  Timer? _timer;
  int _index = 0;

  List<(IconData, String)> get _phases => [
        (
          Icons.travel_explore_rounded,
          'Đang tìm địa điểm thật ở ${widget.city}…'
        ),
        (Icons.restaurant_rounded, 'Đang chọn quán ăn đúng giờ cơm…'),
        (Icons.hotel_rounded, 'Đang chọn một chỗ ở cho cả chuyến…'),
        (Icons.schedule_rounded, 'Đang xếp giờ theo giờ mở cửa…'),
        (Icons.cloud_rounded, 'Đang xem dự báo thời tiết…'),
        (Icons.payments_rounded, 'Đang cộng chi phí từ giá thật…'),
      ];

  @override
  void initState() {
    super.initState();
    _timer = Timer.periodic(const Duration(milliseconds: 2600), (_) {
      if (mounted) setState(() => _index = (_index + 1) % _phases.length);
    });
  }

  @override
  void dispose() {
    _timer?.cancel();
    _spin.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final c = context.vc;
    final phase = _phases[_index];
    return Material(
      color: c.bg,
      child: SafeArea(
        child: Padding(
          padding: const EdgeInsets.all(VSpace.xl),
          child: Column(children: [
            const Spacer(),
            SizedBox(
              width: 180,
              height: 180,
              child: AnimatedBuilder(
                animation: _spin,
                builder: (context, _) => CustomPaint(
                  painter: _OrbitPainter(
                      t: _spin.value, ring: c.border, dark: context.isDark),
                  child: Center(
                    child: Container(
                      width: 84,
                      height: 84,
                      decoration: BoxDecoration(
                        gradient: VBrand.gradient,
                        shape: BoxShape.circle,
                        boxShadow: [
                          BoxShadow(
                            color: VBrand.primary.withValues(
                                alpha: 0.25 +
                                    0.2 *
                                        math
                                            .sin(_spin.value * 2 * math.pi * 3)
                                            .abs()),
                            blurRadius: 30,
                            spreadRadius: 4,
                          ),
                        ],
                      ),
                      child: const Icon(Icons.auto_awesome_rounded,
                          size: 40, color: VBrand.onPrimary),
                    ),
                  ),
                ),
              ),
            ),
            const SizedBox(height: VSpace.xl),
            Text('AI đang lên lịch trình',
                style: context.tt.headlineSmall, textAlign: TextAlign.center),
            const SizedBox(height: VSpace.xs),
            Text(
              '${widget.city}${widget.days > 0 ? ' · ${widget.days} ngày' : ''}',
              style: context.tt.bodyMedium?.copyWith(color: c.textMuted),
            ),
            const SizedBox(height: VSpace.lg),
            AnimatedSwitcher(
              duration: const Duration(milliseconds: 350),
              transitionBuilder: (child, a) => FadeTransition(
                opacity: a,
                child: SlideTransition(
                    position:
                        Tween(begin: const Offset(0, 0.3), end: Offset.zero)
                            .animate(a),
                    child: child),
              ),
              child: Row(
                key: ValueKey(_index),
                mainAxisSize: MainAxisSize.min,
                children: [
                  Icon(phase.$1, size: 18, color: c.primaryText),
                  const SizedBox(width: 8),
                  Flexible(
                      child: Text(phase.$2,
                          style: context.tt.bodyMedium,
                          textAlign: TextAlign.center)),
                ],
              ),
            ),
            const SizedBox(height: VSpace.lg),
            ClipRRect(
              borderRadius: BorderRadius.circular(VRadius.pill),
              child: LinearProgressIndicator(
                  minHeight: 5,
                  backgroundColor: c.surface2,
                  color: VBrand.primary),
            ),
            const SizedBox(height: VSpace.sm),
            Text('Có thể mất đến 1–2 phút.', style: context.tt.bodySmall),
            const Spacer(),
            VButton(
                label: 'Hủy',
                icon: Icons.close_rounded,
                variant: VButtonVariant.outline,
                onPressed: widget.onCancel),
          ]),
        ),
      ),
    );
  }
}

class _OrbitPainter extends CustomPainter {
  _OrbitPainter({required this.t, required this.ring, required this.dark});
  final double t;
  final Color ring;
  final bool dark;

  @override
  void paint(Canvas canvas, Size size) {
    final center = size.center(Offset.zero);
    final paint = Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = 1.5
      ..color = ring;
    canvas.drawCircle(center, size.width / 2 - 6, paint);
    canvas.drawCircle(center, size.width / 2 - 30, paint);
    final dots = [
      (r: size.width / 2 - 6, speed: 1.0, color: VBrand.primary, s: 7.0),
      (r: size.width / 2 - 6, speed: 1.0, color: VBrand.accent, s: 5.0),
      (r: size.width / 2 - 30, speed: -1.6, color: VBrand.primaryDeep, s: 6.0),
    ];
    for (var i = 0; i < dots.length; i++) {
      final d = dots[i];
      final a = t * 2 * math.pi * d.speed + i * 2.1;
      canvas.drawCircle(center + Offset(math.cos(a) * d.r, math.sin(a) * d.r),
          d.s, Paint()..color = d.color);
    }
  }

  @override
  bool shouldRepaint(_OrbitPainter old) => old.t != t || old.ring != ring;
}
