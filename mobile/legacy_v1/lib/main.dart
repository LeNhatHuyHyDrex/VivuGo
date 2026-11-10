import 'dart:async';

import 'package:firebase_core/firebase_core.dart';
import 'package:flutter/material.dart';
import 'package:http/http.dart' as http;

import 'api_client.dart';
import 'auth_view.dart';
import 'booking_flow.dart';
import 'firebase_options.dart';
import 'location.dart';
import 'itinerary_editor.dart';
import 'map_panel.dart';
import 'notifications.dart';
import 'session.dart';
import 'weather_panel.dart';
import 'theme.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  await Firebase.initializeApp(options: DefaultFirebaseOptions.currentPlatform);
  runApp(const VivuGoApp());
}

class VivuGoApp extends StatelessWidget {
  const VivuGoApp({this.home, super.key});
  final Widget? home;

  @override
  Widget build(BuildContext context) => MaterialApp(
        title: 'VivuGo',
        debugShowCheckedModeBanner: false,
        theme: buildVivuTheme(),
        home: home ?? const AppShell(),
      );
}

/// Firebase auth gateway shared by the API client and the session controller.
final authGateway = FirebaseAuthGateway();

/// Authenticated API client: every request carries the current Firebase ID
/// token, refreshed once on HTTP 401.
final api = ApiClient(tokenProvider: authGateway.idToken);

class AppShell extends StatefulWidget {
  const AppShell({this.session, this.apiClient, super.key});

  /// Optional injected session (tests). Defaults to a Firebase-backed one.
  final SessionController? session;

  /// Optional injected API client (tests). Defaults to the global [api].
  final ApiClient? apiClient;

  @override
  State<AppShell> createState() => _AppShellState();
}

class _AppShellState extends State<AppShell> {
  late final SessionController _session;
  late final ApiClient _api;
  late final bool _ownsSession;
  int index = 0;

  @override
  void initState() {
    super.initState();
    _api = widget.apiClient ?? api;
    _ownsSession = widget.session == null;
    _session =
        widget.session ?? SessionController(auth: authGateway, api: _api);
    _session.start();
  }

  @override
  void dispose() {
    if (_ownsSession) _session.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => ListenableBuilder(
        listenable: _session,
        builder: (context, _) {
          final pages = <Widget>[
            _Home(onNavigate: (value) => setState(() => index = value)),
            _Explore(
              apiClient: _api,
              session: _session,
              onNavigate: (value) => setState(() => index = value),
            ),
            _Planner(apiClient: _api, session: _session),
            _Trips(session: _session, apiClient: _api),
            _Profile(session: _session, apiClient: _api),
          ];
          return Scaffold(
            body: SafeArea(
              child: IndexedStack(index: index, children: pages),
            ),
            bottomNavigationBar: NavigationBar(
              selectedIndex: index,
              onDestinationSelected: (value) => setState(() => index = value),
              destinations: const [
                NavigationDestination(
                  icon: Icon(Icons.home_outlined),
                  selectedIcon: Icon(Icons.home),
                  label: 'Trang chủ',
                ),
                NavigationDestination(
                  icon: Icon(Icons.explore_outlined),
                  selectedIcon: Icon(Icons.explore),
                  label: 'Khám phá',
                ),
                NavigationDestination(
                  icon: Icon(Icons.auto_awesome_outlined),
                  selectedIcon: Icon(Icons.auto_awesome),
                  label: 'AI Planner',
                ),
                NavigationDestination(
                  icon: Icon(Icons.route_outlined),
                  selectedIcon: Icon(Icons.route),
                  label: 'Chuyến đi',
                ),
                NavigationDestination(
                  icon: Icon(Icons.person_outline),
                  selectedIcon: Icon(Icons.person),
                  label: 'Hồ sơ',
                ),
              ],
            ),
          );
        },
      );
}

class _Home extends StatefulWidget {
  const _Home({required this.onNavigate});
  final ValueChanged<int> onNavigate;

  @override
  State<_Home> createState() => _HomeState();
}

class _HomeState extends State<_Home> {
  String status = 'Đang kiểm tra backend…';

  @override
  void initState() {
    super.initState();
    checkBackend();
  }

  Future<void> checkBackend() async {
    try {
      final response = await http
          .get(Uri.parse('$apiRootUrl/health/ready'))
          .timeout(const Duration(seconds: 8));
      if (mounted) {
        setState(
          () => status = response.statusCode == 200
              ? 'Backend và database sẵn sàng'
              : 'Backend chưa sẵn sàng',
        );
      }
    } catch (_) {
      if (mounted) setState(() => status = 'Chưa kết nối được backend local');
    }
  }

  @override
  Widget build(BuildContext context) {
    final colors = Theme.of(context).colorScheme;
    return ListView(
      padding: const EdgeInsets.fromLTRB(16, 14, 16, 28),
      children: [
        Row(
          children: [
            const Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text('Xin chào, traveller',
                      style: TextStyle(
                          color: VivuColors.neutral500, fontSize: 13)),
                  SizedBox(height: 3),
                  Text('Sẵn sàng đi đâu hôm nay?',
                      style: TextStyle(
                          fontSize: 22,
                          fontWeight: FontWeight.w800,
                          letterSpacing: -0.4)),
                ],
              ),
            ),
            IconButton.filledTonal(
              tooltip: 'Kiểm tra kết nối',
              onPressed: checkBackend,
              icon: const Icon(Icons.refresh_rounded),
            ),
          ],
        ),
        const SizedBox(height: 16),
        Container(
          padding: const EdgeInsets.fromLTRB(20, 20, 20, 18),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(24),
            gradient: const LinearGradient(
              colors: [VivuColors.teal800, Color(0xFF17657D)],
              begin: Alignment.topLeft,
              end: Alignment.bottomRight,
            ),
            boxShadow: const [
              BoxShadow(
                  color: Color(0x220B5C46),
                  blurRadius: 22,
                  offset: Offset(0, 10)),
            ],
          ),
          child: Stack(
            children: [
              Positioned(
                  right: -24,
                  top: -32,
                  child: Icon(Icons.travel_explore,
                      size: 150, color: Colors.white.withValues(alpha: 0.07))),
              Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(children: [
                    Container(
                      width: 40,
                      height: 40,
                      decoration: BoxDecoration(
                          color: Colors.white.withValues(alpha: 0.16),
                          borderRadius: BorderRadius.circular(13)),
                      child: const Icon(Icons.explore_rounded,
                          color: Colors.white),
                    ),
                    const Spacer(),
                    const Text('VIVUGO',
                        style: TextStyle(
                            color: Color(0xBFFFFFFF),
                            fontSize: 11,
                            fontWeight: FontWeight.w800,
                            letterSpacing: 1.6)),
                  ]),
                  const SizedBox(height: 24),
                  const Text('Đi đúng nơi,\ntheo cách của bạn.',
                      style: TextStyle(
                          color: Colors.white,
                          fontSize: 27,
                          height: 1.08,
                          fontWeight: FontWeight.w800,
                          letterSpacing: -0.7)),
                  const SizedBox(height: 10),
                  const Text('Khám phá những trải nghiệm đáng nhớ.',
                      style: TextStyle(color: Color(0xD9FFFFFF), fontSize: 13)),
                  const SizedBox(height: 18),
                  AnimatedSwitcher(
                    duration: const Duration(milliseconds: 220),
                    child: Container(
                      key: ValueKey(status),
                      padding: const EdgeInsets.symmetric(
                          horizontal: 11, vertical: 10),
                      decoration: BoxDecoration(
                          color: Colors.black.withValues(alpha: 0.15),
                          borderRadius: BorderRadius.circular(13)),
                      child: Row(children: [
                        Icon(
                            status.contains('sẵn sàng')
                                ? Icons.check_circle_outline
                                : Icons.sync_rounded,
                            size: 17,
                            color: Colors.white),
                        const SizedBox(width: 8),
                        Expanded(
                            child: Text(status,
                                style: const TextStyle(
                                    color: Colors.white,
                                    fontSize: 12,
                                    fontWeight: FontWeight.w600))),
                      ]),
                    ),
                  ),
                ],
              ),
            ],
          ),
        ),
        const SizedBox(height: 22),
        const _DestinationSpotlight(),
        const SizedBox(height: 26),
        Row(
          crossAxisAlignment: CrossAxisAlignment.end,
          children: [
            const Expanded(
                child: Text('Bắt đầu hành trình',
                    style: TextStyle(
                        fontSize: 21,
                        fontWeight: FontWeight.w800,
                        letterSpacing: -0.3))),
            Text('3 lựa chọn',
                style: TextStyle(
                    color: colors.primary,
                    fontSize: 12,
                    fontWeight: FontWeight.w700)),
          ],
        ),
        const SizedBox(height: 5),
        const Text('Mọi thứ cần thiết để chuyến đi bắt đầu thật nhẹ nhàng.',
            style: TextStyle(color: VivuColors.neutral500, fontSize: 13)),
        const SizedBox(height: 14),
        _Action(
            icon: Icons.explore_outlined,
            title: 'Tìm nơi đáng đi',
            subtitle: 'Khám phá điểm đến có nguồn rõ ràng',
            onTap: () => widget.onNavigate(1)),
        _Action(
            icon: Icons.auto_awesome_outlined,
            title: 'Lập lịch trình bằng AI',
            subtitle: 'Kế hoạch theo sở thích và ngân sách',
            onTap: () => widget.onNavigate(2)),
        _Action(
            icon: Icons.route_outlined,
            title: 'Quản lý chuyến đi',
            subtitle: 'Lưu và theo dõi hành trình của bạn',
            onTap: () => widget.onNavigate(3)),
      ],
    );
  }
}

