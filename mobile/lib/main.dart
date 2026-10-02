/// VivuGo Mobile — calm, trust-first travel discovery shell.
import 'package:flutter/material.dart';

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  runApp(const VivuGoApp());
}

const _jade = Color(0xFF08645E);
const _jadeLight = Color(0xFFE7F4F0);
const _ink = Color(0xFF102238);
const _muted = Color(0xFF5F6F78);
const _paper = Color(0xFFF6F8F7);
const _indigo = Color(0xFF4436A8);

class VivuGoApp extends StatelessWidget {
  const VivuGoApp({super.key});

  @override
  Widget build(BuildContext context) => MaterialApp(
    title: 'VivuGo',
    debugShowCheckedModeBanner: false,
    theme: ThemeData(
      useMaterial3: true,
      fontFamily: 'Inter',
      scaffoldBackgroundColor: _paper,
      colorScheme: ColorScheme.fromSeed(seedColor: _jade),
      appBarTheme: const AppBarTheme(
        backgroundColor: _paper,
        foregroundColor: _ink,
        elevation: 0,
        surfaceTintColor: Colors.transparent,
      ),
      inputDecorationTheme: InputDecorationTheme(
        filled: true,
        fillColor: Colors.white,
        contentPadding: const EdgeInsets.symmetric(
          horizontal: 16,
          vertical: 14,
        ),
        border: OutlineInputBorder(
          borderRadius: BorderRadius.circular(14),
          borderSide: BorderSide.none,
        ),
      ),
    ),
    home: const AppShell(),
  );
}

class AppShell extends StatefulWidget {
  const AppShell({super.key});
  @override
  State<AppShell> createState() => _AppShellState();
}

class _AppShellState extends State<AppShell> {
  int index = 0;
  static const pages = <Widget>[HomeScreen(), ExploreScreen(), PlannerScreen()];

  @override
  Widget build(BuildContext context) => Scaffold(
    body: SafeArea(
      child: IndexedStack(index: index, children: pages),
    ),
    bottomNavigationBar: NavigationBar(
      selectedIndex: index,
      onDestinationSelected: (value) => setState(() => index = value),
      backgroundColor: Colors.white,
      indicatorColor: _jadeLight,
      destinations: const [
        NavigationDestination(
          icon: Icon(Icons.home_outlined),
          selectedIcon: Icon(Icons.home_rounded),
          label: 'Trang chủ',
        ),
        NavigationDestination(
          icon: Icon(Icons.explore_outlined),
          selectedIcon: Icon(Icons.explore_rounded),
          label: 'Khám phá',
        ),
        NavigationDestination(
          icon: Icon(Icons.auto_awesome_outlined),
          selectedIcon: Icon(Icons.auto_awesome),
          label: 'Lập chuyến đi',
        ),
      ],
    ),
  );
}

class HomeScreen extends StatelessWidget {
  const HomeScreen({super.key});
  @override
  Widget build(BuildContext context) => CustomScrollView(
    slivers: [
      SliverPadding(
        padding: const EdgeInsets.fromLTRB(20, 18, 20, 0),
        sliver: SliverToBoxAdapter(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  const Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          'Chào bạn 👋',
                          style: TextStyle(color: _muted, fontSize: 14),
                        ),
                        SizedBox(height: 4),
                        Text(
                          'Đi đâu hôm nay?',
                          style: TextStyle(
                            color: _ink,
                            fontSize: 26,
                            fontWeight: FontWeight.w700,
                          ),
                        ),
                      ],
                    ),
                  ),
                  Semantics(
                    label: 'Thông báo',
                    button: true,
                    child: IconButton(
                      onPressed: () {},
                      icon: const Icon(Icons.notifications_none_rounded),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 20),
              TextField(
                readOnly: true,
                onTap: () {},
                decoration: const InputDecoration(
                  prefixIcon: Icon(Icons.search_rounded, color: _jade),
                  hintText: 'Tìm địa điểm, món ngon, nơi ở...',
                ),
              ),
              const SizedBox(height: 20),
              _PlannerHero(onPressed: () {}),
            ],
          ),
        ),
      ),
      const SliverPadding(
        padding: EdgeInsets.fromLTRB(20, 28, 20, 12),
        sliver: SliverToBoxAdapter(
          child: _SectionHeading(title: 'Gợi ý cho bạn', action: 'Xem tất cả'),
        ),
      ),
      SliverToBoxAdapter(
        child: SizedBox(
          height: 175,
          child: ListView.separated(
            padding: const EdgeInsets.symmetric(horizontal: 20),
            scrollDirection: Axis.horizontal,
            itemCount: demoItems.length,
            separatorBuilder: (_, __) => const SizedBox(width: 12),
            itemBuilder: (_, i) => _RecommendationCard(item: demoItems[i]),
          ),
        ),
      ),
      const SliverPadding(
        padding: EdgeInsets.fromLTRB(20, 28, 20, 12),
        sliver: SliverToBoxAdapter(
          child: _SectionHeading(title: 'Đi gần bạn', action: ''),
        ),
      ),
      SliverPadding(
        padding: const EdgeInsets.fromLTRB(20, 0, 20, 28),
        sliver: SliverToBoxAdapter(child: _NearbyCard(item: demoItems.first)),
      ),
    ],
  );
}

