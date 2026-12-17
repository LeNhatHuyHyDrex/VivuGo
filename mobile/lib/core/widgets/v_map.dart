import 'package:flutter/material.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:latlong2/latlong.dart' hide Path;

export 'package:flutter_map/flutter_map.dart' show MapController;
export 'package:latlong2/latlong.dart' show LatLng, Distance;

import '../theme/tokens.dart';

/// Default centre (Đà Nẵng) when nothing has coordinates.
const defaultMapCenter = LatLng(16.0544, 108.2022);

@immutable
class VMapMarker {
  const VMapMarker({
    required this.id,
    required this.point,
    this.icon = Icons.place_rounded,
    this.color = VBrand.primaryDeep,
    this.label,
    this.onTap,
    this.selected = false,
  });

  final String id;
  final LatLng point;
  final IconData icon;
  final Color color;

  /// Short text drawn inside the pin instead of [icon] (e.g. stop number "3").
  final String? label;
  final VoidCallback? onTap;
  final bool selected;
}

/// OpenStreetMap map (same provider as the web Leaflet maps, no API key).
/// Dark mode inverts the tiles so the map matches the theme.
///
/// Pass a [controller] to move the camera (`controller.move(point, zoom)`).
class VMap extends StatelessWidget {
  const VMap({
    super.key,
    this.markers = const [],
    this.polylines = const [],
    this.center,
    this.zoom = 13,
    this.controller,
    this.fitMarkers = true,
    this.interactive = true,
    this.userLocation,
    this.onTap,
    this.attributionBottomPadding = 0,
  });

  final List<VMapMarker> markers;

  /// Each list is one route line.
  final List<List<LatLng>> polylines;
  final LatLng? center;
  final double zoom;
  final MapController? controller;

  /// Fit the camera to all markers on first build (ignored with < 2 markers).
  final bool fitMarkers;
  final bool interactive;
  final LatLng? userLocation;
  final VoidCallback? onTap;
  final double attributionBottomPadding;

  @override
  Widget build(BuildContext context) {
    final dark = context.isDark;
    final points = markers.map((m) => m.point).toList();
    final initialCenter =
        center ?? (points.isNotEmpty ? points.first : defaultMapCenter);
    final fit = fitMarkers && points.length >= 2
        ? CameraFit.coordinates(
            coordinates: points, padding: const EdgeInsets.all(48), maxZoom: 15)
        : null;

    return FlutterMap(
      mapController: controller,
      options: MapOptions(
        initialCenter: initialCenter,
        initialZoom: zoom,
        initialCameraFit: fit,
        minZoom: 3,
        maxZoom: 18,
        onTap: onTap == null ? null : (_, __) => onTap!(),
        interactionOptions: InteractionOptions(
          flags: interactive
              ? InteractiveFlag.all & ~InteractiveFlag.rotate
              : InteractiveFlag.none,
        ),
      ),
      children: [
        TileLayer(
          urlTemplate: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
          // Some Vietnamese ISP resolvers return "no such domain" for openstreetmap.org.
          fallbackUrl: 'https://tile.openstreetmap.de/{z}/{x}/{y}.png',
          userAgentPackageName: 'com.vivugo.app',
          maxZoom: 19,
          // OSM has no dark style: invert the tiles in dark mode.
          tileBuilder: dark
              ? (context, tile, _) =>
                  darkModeTilesContainerBuilder(context, tile)
              : null,
        ),
        if (polylines.isNotEmpty)
          PolylineLayer(polylines: [
            for (final line in polylines)
              Polyline(
                  points: line,
                  strokeWidth: 4,
                  color: VBrand.primary.withValues(alpha: 0.9),
                  borderStrokeWidth: 2,
                  borderColor: Colors.white70),
          ]),
        if (userLocation != null)
          MarkerLayer(markers: [
            Marker(
              point: userLocation!,
              width: 22,
              height: 22,
              child: Container(
                decoration: BoxDecoration(
                  color: const Color(0xFF3B82F6),
                  shape: BoxShape.circle,
                  border: Border.all(color: Colors.white, width: 3),
                  boxShadow: const [
                    BoxShadow(
                        color: Color(0x553B82F6),
                        blurRadius: 10,
                        spreadRadius: 4)
                  ],
                ),
              ),
            ),
          ]),
        MarkerLayer(markers: [
          for (final m in markers)
            Marker(
              point: m.point,
              width: m.selected ? 52 : 40,
              height: m.selected ? 60 : 48,
              alignment: Alignment.topCenter,
              child: GestureDetector(onTap: m.onTap, child: _Pin(marker: m)),
            ),
        ]),
        Padding(
          padding: EdgeInsets.only(bottom: attributionBottomPadding),
          child: const RichAttributionWidget(
            alignment: AttributionAlignment.bottomLeft,
            showFlutterMapAttribution: false,
            attributions: [TextSourceAttribution('© OpenStreetMap')],
          ),
        ),
      ],
    );
  }
}

class _Pin extends StatelessWidget {
  const _Pin({required this.marker});
  final VMapMarker marker;

  @override
  Widget build(BuildContext context) {
    final size = marker.selected ? 44.0 : 34.0;
    return Column(mainAxisSize: MainAxisSize.min, children: [
      AnimatedContainer(
        duration: const Duration(milliseconds: 200),
        width: size,
        height: size,
        decoration: BoxDecoration(
          color: marker.color,
          shape: BoxShape.circle,
          border: Border.all(color: Colors.white, width: 2.5),
          boxShadow: [
            BoxShadow(
                color: marker.color.withValues(alpha: 0.45),
                blurRadius: 10,
                offset: const Offset(0, 4))
          ],
        ),
        alignment: Alignment.center,
        child: marker.label != null
            ? Text(marker.label!,
                style: const TextStyle(
                    color: Colors.white,
                    fontWeight: FontWeight.w800,
                    fontSize: 13))
            : Icon(marker.icon, color: Colors.white, size: size * 0.5),
      ),
      CustomPaint(size: const Size(10, 6), painter: _Tail(marker.color)),
    ]);
  }
}

class _Tail extends CustomPainter {
  _Tail(this.color);
  final Color color;

  @override
  void paint(Canvas canvas, Size size) {
    final path = Path()
      ..moveTo(0, 0)
      ..lineTo(size.width, 0)
      ..lineTo(size.width / 2, size.height)
      ..close();
    canvas.drawPath(path, Paint()..color = color);
  }

  @override
  bool shouldRepaint(_Tail old) => old.color != color;
}