class _DestinationSpotlight extends StatelessWidget {
  const _DestinationSpotlight();

  @override
  Widget build(BuildContext context) => SizedBox(
        height: 168,
        child: ListView(
          scrollDirection: Axis.horizontal,
          children: const [
            _SpotlightCard(
              title: 'Đà Nẵng',
              subtitle: 'Biển xanh · nhịp sống nhẹ',
              imageUrl:
                  'https://images.unsplash.com/photo-1559592413-7cec4d0cae2b?auto=format&fit=crop&w=900&q=80',
              color: VivuColors.teal800,
            ),
            SizedBox(width: 12),
            _SpotlightCard(
              title: 'Đà Lạt',
              subtitle: 'Sương sớm · những góc chill',
              imageUrl:
                  'https://images.unsplash.com/photo-1528127269322-539801943592?auto=format&fit=crop&w=900&q=80',
              color: VivuColors.purple500,
            ),
            SizedBox(width: 12),
            _SpotlightCard(
              title: 'Hội An',
              subtitle: 'Phố cổ · hoàng hôn vàng',
              imageUrl:
                  'https://images.unsplash.com/photo-1559592413-7cec4d0cae2b?auto=format&fit=crop&w=900&q=80',
              color: VivuColors.coral500,
            ),
          ],
        ),
      );
}

class _SpotlightCard extends StatelessWidget {
  const _SpotlightCard(
      {required this.title,
      required this.subtitle,
      required this.imageUrl,
      required this.color});
  final String title;
  final String subtitle;
  final String imageUrl;
  final Color color;

  @override
  Widget build(BuildContext context) => SizedBox(
        width: 255,
        child: ClipRRect(
          borderRadius: BorderRadius.circular(22),
          child: Stack(
            fit: StackFit.expand,
            children: [
              Image.network(imageUrl,
                  fit: BoxFit.cover,
                  errorBuilder: (_, __, ___) => Container(color: color)),
              DecoratedBox(
                decoration: BoxDecoration(
                  gradient: LinearGradient(
                    begin: Alignment.topCenter,
                    end: Alignment.bottomCenter,
                    colors: [Colors.transparent, color.withValues(alpha: 0.92)],
                  ),
                ),
              ),
              Positioned(
                left: 16,
                right: 16,
                bottom: 14,
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(title,
                        style: const TextStyle(
                            color: Colors.white,
                            fontSize: 20,
                            fontWeight: FontWeight.w800)),
                    const SizedBox(height: 3),
                    Text(subtitle,
                        style: const TextStyle(
                            color: Color(0xE6FFFFFF), fontSize: 12)),
                  ],
                ),
              ),
            ],
          ),
        ),
      );
}

class _Action extends StatelessWidget {
  const _Action({
    required this.icon,
    required this.title,
    required this.subtitle,
    required this.onTap,
  });
  final IconData icon;
  final String title;
  final String subtitle;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) => Card(
        margin: const EdgeInsets.only(bottom: 10),
        child: InkWell(
          onTap: onTap,
          borderRadius: BorderRadius.circular(16),
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 13),
            child: Row(
              children: [
                Container(
                  width: 46,
                  height: 46,
                  decoration: BoxDecoration(
                    color: VivuColors.teal50,
                    borderRadius: BorderRadius.circular(14),
                  ),
                  child: Icon(icon, color: VivuColors.teal700),
                ),
                const SizedBox(width: 13),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(title,
                          style: const TextStyle(fontWeight: FontWeight.w800)),
                      const SizedBox(height: 4),
                      Text(subtitle,
                          style: const TextStyle(
                              color: VivuColors.neutral500, fontSize: 12)),
                    ],
                  ),
                ),
                const Icon(Icons.arrow_forward_ios_rounded,
                    size: 15, color: VivuColors.neutral500),
              ],
            ),
          ),
        ),
      );
}

class _Explore extends StatefulWidget {
  const _Explore(
      {required this.apiClient,
      required this.session,
      required this.onNavigate});
  final ApiClient apiClient;
  final SessionController session;
  final ValueChanged<int> onNavigate;

  @override
  State<_Explore> createState() => _ExploreState();
}

class _ExploreState extends State<_Explore> {
  final query = TextEditingController();
  late final LocationService location = LocationService(widget.apiClient);
  List<Map<String, dynamic>> items = [];
  MapMarkersResult? markersResult;
  bool loading = true;
  bool bookableOnly = false;
  String? selectedType;
  String? selectedAccommodationType;
  bool showMap = false;
  final Set<String> selectedPlanIds = <String>{};
  bool showSelectedSheet = false;
  bool markersLoading = false;
  String? error;
  String? markersError;
  Timer? _searchDebounce;
  int _requestVersion = 0;

  @override
  void initState() {
    super.initState();
    load();
  }

  Future<void> load() async {
    final requestVersion = ++_requestVersion;
    if (mounted) {
      setState(() {
        loading = true;
        error = null;
      });
    }
    try {
      final payload = await widget.apiClient.get(
        '/catalog/items',
        query: {
          'limit': '50',
          if (query.text.trim().isNotEmpty) 'q': query.text.trim(),
          if (selectedType != null) 'type': selectedType!,
          if (selectedAccommodationType != null)
            'accommodation_type': selectedAccommodationType!,
          if (bookableOnly) 'bookable_only': 'true',
        },
      );
      final raw = payload['data'] as List<dynamic>? ?? const [];
      if (mounted && requestVersion == _requestVersion) {
        setState(() {
          items = raw.whereType<Map<String, dynamic>>().toList();
          loading = false;
        });
      }
    } catch (exception) {
      if (mounted && requestVersion == _requestVersion) {
        setState(() {
          loading = false;
          error = exception.toString();
        });
      }
    }
    if (requestVersion == _requestVersion) await loadMarkers();
  }