class _PlannerHero extends StatelessWidget {
  const _PlannerHero({required this.onPressed});
  final VoidCallback onPressed;
  @override
  Widget build(BuildContext context) => Container(
    padding: const EdgeInsets.all(20),
    decoration: BoxDecoration(
      gradient: const LinearGradient(colors: [_indigo, Color(0xFF4EA8DE)]),
      borderRadius: BorderRadius.circular(22),
    ),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        const Row(
          children: [
            Icon(Icons.auto_awesome, color: Colors.white, size: 18),
            SizedBox(width: 8),
            Text(
              'AI PLANNER',
              style: TextStyle(
                color: Colors.white70,
                fontSize: 12,
                fontWeight: FontWeight.w700,
                letterSpacing: 1.1,
              ),
            ),
          ],
        ),
        const SizedBox(height: 10),
        const Text(
          'Lên kế hoạch chuyến đi\nđúng gu của bạn.',
          style: TextStyle(
            color: Colors.white,
            fontSize: 21,
            height: 1.15,
            fontWeight: FontWeight.w700,
          ),
        ),
        const SizedBox(height: 16),
        FilledButton.tonalIcon(
          onPressed: onPressed,
          icon: const Icon(Icons.arrow_forward_rounded, size: 18),
          label: const Text('Bắt đầu ngay'),
          style: FilledButton.styleFrom(
            backgroundColor: Colors.white,
            foregroundColor: _indigo,
          ),
        ),
      ],
    ),
  );
}

class _SectionHeading extends StatelessWidget {
  const _SectionHeading({required this.title, required this.action});
  final String title;
  final String action;
  @override
  Widget build(BuildContext context) => Row(
    children: [
      Expanded(
        child: Text(
          title,
          style: const TextStyle(
            color: _ink,
            fontSize: 18,
            fontWeight: FontWeight.w700,
          ),
        ),
      ),
      if (action.isNotEmpty)
        Text(
          action,
          style: const TextStyle(
            color: _jade,
            fontWeight: FontWeight.w600,
            fontSize: 13,
          ),
        ),
    ],
  );
}

class ExploreItem {
  const ExploreItem({
    required this.name,
    required this.type,
    required this.city,
    required this.score,
    required this.bookable,
    required this.fresh,
  });
  final String name;
  final String type;
  final String city;
  final int score;
  final bool bookable;
  final String fresh;
}

const demoItems = <ExploreItem>[
  ExploreItem(
    name: 'Bán đảo Sơn Trà',
    type: 'Địa điểm',
    city: 'Đà Nẵng',
    score: 91,
    bookable: false,
    fresh: 'Mới cập nhật',
  ),
  ExploreItem(
    name: 'Son Tra Retreat Eco-Lodge',
    type: 'Lưu trú',
    city: 'Đà Nẵng',
    score: 87,
    bookable: true,
    fresh: 'Mới cập nhật',
  ),
  ExploreItem(
    name: 'Nhà hàng Biển Xanh',
    type: 'Nhà hàng',
    city: 'Đà Nẵng',
    score: 69,
    bookable: false,
    fresh: 'Cần làm mới',
  ),
];

class ExploreScreen extends StatefulWidget {
  const ExploreScreen({super.key});
  @override
  State<ExploreScreen> createState() => _ExploreScreenState();
}

