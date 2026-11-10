import 'package:flutter/material.dart';
import 'package:google_maps_flutter/google_maps_flutter.dart' as gmaps;

import 'location.dart';

/// Explore map surface.
///
/// Renders a real Google Map only when a provider is both selected by the
/// backend and keyed in this build. Otherwise it renders the real marker
/// coordinates with an explicit "no provider basemap" limitation — it never
/// pretends the marker surface is a provider map.
class ExploreMapPanel extends StatelessWidget {
  const ExploreMapPanel({
    required this.result,
    required this.onSelect,
    this.selectedId,
    super.key,
  });

  final MapMarkersResult result;
  final ValueChanged<MapMarker> onSelect;
  final String? selectedId;

  @override
  Widget build(BuildContext context) {
    final renderProviderMap =
        canRenderProviderMap(providerConfigured: result.providerConfigured);
    if (renderProviderMap) {
      return _googleMap();
    }
    return _limitationSurface(context);
  }

  Widget _googleMap() {
    final bounds = result.bounds;
    final center = gmaps.LatLng(
      (bounds.minLat + bounds.maxLat) / 2,
      (bounds.minLng + bounds.maxLng) / 2,
    );
    return gmaps.GoogleMap(
      key: const Key('explore-google-map'),
      initialCameraPosition: gmaps.CameraPosition(target: center, zoom: 12),
      markers: {
        for (final marker in result.markers)
          gmaps.Marker(
            markerId: gmaps.MarkerId(marker.id),
            position: gmaps.LatLng(marker.lat, marker.lng),
            infoWindow: gmaps.InfoWindow(title: marker.title),
            onTap: () => onSelect(marker),
          ),
      },
    );
  }

  Widget _limitationSurface(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Container(
          key: const Key('map-limitation'),
          width: double.infinity,
          margin: const EdgeInsets.only(bottom: 8),
          padding: const EdgeInsets.all(12),
          decoration: BoxDecoration(
            color: const Color(0xFFFFF7E6),
            borderRadius: BorderRadius.circular(12),
          ),
          child: Text(
            result.providerConfigured
                ? 'Backend đã chọn provider nhưng bản build này thiếu GOOGLE_MAPS_API_KEY, nên chỉ hiển thị ghim toạ độ thật.'
                : 'Backend đang để MAP_PROVIDER=NONE, nên VivuGo chỉ hiển thị ghim toạ độ thật thay vì giả lập bản đồ.',
            style: const TextStyle(fontSize: 12, color: Color(0xFFB45309)),
          ),
        ),
        Expanded(
          child: LayoutBuilder(
            builder: (context, constraints) {
              return Stack(
                children: [
                  for (final marker in result.markers)
                    Positioned(
                      left: result.bounds.project(marker.lat, marker.lng).left *
                              constraints.maxWidth -
                          18,
                      top: result.bounds.project(marker.lat, marker.lng).top *
                              constraints.maxHeight -
                          18,
                      child: GestureDetector(
                        key: Key('map-marker-${marker.id}'),
                        onTap: () => onSelect(marker),
                        child: Container(
                          width: 36,
                          height: 36,
                          alignment: Alignment.center,
                          decoration: BoxDecoration(
                            shape: BoxShape.circle,
                            color: marker.bookable
                                ? const Color(0xFF0B5C46)
                                : const Color(0xFF6E6E66),
                            border: Border.all(
                              color: selectedId == marker.id
                                  ? const Color(0xFF7DB8A6)
                                  : Colors.white,
                              width: selectedId == marker.id ? 4 : 3,
                            ),
                          ),
                          child: Text(
                            marker.bookable ? '★' : '•',
                            style: const TextStyle(color: Colors.white),
                          ),
                        ),
                      ),
                    ),
                ],
              );
            },
          ),
        ),
      ],
    );
  }
}