  Future<void> loadMarkers() async {
    setState(() {
      markersLoading = true;
      markersError = null;
    });
    try {
      final result = await location.markers(
        lat: 16.0544,
        lng: 108.2022,
        radiusKm: 50,
        q: query.text.trim(),
        type: selectedType,
        bookableOnly: bookableOnly,
      );
      if (mounted) {
        setState(() {
          markersResult = result;
          markersLoading = false;
        });
      }
    } catch (exception) {
      if (mounted) {
        setState(() {
          markersLoading = false;
          markersError = exception.toString();
        });
      }
    }
  }

  @override
  void dispose() {
    _searchDebounce?.cancel();
    query.dispose();
    super.dispose();
  }

  List<MapMarker> get _visibleMarkers {
    final search = query.text.trim().toLowerCase();
    final all = markersResult?.markers ?? const <MapMarker>[];
    return all
        .where(
          (marker) =>
              (search.isEmpty || marker.title.toLowerCase().contains(search)) &&
              (!bookableOnly || marker.bookable),
        )
        .toList();
  }

  Map<String, dynamic>? _itemForSlug(String slug) {
    for (final item in items) {
      if (item['slug'] == slug) return item;
    }
    return null;
  }

  void _openDetails({
    required String name,
    required String city,
    required String type,
    required bool bookable,
    required double lat,
    required double lng,
    required String? accommodationId,
    String? imageUrl,
  }) {
    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      builder: (context) => SingleChildScrollView(
        padding: const EdgeInsets.fromLTRB(16, 0, 16, 24),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            if (imageUrl != null && imageUrl.startsWith('http'))
              ClipRRect(
                borderRadius: BorderRadius.circular(20),
                child: Image.network(
                  imageUrl,
                  height: 180,
                  width: double.infinity,
                  fit: BoxFit.cover,
                  errorBuilder: (_, __, ___) => _detailImageFallback(),
                ),
              )
            else
              _detailImageFallback(),
            const SizedBox(height: 18),
            Text(
              name,
              style: const TextStyle(fontSize: 22, fontWeight: FontWeight.w800),
            ),
            const SizedBox(height: 6),
            Text(
              '${city.isEmpty ? 'Đà Nẵng' : city} · $type',
              style: const TextStyle(color: Color(0xFF6E6E66)),
            ),
            const SizedBox(height: 12),
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
              decoration: BoxDecoration(
                color: bookable
                    ? const Color(0xFFE7F5EF)
                    : const Color(0xFFF0EDF8),
                borderRadius: BorderRadius.circular(12),
              ),
              child: Text(
                bookable ? 'Có thể đặt phòng' : 'Chỉ khám phá',
                style: TextStyle(
                  fontWeight: FontWeight.w700,
                  color: bookable
                      ? const Color(0xFF126B45)
                      : const Color(0xFF64479B),
                ),
              ),
            ),
            const SizedBox(height: 16),
            WeatherPanel(
              locationLabel: 'Thời tiết tại $name',
              load: () => location.weather(lat: lat, lng: lng),
            ),
            if (bookable && accommodationId != null) ...[
              const SizedBox(height: 16),
              SizedBox(
                width: double.infinity,
                child: FilledButton.icon(
                  onPressed: () {
                    Navigator.of(context).pop();
                    Navigator.of(this.context).push(
                      MaterialPageRoute<void>(
                        builder: (_) => MobileBookingFlow(
                          apiClient: widget.apiClient,
                          session: widget.session,
                          accommodationId: accommodationId,
                          accommodationName: name,
                        ),
                      ),
                    );
                  },
                  icon: const Icon(Icons.hotel_outlined),
                  label: const Text('Chọn phòng và đặt ngay'),
                ),
              ),
            ],
          ],
        ),
      ),
    );
  }

  void _openMarker(MapMarker marker) {
    final item = _itemForSlug(marker.slug);
    _openDetails(
      name: marker.title,
      city: '${(item?['location'] as Map?)?['city'] ?? ''}',
      type: '${item?['type'] ?? marker.type}',
      bookable: marker.bookable,
      lat: marker.lat,
      lng: marker.lng,
      accommodationId:
          marker.bookable && item != null ? item['id']?.toString() : null,
      imageUrl: _imageUrl(item),
    );
  }

  void _togglePlanItem(Map<String, dynamic> item) {
    final id = item['id']?.toString();
    if (id == null || id.isEmpty) return;
    setState(() {
      if (!selectedPlanIds.add(id)) selectedPlanIds.remove(id);
    });
  }

  Widget _selectedPlanBar() {
    if (selectedPlanIds.isEmpty) return const SizedBox.shrink();
    final selectedItems = items
        .where((item) => selectedPlanIds.contains(item['id']?.toString()))
        .toList();
    return Material(
      elevation: 5,
      color: Colors.white,
      borderRadius: const BorderRadius.vertical(top: Radius.circular(20)),
      child: SafeArea(
        top: false,
        child: Padding(
          padding: const EdgeInsets.fromLTRB(16, 10, 16, 10),
          child: Row(
            children: [
              CircleAvatar(
                radius: 18,
                backgroundColor: VivuColors.teal50,
                child: Text('${selectedItems.length}',
                    style: const TextStyle(
                        fontWeight: FontWeight.w800,
                        color: VivuColors.teal700)),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: Text(
                    '${selectedItems.length} địa điểm đã chọn\nThêm vào kế hoạch của bạn',
                    maxLines: 2,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(
                        fontWeight: FontWeight.w700, fontSize: 12)),
              ),
              TextButton(
                  onPressed: () => setState(() => selectedPlanIds.clear()),
                  child: const Text('Xóa')),
              FilledButton(
                  onPressed: _openSelectedPlanSheet, child: const Text('Xem')),
            ],
          ),
        ),
      ),
    );
  }

  void _openSelectedPlanSheet() {
    final selectedItems = items
        .where((item) => selectedPlanIds.contains(item['id']?.toString()))
        .toList();
    showModalBottomSheet<void>(
      context: context,
      showDragHandle: true,
      isScrollControlled: true,
      builder: (sheetContext) => SafeArea(
        child: Padding(
          padding: const EdgeInsets.fromLTRB(16, 0, 16, 20),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const Text('Địa điểm đã chọn',
                  style: TextStyle(fontSize: 20, fontWeight: FontWeight.w800)),
              const SizedBox(height: 8),
              ...selectedItems.map((item) => ListTile(
                    contentPadding: EdgeInsets.zero,
                    leading: _listImage(
                        item, item['bookability'] == 'VIVUGO_BOOKABLE'),
                    title: Text('${item['name']}',
                        maxLines: 1, overflow: TextOverflow.ellipsis),
                    subtitle: Text(item['bookability'] == 'VIVUGO_BOOKABLE'
                        ? 'Có thể đặt qua VivuGo'
                        : 'Chỉ khám phá'),
                    trailing: IconButton(
                        tooltip: 'Bỏ chọn',
                        onPressed: () {
                          setState(() =>
                              selectedPlanIds.remove(item['id']?.toString()));
                          Navigator.of(sheetContext).pop();
                        },
                        icon: const Icon(Icons.remove_circle_outline)),
                  )),
              const SizedBox(height: 8),
              FilledButton.icon(
                  onPressed: () {
                    Navigator.of(sheetContext).pop();
                    setState(() => showSelectedSheet = false);
                    widget.onNavigate(2);
                  },
                  icon: const Icon(Icons.auto_awesome),
                  label: const Text('Tiếp tục với AI Planner')),
            ],
          ),
        ),
      ),
    );
  }

  void _openItem(Map<String, dynamic> item) {
    final itemLocation = item['location'] as Map?;
    final bookable = item['bookability'] == 'VIVUGO_BOOKABLE';
    _openDetails(
      name: '${item['name']}',
      city: '${itemLocation?['city'] ?? ''}',
      type: '${item['type'] ?? ''}',
      bookable: bookable,
      lat: (itemLocation?['lat'] as num?)?.toDouble() ?? 16.0544,
      lng: (itemLocation?['lng'] as num?)?.toDouble() ?? 108.2022,
      accommodationId: bookable ? item['id']?.toString() : null,
      imageUrl: _imageUrl(item),
    );
  }

  String? _imageUrl(Map<String, dynamic>? item) {
    final media = item?['media'];
    if (media is List) {
      for (final entry in media) {
        if (entry is Map && '${entry['url'] ?? ''}'.startsWith('http')) {
          return '${entry['url']}';
        }
      }
    }
    return null;
  }

  Widget _detailImageFallback() => Container(
        height: 140,
        width: double.infinity,
        alignment: Alignment.center,
        decoration: BoxDecoration(
          borderRadius: BorderRadius.circular(20),
          gradient: const LinearGradient(
            colors: [Color(0xFF0B5C46), Color(0xFF7C5CB4)],
            begin: Alignment.topLeft,
            end: Alignment.bottomRight,
          ),
        ),
        child:
            const Icon(Icons.landscape_outlined, color: Colors.white, size: 42),
      );

  String _citySearchAlias(String value) {
    if (value == 'đà nẵng') return 'da nang';
    return value;
  }

  @override
  Widget build(BuildContext context) {
    final search = query.text.trim().toLowerCase();
    final effectiveSearch = _citySearchAlias(search);
    final visible = items.where((item) {
      final location = item['location'] as Map?;
      final text =
          '${item['name']} ${item['type']} ${location?['city']}'.toLowerCase();
      final matchesSearch =
          effectiveSearch.isEmpty || text.contains(effectiveSearch);
      final matchesBookability =
          !bookableOnly || item['bookability'] == 'VIVUGO_BOOKABLE';
      return matchesSearch && matchesBookability;
    }).toList();
    final visibleMarkers = _visibleMarkers;
    final markerView = MapMarkersResult(
      provider: markersResult?.provider ?? 'NONE',
      providerConfigured: markersResult?.providerConfigured ?? false,
      bounds: boundsOf(visibleMarkers),
      markers: visibleMarkers,
    );
    return Scaffold(
      appBar: AppBar(
        title: const Text(
          'Khám phá',
          style: TextStyle(fontWeight: FontWeight.w800),
        ),
        actions: [
          IconButton(
            tooltip: 'Tải lại',
            onPressed: load,
            icon: const Icon(Icons.refresh),
          ),
        ],
      ),
      body: Column(
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 2, 16, 10),
            child: TextField(
              controller: query,
              onChanged: (_) {
                setState(() {});
                _searchDebounce?.cancel();
                _searchDebounce =
                    Timer(const Duration(milliseconds: 450), load);
              },
              decoration: InputDecoration(
                prefixIcon: const Icon(Icons.search_rounded),
                hintText: 'Bạn muốn đi đâu?',
                suffixIcon: query.text.isEmpty
                    ? const Icon(Icons.tune_rounded)
                    : IconButton(
                        tooltip: 'Xóa tìm kiếm',
                        onPressed: () {
                          query.clear();
                          setState(() {});
                          _searchDebounce?.cancel();
                          load();
                        },
                        icon: const Icon(Icons.close_rounded),
                      ),
              ),
            ),
          ),
          SizedBox(
            height: 42,
            child: ListView(
              padding: const EdgeInsets.symmetric(horizontal: 16),
              scrollDirection: Axis.horizontal,
              children: [
                FilterChip(
                  label: const Text('Có thể đặt'),
                  selected: bookableOnly,
                  onSelected: (value) {
                    setState(() => bookableOnly = value);
                    load();
                  },
                  avatar: const Icon(Icons.hotel_outlined, size: 17),
                  showCheckmark: false,
                  visualDensity: VisualDensity.compact,
                ),
                const SizedBox(width: 8),
                _typeChip('Mọi nơi', null),
                _typeChip('Điểm đi chơi', 'PLACE'),
                _typeChip('Nhà hàng', 'RESTAURANT'),
                _typeChip('Lưu trú', 'ACCOMMODATION'),
                _accommodationChip('Hotel', 'HOTEL'),
                _accommodationChip('Homestay', 'HOMESTAY'),
                _accommodationChip('Villa', 'VILLA'),
              ],
            ),
          ),
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 2, 16, 0),
            child: Align(
              alignment: Alignment.centerRight,
              child: Text(
                '${showMap ? visibleMarkers.length : visible.length} điểm đến',
                style: const TextStyle(
                    fontSize: 12,
                    color: VivuColors.neutral500,
                    fontWeight: FontWeight.w600),
              ),
            ),
          ),
          const SizedBox(height: 6),
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 16),
            child: SegmentedButton<bool>(
              style: ButtonStyle(
                visualDensity: VisualDensity.compact,
                shape: WidgetStatePropertyAll(RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(12))),
              ),
              segments: const [
                ButtonSegment(
                    value: false,
                    label: Text('Danh sách'),
                    icon: Icon(Icons.view_list_rounded)),
                ButtonSegment(
                    value: true,
                    label: Text('Bản đồ'),
                    icon: Icon(Icons.map_outlined)),
              ],
              selected: {showMap},
              onSelectionChanged: (selection) =>
                  setState(() => showMap = selection.first),
            ),
          ),
          const SizedBox(height: 8),
          Expanded(child: showMap ? _mapView(markerView) : _listView(visible)),
          _selectedPlanBar(),
        ],
      ),
    );
  }

  Widget _typeChip(String label, String? type) => FilterChip(
        label: Text(label),
        selected: selectedType == type && selectedAccommodationType == null,
        onSelected: (_) => setState(() {
          selectedType = type;
          selectedAccommodationType = null;
          load();
        }),
        showCheckmark: false,
        visualDensity: VisualDensity.compact,
      );

  Widget _accommodationChip(String label, String type) => FilterChip(
        label: Text(label),
        selected: selectedAccommodationType == type,
        onSelected: (_) => setState(() {
          selectedType = 'ACCOMMODATION';
          selectedAccommodationType = type;
          load();
        }),
        showCheckmark: false,
        visualDensity: VisualDensity.compact,
      );

  Widget _listView(List<Map<String, dynamic>> visible) {
    if (loading) return const Center(child: CircularProgressIndicator());
    if (error != null) return _Retry(message: error!, onRetry: load);
    if (visible.isEmpty) {
      return Center(
        child: Padding(
          padding: const EdgeInsets.all(32),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Container(
                width: 64,
                height: 64,
                decoration: BoxDecoration(
                    color: VivuColors.teal50,
                    borderRadius: BorderRadius.circular(22)),
                child: const Icon(Icons.travel_explore_rounded,
                    color: VivuColors.teal700, size: 30),
              ),
              const SizedBox(height: 14),
              const Text('Chưa có kết quả phù hợp',
                  style: TextStyle(fontSize: 16, fontWeight: FontWeight.w800)),
              const SizedBox(height: 6),
              Text(
                query.text.trim().isEmpty
                    ? 'Khu vực này chưa có dữ liệu đã xác minh. Hãy thử thành phố khác hoặc tải lại.'
                    : 'Đã chuẩn hóa từ khóa nhưng chưa có dữ liệu phù hợp. Thử “hotel Hà Nội”, “homestay” hoặc bỏ bộ lọc.',
                textAlign: TextAlign.center,
                style: const TextStyle(color: VivuColors.neutral500),
              ),
            ],
          ),
        ),
      );
    }
    return ListView.builder(
      padding: const EdgeInsets.fromLTRB(16, 4, 16, 24),
      itemCount: visible.length,
      itemBuilder: (_, index) {
        final item = visible[index];
        final location = item['location'] as Map?;
        final bookable = item['bookability'] == 'VIVUGO_BOOKABLE';
        return Card(
          margin: const EdgeInsets.only(bottom: 12),
          clipBehavior: Clip.antiAlias,
          child: InkWell(
            onTap: () => _openItem(item),
            child: Padding(
              padding: const EdgeInsets.all(10),
              child: Row(
                children: [
                  _listImage(item, bookable),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Expanded(
                              child: Text('${item['name']}',
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                  style: const TextStyle(
                                      fontWeight: FontWeight.w800)),
                            ),
                            IconButton(
                              tooltip: selectedPlanIds
                                      .contains(item['id']?.toString())
                                  ? 'Bỏ khỏi kế hoạch'
                                  : 'Thêm vào kế hoạch',
                              visualDensity: VisualDensity.compact,
                              onPressed: () => _togglePlanItem(item),
                              icon: Icon(
                                  selectedPlanIds
                                          .contains(item['id']?.toString())
                                      ? Icons.check_circle
                                      : Icons.add_circle_outline,
                                  color: VivuColors.teal700),
                            ),
                          ],
                        ),
                        const SizedBox(height: 5),
                        Text(
                            '${location?['city'] ?? 'Việt Nam'} · ${item['type'] ?? 'Điểm đến'}',
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(
                                color: VivuColors.neutral500, fontSize: 12)),
                        const SizedBox(height: 8),
                        Container(
                          padding: const EdgeInsets.symmetric(
                              horizontal: 8, vertical: 4),
                          decoration: BoxDecoration(
                              color: bookable
                                  ? VivuColors.mint50
                                  : VivuColors.purple50,
                              borderRadius: BorderRadius.circular(8)),
                          child: Text(bookable ? 'Có thể đặt' : 'Khám phá',
                              style: TextStyle(
                                  fontSize: 11,
                                  fontWeight: FontWeight.w700,
                                  color: bookable
                                      ? VivuColors.mint700
                                      : VivuColors.purple500)),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(width: 6),
                  const Icon(Icons.chevron_right_rounded,
                      color: VivuColors.neutral500),
                ],
              ),
            ),
          ),
        );
      },
    );
  }

  Widget _listImage(Map<String, dynamic> item, bool bookable) {
    final url = _imageUrl(item);
    if (url != null) {
      return ClipRRect(
        borderRadius: BorderRadius.circular(16),
        child: Image.network(
          url,
          width: 92,
          height: 92,
          fit: BoxFit.cover,
          errorBuilder: (_, __, ___) => _listImageFallback(bookable),
        ),
      );
    }
    return _listImageFallback(bookable);
  }

  Widget _listImageFallback(bool bookable) => Container(
        width: 92,
        height: 92,
        decoration: BoxDecoration(
          color: bookable ? const Color(0xFFE4F5EC) : const Color(0xFFF0EDF8),
          borderRadius: BorderRadius.circular(16),
        ),
        child: Icon(
          bookable ? Icons.hotel_outlined : Icons.place_outlined,
          color: bookable ? const Color(0xFF0B5C46) : const Color(0xFF7C5CB4),
        ),
      );

  Widget _mapView(MapMarkersResult markerView) {
    if (markersLoading) return const Center(child: CircularProgressIndicator());
    if (markersError != null) {
      return _Retry(message: markersError!, onRetry: loadMarkers);
    }
    return Padding(
      padding: const EdgeInsets.all(16),
      child: ExploreMapPanel(result: markerView, onSelect: _openMarker),
    );
  }
}