class _ExploreScreenState extends State<ExploreScreen> {
  final queryController = TextEditingController();
  bool mapMode = false;
  bool bookableOnly = false;
  int selected = 0;
  List<ExploreItem> get filtered {
    final query = queryController.text.trim().toLowerCase();
    return demoItems
        .where(
          (item) =>
              (query.isEmpty ||
                  '${item.name} ${item.city} ${item.type}'
                      .toLowerCase()
                      .contains(query)) &&
              (!bookableOnly || item.bookable),
        )
        .toList();
  }

  @override
  void dispose() {
    queryController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final items = filtered;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(20, 18, 12, 0),
          child: Row(
            children: [
              const Expanded(
                child: Text(
                  'Khám phá',
                  style: TextStyle(
                    color: _ink,
                    fontSize: 26,
                    fontWeight: FontWeight.w700,
                  ),
                ),
              ),
              IconButton(
                onPressed: () => setState(() => mapMode = !mapMode),
                tooltip: mapMode ? 'Xem danh sách' : 'Xem bản đồ',
                icon: Icon(
                  mapMode ? Icons.view_list_rounded : Icons.map_outlined,
                ),
              ),
            ],
          ),
        ),
        Padding(
          padding: const EdgeInsets.fromLTRB(20, 16, 20, 0),
          child: TextField(
            controller: queryController,
            onChanged: (_) => setState(() {}),
            decoration: const InputDecoration(
              prefixIcon: Icon(Icons.search_rounded, color: _jade),
              hintText: 'Tìm địa điểm, lưu trú...',
            ),
          ),
        ),
        SingleChildScrollView(
          scrollDirection: Axis.horizontal,
          padding: const EdgeInsets.fromLTRB(20, 12, 20, 16),
          child: Row(
            children: [
              FilterChip(
                label: const Text('Có thể đặt'),
                selected: bookableOnly,
                onSelected: (value) => setState(() => bookableOnly = value),
              ),
              const SizedBox(width: 8),
              const _StaticChip(label: 'Đà Nẵng'),
              const SizedBox(width: 8),
              const _StaticChip(label: 'Tất cả loại'),
            ],
          ),
        ),
        Expanded(
          child: mapMode
              ? _MapPlaceholder(
                  items: items,
                  selected: selected,
                  onSelect: (value) => setState(() => selected = value),
                )
              : items.isEmpty
              ? const _EmptyExplore()
              : ListView.separated(
                  padding: const EdgeInsets.fromLTRB(20, 0, 20, 20),
                  itemCount: items.length,
                  separatorBuilder: (_, __) => const SizedBox(height: 12),
                  itemBuilder: (_, index) => _ExploreCard(
                    item: items[index],
                    selected: selected == index,
                    onTap: () => setState(() => selected = index),
                  ),
                ),
        ),
      ],
    );
  }
}

class _StaticChip extends StatelessWidget {
  const _StaticChip({required this.label});
  final String label;
  @override
  Widget build(BuildContext context) =>
      ActionChip(onPressed: () {}, label: Text(label));
}

