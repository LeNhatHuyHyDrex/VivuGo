import 'package:flutter/material.dart';

import '../../../core/widgets/widgets.dart';
import '../data/trip_models.dart';
import 'stop_card.dart';

/// Markers + route line of one day: lodging → stops → lodging (straight
/// segments between real coordinates; stops without coordinates are skipped).
({List<VMapMarker> markers, List<LatLng> line}) dayMapData(
  List<RoutePoint> stops,
  LodgingStay? lodging, {
  String? selectedId,
  void Function(RoutePoint p)? onTap,
}) {
  final markers = <VMapMarker>[];
  final line = <LatLng>[];
  final home = lodging != null && lodging.hasCoords
      ? LatLng(lodging.lat!, lodging.lng!)
      : null;
  if (home != null) {
    markers.add(VMapMarker(
        id: 'lodging',
        point: home,
        icon: Icons.hotel_rounded,
        color: stopColor(StopType.hotel)));
    line.add(home);
  }
  for (var i = 0; i < stops.length; i++) {
    final p = stops[i];
    if (!p.hasCoords) continue;
    final pt = LatLng(p.lat!, p.lng!);
    markers.add(VMapMarker(
      id: p.id,
      point: pt,
      label: '${i + 1}',
      color: stopColor(p.type),
      selected: p.id == selectedId,
      onTap: onTap == null ? null : () => onTap(p),
    ));
    line.add(pt);
  }
  if (home != null && line.length > 1) line.add(home);
  return (markers: markers, line: line);
}

/// Compact map card of the selected day.
class DayMapCard extends StatelessWidget {
  const DayMapCard(
      {super.key,
      required this.day,
      required this.stops,
      required this.lodging,
      required this.onExpand,
      this.selectedId,
      this.onTapStop});
  final int day;
  final List<RoutePoint> stops;
  final LodgingStay? lodging;
  final VoidCallback onExpand;
  final String? selectedId;
  final void Function(RoutePoint p)? onTapStop;

  @override
  Widget build(BuildContext context) {
    final c = context.vc;
    final data =
        dayMapData(stops, lodging, selectedId: selectedId, onTap: onTapStop);
    final missing = stops.where((p) => !p.hasCoords).length;
    return ClipRRect(
      borderRadius: BorderRadius.circular(VRadius.lg),
      child: Container(
        height: 210,
        decoration: BoxDecoration(
            color: c.surface2,
            border: Border.all(color: c.border),
            borderRadius: BorderRadius.circular(VRadius.lg)),
        child: Stack(children: [
          if (data.markers.isEmpty)
            Center(
              child: Column(mainAxisSize: MainAxisSize.min, children: [
                Icon(Icons.map_outlined, color: c.textMuted, size: 32),
                const SizedBox(height: 6),
                Text('Ngày này chưa có điểm nào có tọa độ',
                    style: context.tt.bodySmall),
              ]),
            )
          else
            VMap(
              key: ValueKey('day-$day-${data.markers.length}'),
              markers: data.markers,
              polylines: data.line.length > 1 ? [data.line] : const [],
              interactive: false,
              onTap: onExpand,
            ),
          Positioned(
            right: 10,
            top: 10,
            child: VIconButton(
                icon: Icons.open_in_full_rounded,
                tooltip: 'Mở bản đồ lớn',
                onPressed: onExpand,
                size: 38),
          ),
          if (missing > 0)
            Positioned(
              left: 10,
              top: 10,
              child: VBadge('$missing điểm chưa có tọa độ',
                  icon: Icons.info_outline_rounded, onImage: true),
            ),
        ]),
      ),
    );
  }
}

/// Full-screen map of one day with a swipeable strip of stop cards.
class TripMapPage extends StatefulWidget {
  const TripMapPage(
      {super.key,
      required this.title,
      required this.stops,
      required this.lodging,
      required this.onNavigate});
  final String title;
  final List<RoutePoint> stops;
  final LodgingStay? lodging;
  final void Function(double lat, double lng) onNavigate;

  @override
  State<TripMapPage> createState() => _TripMapPageState();
}

class _TripMapPageState extends State<TripMapPage> {
  final _map = MapController();
  final _pager = PageController(viewportFraction: 0.86);
  String? _selected;

  void _focus(RoutePoint p, {bool fromMap = false}) {
    setState(() => _selected = p.id);
    if (p.hasCoords) _map.move(LatLng(p.lat!, p.lng!), 15);
    if (fromMap) {
      final i = widget.stops.indexOf(p);
      if (i >= 0) {
        _pager.animateToPage(i,
            duration: const Duration(milliseconds: 300), curve: Curves.easeOut);
      }
    }
  }

  @override
  void dispose() {
    _pager.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final data = dayMapData(widget.stops, widget.lodging,
        selectedId: _selected, onTap: (p) => _focus(p, fromMap: true));
    return Scaffold(
      extendBodyBehindAppBar: true,
      appBar: AppBar(
        backgroundColor: Colors.transparent,
        leading: Padding(
          padding: const EdgeInsets.all(8),
          child: VIconButton(
              icon: Icons.close_rounded,
              tooltip: 'Đóng',
              onPressed: () => Navigator.pop(context)),
        ),
        title: GlassPanel(
          radius: VRadius.pill,
          padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
          child: Text(widget.title, style: context.tt.labelLarge),
        ),
      ),
      body: Stack(children: [
        Positioned.fill(
          child: VMap(
            controller: _map,
            markers: data.markers,
            polylines: data.line.length > 1 ? [data.line] : const [],
          ),
        ),
        if (widget.stops.isNotEmpty)
          Positioned(
            left: 0,
            right: 0,
            bottom: MediaQuery.paddingOf(context).bottom + VSpace.md,
            height: (56 + MediaQuery.textScalerOf(context).scale(14) * 5.2)
                .clamp(128.0, 220.0),
            child: PageView.builder(
              controller: _pager,
              itemCount: widget.stops.length,
              onPageChanged: (i) => _focus(widget.stops[i]),
              itemBuilder: (context, i) {
                final p = widget.stops[i];
                return Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 6),
                  child: VCard(
                    padding: const EdgeInsets.all(VSpace.sm),
                    child: Row(children: [
                      NetImage(p.imageUrl,
                          width: 72,
                          height: 72,
                          radius: VRadius.md,
                          placeholderIcon: stopIcon(p.type),
                          showPlaceholderLabel: false),
                      const SizedBox(width: VSpace.sm),
                      Expanded(
                        child: SingleChildScrollView(
                          child: Column(
                              mainAxisSize: MainAxisSize.min,
                              crossAxisAlignment: CrossAxisAlignment.start,
                              mainAxisAlignment: MainAxisAlignment.center,
                              children: [
                                Text(
                                    '${i + 1} · ${p.time}${p.endTime != null ? ' – ${p.endTime}' : ''}',
                                    style: context.tt.labelSmall
                                        ?.copyWith(color: stopColor(p.type))),
                                Text(p.name,
                                    maxLines: 2,
                                    overflow: TextOverflow.ellipsis,
                                    style: context.tt.titleSmall),
                                Text(
                                    p.hasCoords
                                        ? priceLabel(p)
                                        : 'Chưa có tọa độ',
                                    style: context.tt.bodySmall),
                              ]),
                        ),
                      ),
                      if (p.hasCoords)
                        VIconButton(
                            icon: Icons.near_me_rounded,
                            tooltip: 'Chỉ đường',
                            onPressed: () => widget.onNavigate(p.lat!, p.lng!)),
                    ]),
                  ),
                );
              },
            ),
          ),
      ]),
    );
  }
}