class _Planner extends StatefulWidget {
  const _Planner({required this.apiClient, required this.session});
  final ApiClient apiClient;
  final SessionController session;

  @override
  State<_Planner> createState() => _PlannerState();
}

class _PlannerState extends State<_Planner> {
  final destination = TextEditingController(text: 'Đà Nẵng');
  static const _cityAliases = <String, String>{
    'đà nẵng': 'Đà Nẵng',
    'da nang': 'Da Nang',
  };
  DateTime startDate = DateTime.now().add(const Duration(days: 1));
  DateTime endDate = DateTime.now().add(const Duration(days: 3));
  int travelers = 2;
  int budgetMinor = 5000000;
  String transport = 'CAR';
  static const budgetOptions = <int>[2000000, 5000000, 10000000, 20000000];
  final preferences = <String>{'culture', 'food'};
  bool loading = false;
  Map<String, dynamic>? plan;
  List<Map<String, dynamic>> catalog = const [];
  String? error;
  bool saving = false;
  List<Map<String, dynamic>>? editedDays;

  Future<void> chooseDates() async {
    final picked = await showDateRangePicker(
      context: context,
      firstDate: DateTime.now(),
      lastDate: DateTime.now().add(const Duration(days: 730)),
      initialDateRange: DateTimeRange(start: startDate, end: endDate),
      helpText: 'Chọn thời gian chuyến đi',
    );
    if (picked != null) {
      setState(() {
        startDate = picked.start;
        endDate = picked.end;
      });
    }
  }