class _ExploreCard extends StatelessWidget {
  const _ExploreCard({
    required this.item,
    required this.selected,
    required this.onTap,
  });
  final ExploreItem item;
  final bool selected;
  final VoidCallback onTap;
  @override
  Widget build(BuildContext context) => Semantics(
    button: true,
    label: item.name,
    child: InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(18),
      child: AnimatedContainer(
        duration: const Duration(milliseconds: 180),
        padding: const EdgeInsets.all(14),
        decoration: BoxDecoration(
          color: Colors.white,
          borderRadius: BorderRadius.circular(18),
          border: Border.all(
            color: selected ? _jade : const Color(0xFFDCE5E6),
            width: selected ? 2 : 1,
          ),
        ),
        child: Row(
          children: [
            Container(
              width: 68,
              height: 68,
              decoration: BoxDecoration(
                color: item.bookable ? _jade : _indigo,
                borderRadius: BorderRadius.circular(14),
              ),
              child: Icon(
                item.bookable ? Icons.hotel_outlined : Icons.place_outlined,
                color: Colors.white,
                size: 28,
              ),
            ),
            const SizedBox(width: 14),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    item.name,
                    maxLines: 2,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(
                      color: _ink,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                  const SizedBox(height: 5),
                  Text(
                    '${item.type} · ${item.city}',
                    style: const TextStyle(color: _muted, fontSize: 13),
                  ),
                  const SizedBox(height: 8),
                  Row(
                    children: [
                      Icon(
                        item.fresh == 'Mới cập nhật'
                            ? Icons.verified_outlined
                            : Icons.schedule_outlined,
                        size: 15,
                        color: item.fresh == 'Mới cập nhật'
                            ? _jade
                            : const Color(0xFF9C6B08),
                      ),
                      const SizedBox(width: 4),
                      Expanded(
                        child: Text(
                          item.bookable ? 'Có thể đặt phòng' : 'Chỉ khám phá',
                          style: const TextStyle(color: _muted, fontSize: 12),
                        ),
                      ),
                    ],
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    ),
  );
}

class _MapPlaceholder extends StatelessWidget {
  const _MapPlaceholder({
    required this.items,
    required this.selected,
    required this.onSelect,
  });
  final List<ExploreItem> items;
  final int selected;
  final ValueChanged<int> onSelect;
  @override
  Widget build(BuildContext context) {
    final markers = <Widget>[
      const Positioned(
        top: 18,
        left: 18,
        child: Text(
          'Bản đồ khu vực',
          style: TextStyle(color: _jade, fontWeight: FontWeight.w700),
        ),
      ),
      for (var i = 0; i < items.length; i++)
        Positioned(
          left: 30.0 + i * 74,
          top: 140.0 + (i.isOdd ? 60 : 0),
          child: GestureDetector(
            onTap: () => onSelect(i),
            child: Column(
              children: [
                AnimatedContainer(
                  duration: const Duration(milliseconds: 180),
                  width: selected == i ? 48 : 40,
                  height: selected == i ? 48 : 40,
                  decoration: BoxDecoration(
                    color: items[i].bookable ? _jade : _indigo,
                    shape: BoxShape.circle,
                    border: Border.all(color: Colors.white, width: 4),
                    boxShadow: const [
                      BoxShadow(color: Color(0x33000000), blurRadius: 8),
                    ],
                  ),
                  child: const Icon(Icons.location_on, color: Colors.white),
                ),
                const SizedBox(height: 4),
                Container(
                  width: 96,
                  padding: const EdgeInsets.symmetric(
                    horizontal: 5,
                    vertical: 4,
                  ),
                  color: Colors.white,
                  child: Text(
                    items[i].name,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    textAlign: TextAlign.center,
                    style: const TextStyle(
                      fontSize: 10,
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                ),
              ],
            ),
          ),
        ),
      const Positioned(
        bottom: 18,
        left: 18,
        right: 18,
        child: Text(
          'Bản đồ sẽ hiển thị khi có dữ liệu vị trí.',
          style: TextStyle(fontSize: 12, color: _muted),
        ),
      ),
    ];
    return Container(
      margin: const EdgeInsets.fromLTRB(20, 0, 20, 20),
      decoration: BoxDecoration(
        color: _jadeLight,
        borderRadius: BorderRadius.circular(22),
        border: Border.all(color: const Color(0xFFA8D1C4)),
      ),
      child: Stack(children: markers),
    );
  }
}

class _EmptyExplore extends StatelessWidget {
  const _EmptyExplore();
  @override
  Widget build(BuildContext context) => Center(
    child: Padding(
      padding: const EdgeInsets.all(32),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(Icons.search_off_rounded, size: 48, color: _muted),
          const SizedBox(height: 14),
          const Text(
            'Chưa có kết quả phù hợp',
            style: TextStyle(
              color: _ink,
              fontWeight: FontWeight.w700,
              fontSize: 16,
            ),
          ),
          const SizedBox(height: 7),
          const Text(
            'Thử từ khóa khác hoặc bỏ bớt bộ lọc.',
            textAlign: TextAlign.center,
            style: TextStyle(color: _muted),
          ),
        ],
      ),
    ),
  );
}

class PlannerScreen extends StatelessWidget {
  const PlannerScreen({super.key});
  @override
  Widget build(BuildContext context) => SingleChildScrollView(
    padding: const EdgeInsets.fromLTRB(20, 22, 20, 32),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        const Text(
          'Lập chuyến đi',
          style: TextStyle(
            color: _ink,
            fontSize: 26,
            fontWeight: FontWeight.w700,
          ),
        ),
        const SizedBox(height: 8),
        const Text(
          'Bạn muốn chuyến đi lần này có cảm giác thế nào?',
          style: TextStyle(color: _muted, fontSize: 15),
        ),
        const SizedBox(height: 24),
        Container(
          padding: const EdgeInsets.all(20),
          decoration: BoxDecoration(
            color: Colors.white,
            borderRadius: BorderRadius.circular(20),
            border: Border.all(color: const Color(0xFFDCE5E6)),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const Icon(Icons.auto_awesome, color: _indigo),
              const SizedBox(height: 14),
              const Text(
                'Trợ lý du lịch AI',
                style: TextStyle(
                  color: _ink,
                  fontWeight: FontWeight.w700,
                  fontSize: 18,
                ),
              ),
              const SizedBox(height: 6),
              const Text(
                'Chia sẻ điểm đến, thời gian và sở thích. VivuGo sẽ gợi ý một lịch trình thực tế, có nguồn dữ liệu rõ ràng.',
                style: TextStyle(color: _muted, height: 1.4),
              ),
              const SizedBox(height: 18),
              SizedBox(
                width: double.infinity,
                child: FilledButton.icon(
                  onPressed: () {},
                  icon: const Icon(Icons.arrow_forward_rounded),
                  label: const Text('Tạo kế hoạch mới'),
                ),
              ),
            ],
          ),
        ),
        const SizedBox(height: 28),
        const _SectionHeading(title: 'Kế hoạch gần đây', action: ''),
        const SizedBox(height: 12),
        Container(
          width: double.infinity,
          padding: const EdgeInsets.symmetric(vertical: 30, horizontal: 20),
          decoration: BoxDecoration(
            color: Colors.white,
            borderRadius: BorderRadius.circular(18),
          ),
          child: const Column(
            children: [
              Icon(Icons.route_rounded, color: _muted, size: 38),
              SizedBox(height: 10),
              Text(
                'Chưa có kế hoạch nào',
                style: TextStyle(color: _ink, fontWeight: FontWeight.w700),
              ),
              SizedBox(height: 5),
              Text(
                'Bắt đầu tạo hành trình đầu tiên của bạn.',
                textAlign: TextAlign.center,
                style: TextStyle(color: _muted),
              ),
            ],
          ),
        ),
      ],
    ),
  );
}

class _RecommendationCard extends StatelessWidget {
  const _RecommendationCard({required this.item});
  final ExploreItem item;
  @override
  Widget build(BuildContext context) => Container(
    width: 144,
    padding: const EdgeInsets.all(12),
    decoration: BoxDecoration(
      color: Colors.white,
      borderRadius: BorderRadius.circular(16),
      border: Border.all(color: const Color(0xFFDCE5E6)),
    ),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Container(
          height: 72,
          decoration: BoxDecoration(
            color: item.bookable ? _jadeLight : const Color(0xFFECE8F8),
            borderRadius: BorderRadius.circular(12),
          ),
          child: Center(
            child: Icon(
              item.bookable ? Icons.hotel_outlined : Icons.landscape_outlined,
              color: item.bookable ? _jade : _indigo,
              size: 30,
            ),
          ),
        ),
        const SizedBox(height: 9),
        Text(
          item.name,
          maxLines: 2,
          overflow: TextOverflow.ellipsis,
          style: const TextStyle(
            color: _ink,
            fontWeight: FontWeight.w700,
            fontSize: 13,
          ),
        ),
        const Spacer(),
        Text(
          '${item.city} · ${item.score}/100',
          style: const TextStyle(color: _muted, fontSize: 11),
        ),
      ],
    ),
  );
}

class _NearbyCard extends StatelessWidget {
  const _NearbyCard({required this.item});
  final ExploreItem item;
  @override
  Widget build(BuildContext context) => Container(
    padding: const EdgeInsets.all(16),
    decoration: BoxDecoration(
      color: Colors.white,
      borderRadius: BorderRadius.circular(18),
      border: Border.all(color: const Color(0xFFDCE5E6)),
    ),
    child: Row(
      children: [
        Container(
          width: 56,
          height: 56,
          decoration: BoxDecoration(
            color: _jadeLight,
            borderRadius: BorderRadius.circular(14),
          ),
          child: const Icon(Icons.location_on_outlined, color: _jade),
        ),
        const SizedBox(width: 14),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                item.name,
                style: const TextStyle(
                  color: _ink,
                  fontWeight: FontWeight.w700,
                ),
              ),
              const SizedBox(height: 4),
              const Text(
                'Đà Nẵng · 2,4 km · Cập nhật hôm nay',
                style: TextStyle(color: _muted, fontSize: 12),
              ),
            ],
          ),
        ),
        const Icon(Icons.chevron_right_rounded, color: _muted),
      ],
    ),
  );
}