  Future<void> generate() async {
    final rawDestination = destination.text.trim();
    if (rawDestination.isEmpty) {
      setState(() => error = 'Nhập điểm đến để bắt đầu lập lịch trình.');
      return;
    }
    final normalizedDestination =
        _cityAliases[rawDestination.toLowerCase()] ?? rawDestination;
    if (!_cityAliases.containsKey(rawDestination.toLowerCase())) {
      setState(() => error =
          'VivuGo chưa có dữ liệu đã xác minh cho điểm đến này. Hãy thử Đà Nẵng.');
      return;
    }
    if (normalizedDestination.toLowerCase() != rawDestination.toLowerCase()) {
      setState(() => destination.text = normalizedDestination);
    }
    String date(DateTime value) => value.toIso8601String().substring(0, 10);
    setState(() {
      loading = true;
      error = null;
    });
    try {
      final response = await widget.apiClient.post('/ai/planner/generate', {
        'destination': normalizedDestination,
        'startDate': date(startDate),
        'endDate': date(endDate),
        'travelers': travelers,
        'budgetMinor': budgetMinor,
        'currency': 'VND',
        'preferences': preferences.toList(),
        'transport': transport,
      });
      if (mounted) {
        final generated = response['data'] as Map<String, dynamic>;
        List<Map<String, dynamic>>? loadedCatalog;
        try {
          final catalogResponse = await widget.apiClient.get(
            '/catalog/items',
            query: const {'limit': '100'},
          );
          loadedCatalog =
              (catalogResponse['data'] as List<dynamic>? ?? const [])
                  .whereType<Map<String, dynamic>>()
                  .toList();
        } catch (_) {
          loadedCatalog = const [];
        }
        setState(() {
          plan = generated;
          catalog = loadedCatalog!;
          editedDays = (generated['days'] as List<dynamic>? ?? const [])
              .whereType<Map<String, dynamic>>()
              .toList();
          loading = false;
        });
      }
    } catch (exception) {
      if (mounted) {
        setState(() {
          error = exception.toString();
          loading = false;
        });
      }
    }
  }

  String _formatBudget(int amount) {
    final millions = amount / 1000000;
    return '${millions.toStringAsFixed(millions == millions.roundToDouble() ? 0 : 1)} triệu VND';
  }

  Future<void> saveTrip() async {
    if (!widget.session.isAuthenticated || plan == null || saving) {
      setState(
          () => error = 'Đăng nhập và tạo lịch trình trước khi lưu chuyến đi.');
      return;
    }
    setState(() {
      saving = true;
      error = null;
    });
    try {
      final days = (editedDays ?? (plan!['days'] as List<dynamic>? ?? const []))
          .whereType<Map<String, dynamic>>();
      final items = <Map<String, dynamic>>[];
      for (final day in days) {
        for (final item in (day['items'] as List<dynamic>? ?? const [])
            .whereType<Map<String, dynamic>>()) {
          final type = '${item['type'] ?? 'PLACE'}';
          final entityId = item['entityId']?.toString();
          if (entityId == null || entityId.isEmpty) continue;
          items.add({
            'id': entityId,
            'entityId': item['entityId']?.toString(),
            'kind': type == 'RESTAURANT'
                ? 'RESTAURANT'
                : type == 'ACCOMMODATION'
                    ? 'ACCOMMODATION'
                    : 'PLACE',
            'title': '${item['title'] ?? 'Điểm đến'}',
            'date': '${item['date'] ?? day['date']}',
            'startTime': item['startTime'],
            'source': 'AI_GENERATED',
          });
        }
      }
      await widget.apiClient.post('/trips', {
        'title': 'Chuyến đi ${destination.text.trim()}',
        'destination': destination.text.trim(),
        'items': items,
      });
      if (mounted) {
        setState(() => saving = false);
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Đã lưu chuyến đi vào tài khoản.')),
        );
      }
    } catch (exception) {
      if (mounted) {
        setState(() {
          saving = false;
          error = exception.toString();
        });
      }
    }
  }

  @override
  void dispose() {
    destination.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final days = plan?['days'] as List<dynamic>? ?? const [];
    return Scaffold(
      appBar: AppBar(
        title: const Text(
          'AI Planner',
          style: TextStyle(fontWeight: FontWeight.w700),
        ),
      ),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(20, 8, 20, 32),
        children: [
          Container(
            padding: const EdgeInsets.all(20),
            decoration: BoxDecoration(
              color: const Color(0xFFF0EDF8),
              borderRadius: BorderRadius.circular(24),
            ),
            child: const Row(
              children: [
                Icon(Icons.auto_awesome, color: Color(0xFF7C5CB4), size: 30),
                SizedBox(width: 14),
                Expanded(
                  child: Text(
                    'Lịch trình được gợi ý từ dữ liệu thật. Hãy bắt đầu bằng một điểm đến.',
                    style: TextStyle(fontWeight: FontWeight.w700, height: 1.35),
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 20),
          TextField(
            controller: destination,
            textInputAction: TextInputAction.done,
            decoration: const InputDecoration(
              labelText: 'Điểm đến',
              hintText: 'Ví dụ: Hội An, Đà Nẵng…',
              prefixIcon: Icon(Icons.place_outlined),
            ),
          ),
          const SizedBox(height: 12),
          OutlinedButton.icon(
            onPressed: loading ? null : chooseDates,
            icon: const Icon(Icons.date_range_outlined),
            label: Text(
              '${startDate.day}/${startDate.month} → ${endDate.day}/${endDate.month}',
            ),
          ),
          const SizedBox(height: 12),
          DropdownButtonFormField<int>(
            initialValue: travelers,
            decoration: const InputDecoration(
                labelText: 'Số người', prefixIcon: Icon(Icons.people_outline)),
            items: [
              for (var value = 1; value <= 10; value++)
                DropdownMenuItem(value: value, child: Text('$value người'))
            ],
            onChanged: loading
                ? null
                : (value) => setState(() => travelers = value ?? travelers),
          ),
          const SizedBox(height: 12),
          DropdownButtonFormField<int>(
            initialValue: budgetMinor,
            decoration: const InputDecoration(
              labelText: 'Ngân sách dự kiến',
              prefixIcon: Icon(Icons.account_balance_wallet_outlined),
            ),
            items: [
              for (final amount in budgetOptions)
                DropdownMenuItem(
                  value: amount,
                  child: Text(_formatBudget(amount)),
                ),
            ],
            onChanged: loading
                ? null
                : (value) => setState(() => budgetMinor = value ?? budgetMinor),
          ),
          const SizedBox(height: 12),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              for (final option in const {
                'culture': 'Văn hoá',
                'food': 'Ẩm thực',
                'nature': 'Thiên nhiên',
                'relax': 'Nghỉ dưỡng'
              }.entries)
                FilterChip(
                  label: Text(option.value),
                  selected: preferences.contains(option.key),
                  onSelected: loading
                      ? null
                      : (selected) => setState(() => selected
                          ? preferences.add(option.key)
                          : preferences.remove(option.key)),
                ),
            ],
          ),
          const SizedBox(height: 12),
          DropdownButtonFormField<String>(
            initialValue: transport,
            decoration: const InputDecoration(
                labelText: 'Di chuyển',
                prefixIcon: Icon(Icons.directions_car_outlined)),
            items: const [
              DropdownMenuItem(value: 'CAR', child: Text('Ô tô / taxi')),
              DropdownMenuItem(value: 'MOTORBIKE', child: Text('Xe máy')),
              DropdownMenuItem(value: 'WALK', child: Text('Đi bộ')),
            ],
            onChanged: loading
                ? null
                : (value) => setState(() => transport = value ?? transport),
          ),
          const SizedBox(height: 12),
          FilledButton.icon(
            onPressed: loading ? null : generate,
            icon: const Icon(Icons.auto_awesome),
            label: Text(
              loading ? 'Đang tạo lịch trình…' : 'Tạo lịch trình',
            ),
          ),
          if (plan != null)
            Padding(
              padding: const EdgeInsets.only(top: 10),
              child: OutlinedButton.icon(
                onPressed: saving ? null : saveTrip,
                icon: const Icon(Icons.bookmark_add_outlined),
                label: Text(saving ? 'Đang lưu chuyến đi…' : 'Lưu chuyến đi'),
              ),
            ),
          if (error != null)
            Padding(
              padding: const EdgeInsets.only(top: 16),
              child: Text(
                error!,
                style: TextStyle(color: Theme.of(context).colorScheme.error),
              ),
            ),
          if (days.isNotEmpty)
            ItineraryEditor(
              days:
                  editedDays ?? days.whereType<Map<String, dynamic>>().toList(),
              catalog: catalog,
              onChanged: (next) {
                setState(() {
                  editedDays = next;
                  plan = {...?plan, 'days': next};
                });
              },
            ),
          for (final day in const <Map<String, dynamic>>[])
            Card(
              margin: const EdgeInsets.only(top: 16),
              child: Padding(
                padding: const EdgeInsets.all(16),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      '${day['date']}',
                      style: const TextStyle(fontWeight: FontWeight.w700),
                    ),
                    for (final item
                        in (day['items'] as List<dynamic>? ?? const [])
                            .whereType<Map<String, dynamic>>())
                      ListTile(
                        contentPadding: EdgeInsets.zero,
                        leading: const Icon(Icons.schedule),
                        title: Text('${item['title']}'),
                        subtitle: Text(
                          '${item['startTime']} – ${item['endTime']}',
                        ),
                      ),
                  ],
                ),
              ),
            ),
          for (final warning
              in (plan?['warnings'] as List<dynamic>? ?? const []))
            ListTile(
              leading: const Icon(Icons.warning_amber),
              title: Text('$warning'),
            ),
        ],
      ),
    );
  }
}

class _Trips extends StatefulWidget {
  const _Trips({required this.session, required this.apiClient});
  final SessionController session;
  final ApiClient apiClient;

  @override
  State<_Trips> createState() => _TripsState();
}

class _TripsState extends State<_Trips> {
  List<Map<String, dynamic>> trips = [];
  bool loaded = false;
  bool loading = false;
  String? error;

  Future<void> load() async {
    if (loading) return;
    setState(() {
      loading = true;
      error = null;
    });
    try {
      // The backend derives the owner from the bearer token (trip.controller.ts).
      final response = await widget.apiClient.get('/trips');
      if (!mounted) return;
      setState(() {
        trips = (response['data'] as List<dynamic>? ?? const [])
            .whereType<Map<String, dynamic>>()
            .toList();
        loaded = true;
        loading = false;
      });
    } catch (exception) {
      if (!mounted) return;
      setState(() {
        loaded = true;
        loading = false;
        error = exception.toString();
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final authenticated = widget.session.isAuthenticated;
    if (authenticated && !loaded && !loading) {
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted) load();
      });
    }
    return Scaffold(
      appBar: AppBar(
        title: const Text(
          'Chuyến đi',
          style: TextStyle(fontWeight: FontWeight.w800),
        ),
        actions: [
          if (authenticated)
            IconButton(onPressed: load, icon: const Icon(Icons.refresh)),
        ],
      ),
      body: !authenticated
          ? const Center(
              child: Text('Đăng nhập trong tab Hồ sơ để xem chuyến đi.'),
            )
          : !loaded
              ? const Center(child: CircularProgressIndicator())
              : error != null
                  ? _Retry(message: error!, onRetry: load)
                  : trips.isEmpty
                      ? const Center(
                          child: Padding(
                            padding: EdgeInsets.all(24),
                            child: Text(
                              'Bạn chưa có chuyến đi nào. Hãy tạo một lịch trình AI rồi lưu lại hành trình đầu tiên.',
                              textAlign: TextAlign.center,
                            ),
                          ),
                        )
                      : ListView.builder(
                          padding: const EdgeInsets.all(16),
                          itemCount: trips.length,
                          itemBuilder: (_, index) => Card(
                            child: ListTile(
                              leading: const Icon(Icons.route),
                              title: Text('${trips[index]['title']}'),
                              subtitle: Text(
                                '${trips[index]['destination']} · ${trips[index]['status']}',
                              ),
                              trailing: const Icon(Icons.chevron_right),
                              onTap: () async {
                                final tripId = trips[index]['id']?.toString();
                                if (tripId == null || tripId.isEmpty) return;
                                await Navigator.of(context).push(
                                  MaterialPageRoute<void>(
                                    builder: (_) => _TripDetail(
                                      tripId: tripId,
                                      apiClient: widget.apiClient,
                                    ),
                                  ),
                                );
                                if (mounted) load();
                              },
                            ),
                          ),
                        ),
    );
  }
}

class _TripDetail extends StatefulWidget {
  const _TripDetail({required this.tripId, required this.apiClient});
  final String tripId;
  final ApiClient apiClient;
  @override
  State<_TripDetail> createState() => _TripDetailState();
}

class _TripDetailState extends State<_TripDetail> {
  Map<String, dynamic>? trip;
  List<Map<String, dynamic>> days = const [];
  List<Map<String, dynamic>> catalog = const [];
  bool loading = true;
  bool saving = false;
  String? error;
  late final titleController = TextEditingController();

  @override
  void initState() {
    super.initState();
    load();
  }

  Future<void> load() async {
    setState(() {
      loading = true;
      error = null;
    });
    try {
      final response = await widget.apiClient.get('/trips/${widget.tripId}');
      final loaded = Map<String, dynamic>.from(response['data'] as Map);
      final grouped = <String, List<Map<String, dynamic>>>{};
      for (final raw in (loaded['items'] as List<dynamic>? ?? const [])) {
        if (raw is! Map) continue;
        final item = Map<String, dynamic>.from(raw);
        grouped
            .putIfAbsent('${item['date'] ?? 'Chưa xác định'}', () => [])
            .add(item);
      }
      if (!mounted) return;
      setState(() {
        trip = loaded;
        titleController.text = '${loaded['title'] ?? 'Chuyến đi'}';
        days = [
          for (final entry in grouped.entries)
            {'date': entry.key, 'items': entry.value}
        ];
        loading = false;
      });
      try {
        final result = await widget.apiClient
            .get('/catalog/items', query: const {'limit': '100'});
        if (mounted) {
          setState(() => catalog =
              (result['data'] as List<dynamic>? ?? const [])
                  .whereType<Map<String, dynamic>>()
                  .toList());
        }
      } catch (_) {}
    } catch (exception) {
      if (mounted) {
        setState(() {
          loading = false;
          error = exception.toString();
        });
      }
    }
  }

  List<Map<String, dynamic>> items() {
    final result = <Map<String, dynamic>>[];
    for (final day in days) {
      for (final raw in (day['items'] as List<dynamic>? ?? const [])) {
        if (raw is! Map) continue;
        result.add({
          ...Map<String, dynamic>.from(raw),
          'date': raw['date'] ?? day['date'],
          'source': 'USER_EDITED',
        });
      }
    }
    return result;
  }

  Future<void> save() async {
    if (saving) return;
    setState(() {
      saving = true;
      error = null;
    });
    try {
      await widget.apiClient.patch('/trips/${widget.tripId}/customize', {
        'title': titleController.text.trim(),
        'items': items(),
        'mode': 'MANUAL'
      });
      if (mounted) {
        setState(() => saving = false);
        ScaffoldMessenger.of(context).showSnackBar(
            const SnackBar(content: Text('Đã lưu thay đổi lịch trình.')));
      }
    } catch (exception) {
      if (mounted) {
        setState(() {
          saving = false;
          error = exception.toString();
        });
      }
    }
  }

  @override
  void dispose() {
    titleController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Scaffold(
        appBar: AppBar(title: const Text('Chi tiết chuyến đi'), actions: [
          IconButton(
              onPressed: loading || saving ? null : save,
              icon: const Icon(Icons.save_outlined))
        ]),
        body: loading
            ? const Center(child: CircularProgressIndicator())
            : error != null && trip == null
                ? _Retry(message: error!, onRetry: load)
                : ListView(padding: const EdgeInsets.all(20), children: [
                    TextField(
                        controller: titleController,
                        decoration:
                            const InputDecoration(labelText: 'Tên chuyến đi')),
                    Text(
                        '${trip?['destination'] ?? ''} · ${trip?['status'] ?? ''}'),
                    if (error != null) Text(error!),
                    ItineraryEditor(
                        days: days,
                        catalog: catalog,
                        onChanged: (updated) => setState(() => days = updated)),
                    FilledButton.icon(
                        onPressed: saving ? null : save,
                        icon: const Icon(Icons.save),
                        label: Text(saving ? 'Đang lưu…' : 'Lưu lịch trình')),
                  ]),
      );
}

class _Bookings extends StatefulWidget {
  const _Bookings({required this.session, required this.apiClient});
  final SessionController session;
  final ApiClient apiClient;

  @override
  State<_Bookings> createState() => _BookingsState();
}

class _BookingsState extends State<_Bookings> {
  List<Map<String, dynamic>> bookings = <Map<String, dynamic>>[];
  Map<String, String> accommodationNames = <String, String>{};
  bool loading = true;
  String? error;
  String? busyId;

  @override
  void initState() {
    super.initState();
    load();
  }

  Future<void> load() async {
    setState(() {
      loading = true;
      error = null;
    });
    try {
      final response = await widget.apiClient.get('/bookings');
      final catalog = await widget.apiClient.get(
        '/catalog/items',
        query: const {'type': 'ACCOMMODATION', 'limit': '100'},
      );
      final rows = response['data'] as List<dynamic>? ?? const <dynamic>[];
      final catalogRows =
          catalog['data'] as List<dynamic>? ?? const <dynamic>[];
      if (!mounted) return;
      setState(() {
        bookings = rows.whereType<Map<String, dynamic>>().toList();
        accommodationNames = {
          for (final item in catalogRows.whereType<Map<String, dynamic>>())
            '${item['id']}': '${item['name'] ?? 'Nơi lưu trú'}',
        };
        loading = false;
      });
    } catch (exception) {
      if (!mounted) return;
      setState(() {
        loading = false;
        error = exception.toString();
      });
    }
  }

  Future<void> cancel(String id) async {
    setState(() => busyId = id);
    try {
      final response = await widget.apiClient.post('/bookings/$id/cancel', {
        'reason': 'Người dùng yêu cầu huỷ từ ứng dụng VivuGo.',
      });
      final updated = response['data'];
      if (!mounted) return;
      setState(() {
        bookings = bookings
            .map(
              (booking) =>
                  booking['id'] == id && updated is Map<String, dynamic>
                      ? updated
                      : booking,
            )
            .toList();
        busyId = null;
      });
    } catch (exception) {
      if (!mounted) return;
      setState(() {
        busyId = null;
        error = exception.toString();
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    if (!widget.session.isAuthenticated) {
      return Scaffold(
        appBar: AppBar(title: const Text('Booking của tôi')),
        body: const Center(child: Text('Đăng nhập để xem booking của bạn.')),
      );
    }
    return Scaffold(
      appBar: AppBar(
        title: const Text(
          'Booking của tôi',
          style: TextStyle(fontWeight: FontWeight.w700),
        ),
        actions: [
          IconButton(
            onPressed: loading ? null : load,
            icon: const Icon(Icons.refresh),
          ),
        ],
      ),
      body: loading
          ? const Center(child: CircularProgressIndicator())
          : error != null && bookings.isEmpty
              ? _Retry(message: error!, onRetry: load)
              : bookings.isEmpty
                  ? _BookingsEmpty(onExplore: () => Navigator.pop(context))
                  : RefreshIndicator(
                      onRefresh: load,
                      child: ListView.builder(
                        padding: const EdgeInsets.all(16),
                        itemCount: bookings.length,
                        itemBuilder: (context, index) {
                          final booking = bookings[index];
                          final id = '${booking['id']}';
                          final status = '${booking['status'] ?? 'UNKNOWN'}';
                          final canCancel = <String>{
                            'PENDING_PAYMENT',
                            'PAID',
                            'CONFIRMED',
                          }.contains(status);
                          return Card(
                            margin: const EdgeInsets.only(bottom: 12),
                            child: Padding(
                              padding: const EdgeInsets.all(16),
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Row(
                                    crossAxisAlignment:
                                        CrossAxisAlignment.start,
                                    children: [
                                      Expanded(
                                        child: Text(
                                          accommodationNames[
                                                  '${booking['accommodationId']}'] ??
                                              'Nơi lưu trú',
                                          style: const TextStyle(
                                            fontWeight: FontWeight.w700,
                                            fontSize: 17,
                                          ),
                                        ),
                                      ),
                                      Chip(label: Text(_bookingStatus(status))),
                                    ],
                                  ),
                                  const SizedBox(height: 8),
                                  Text(
                                    '${booking['checkInDate'] ?? ''} → ${booking['checkOutDate'] ?? ''}',
                                  ),
                                  const SizedBox(height: 4),
                                  Text(
                                    '${booking['nights'] ?? 0} đêm · ${booking['roomsCount'] ?? 0} phòng · Mã ${booking['bookingCode'] ?? id}',
                                  ),
                                  const SizedBox(height: 12),
                                  Row(
                                    mainAxisAlignment:
                                        MainAxisAlignment.spaceBetween,
                                    children: [
                                      Text(
                                        '${booking['totalMinor'] ?? 0} ₫',
                                        style: const TextStyle(
                                          fontWeight: FontWeight.w700,
                                          color: Color(0xFF0B5C46),
                                        ),
                                      ),
                                      if (canCancel)
                                        TextButton(
                                          onPressed: busyId == id
                                              ? null
                                              : () => cancel(id),
                                          child: Text(
                                            busyId == id
                                                ? 'Đang gửi…'
                                                : 'Yêu cầu huỷ',
                                          ),
                                        ),
                                    ],
                                  ),
                                  if (error != null && bookings.isNotEmpty)
                                    Text(
                                      error!,
                                      style: TextStyle(
                                        color:
                                            Theme.of(context).colorScheme.error,
                                      ),
                                    ),
                                ],
                              ),
                            ),
                          );
                        },
                      ),
                    ),
    );
  }

  String _bookingStatus(String status) =>
      const {
        'PENDING_PAYMENT': 'Chờ thanh toán',
        'PAID': 'Đã thanh toán',
        'CONFIRMED': 'Đã xác nhận',
        'COMPLETED': 'Hoàn thành',
        'CANCELLED': 'Đã huỷ',
        'EXPIRED': 'Hết hạn',
      }[status] ??
      status;
}

class _BookingsEmpty extends StatelessWidget {
  const _BookingsEmpty({required this.onExplore});
  final VoidCallback onExplore;

  @override
  Widget build(BuildContext context) => Center(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              const Icon(Icons.luggage_outlined, size: 48),
              const SizedBox(height: 12),
              const Text('Bạn chưa có booking nào.'),
              const SizedBox(height: 12),
              FilledButton(
                onPressed: onExplore,
                child: const Text('Quay lại khám phá'),
              ),
            ],
          ),
        ),
      );
}

class _Profile extends StatelessWidget {
  const _Profile({required this.session, required this.apiClient});
  final SessionController session;
  final ApiClient apiClient;

  @override
  Widget build(BuildContext context) => Scaffold(
        appBar: AppBar(
          title: const Text('Hồ sơ',
              style: TextStyle(fontWeight: FontWeight.w700)),
          actions: [
            if (session.isAuthenticated)
              IconButton(
                key: const Key('open-notifications'),
                tooltip: 'Thông báo',
                icon: const Icon(Icons.notifications_outlined),
                onPressed: () => Navigator.of(context).push(
                  MaterialPageRoute(
                    builder: (_) => NotificationsScreen(apiClient: apiClient),
                  ),
                ),
              ),
          ],
        ),
        body: Column(
          children: [
            Expanded(child: AuthView(session: session)),
            if (session.isAuthenticated)
              Padding(
                padding: const EdgeInsets.fromLTRB(20, 0, 20, 16),
                child: OutlinedButton.icon(
                  key: const Key('open-bookings'),
                  onPressed: () => Navigator.of(context).push(
                    MaterialPageRoute(
                      builder: (_) =>
                          _Bookings(session: session, apiClient: apiClient),
                    ),
                  ),
                  icon: const Icon(Icons.hotel_outlined),
                  label: const Text('Booking của tôi'),
                ),
              ),
          ],
        ),
      );
}

class _Retry extends StatelessWidget {
  const _Retry({required this.message, required this.onRetry});
  final String message;
  final VoidCallback onRetry;

  @override
  Widget build(BuildContext context) => Center(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              const Icon(Icons.cloud_off, size: 42),
              const SizedBox(height: 12),
              Text(message, textAlign: TextAlign.center),
              const SizedBox(height: 12),
              FilledButton(onPressed: onRetry, child: const Text('Thử lại')),
            ],
          ),
        ),
      );
}
