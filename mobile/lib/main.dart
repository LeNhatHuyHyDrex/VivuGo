/// VivuGo Mobile — Explore list/map switch vertical slice.
library;

import 'package:flutter/material.dart';

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  runApp(const VivuGoApp());
}

class VivuGoApp extends StatelessWidget {
  const VivuGoApp({super.key});
  @override
  Widget build(BuildContext context) => MaterialApp(
        title: 'VivuGo',
        debugShowCheckedModeBanner: false,
        theme: ThemeData(
          useMaterial3: true,
          fontFamily: 'Inter',
          colorScheme: ColorScheme.fromSeed(seedColor: const Color(0xFF0B5C46)),
          scaffoldBackgroundColor: const Color(0xFFF7F7F5),
        ),
        home: const ExploreScreen(),
      );
}

class ExploreItem {
  const ExploreItem({required this.name, required this.type, required this.city, required this.score, required this.bookable, required this.fresh});
  final String name;
  final String type;
  final String city;
  final int score;
  final bool bookable;
  final String fresh;
}

const demoItems = <ExploreItem>[
  ExploreItem(name: 'Bán đảo Sơn Trà', type: 'Địa điểm', city: 'Đà Nẵng', score: 91, bookable: false, fresh: 'Mới cập nhật'),
  ExploreItem(name: 'Son Tra Retreat Eco-Lodge', type: 'Lưu trú', city: 'Đà Nẵng', score: 87, bookable: true, fresh: 'Mới cập nhật'),
  ExploreItem(name: 'Nhà hàng Biển Xanh', type: 'Nhà hàng', city: 'Đà Nẵng', score: 69, bookable: false, fresh: 'Cần làm mới'),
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
    return demoItems.where((item) {
      final matchesQuery = query.isEmpty || '${item.name} ${item.city} ${item.type}'.toLowerCase().contains(query);
      return matchesQuery && (!bookableOnly || item.bookable);
    }).toList();
  }

  @override
  void dispose() {
    queryController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final items = filtered;
    return Scaffold(
      appBar: AppBar(title: const Text('Khám phá', style: TextStyle(fontWeight: FontWeight.w700)), backgroundColor: const Color(0xFFF7F7F5), actions: [IconButton(onPressed: () => setState(() => mapMode = !mapMode), tooltip: mapMode ? 'Xem danh sách' : 'Xem bản đồ', icon: Icon(mapMode ? Icons.view_list_rounded : Icons.map_outlined))]),
      body: Column(children: [
        Padding(padding: const EdgeInsets.fromLTRB(16, 8, 16, 0), child: TextField(controller: queryController, onChanged: (_) => setState(() {}), decoration: InputDecoration(prefixIcon: const Icon(Icons.search_rounded), hintText: 'Tìm địa điểm, lưu trú...', filled: true, fillColor: Colors.white, border: OutlineInputBorder(borderRadius: BorderRadius.circular(16), borderSide: BorderSide.none)))),
        SingleChildScrollView(scrollDirection: Axis.horizontal, padding: const EdgeInsets.fromLTRB(16, 12, 16, 16), child: Row(children: [FilterChip(label: const Text('Có thể đặt'), selected: bookableOnly, onSelected: (value) => setState(() => bookableOnly = value)), const SizedBox(width: 8), ActionChip(label: const Text('Đà Nẵng'), onPressed: () {}), const SizedBox(width: 8), ActionChip(label: const Text('Tất cả loại'), onPressed: () {})])),
        Expanded(child: mapMode ? _MapPlaceholder(items: items, selected: selected, onSelect: (index) => setState(() => selected = index)) : items.isEmpty ? const _EmptyExplore() : ListView.separated(padding: const EdgeInsets.symmetric(horizontal: 16), itemCount: items.length, separatorBuilder: (_, __) => const SizedBox(height: 12), itemBuilder: (_, index) => _ExploreCard(item: items[index], selected: selected == index, onTap: () => setState(() => selected = index)))),
      ]),
    );
  }
}

class _ExploreCard extends StatelessWidget {
  const _ExploreCard({required this.item, required this.selected, required this.onTap});
  final ExploreItem item;
  final bool selected;
  final VoidCallback onTap;
  @override
  Widget build(BuildContext context) => InkWell(onTap: onTap, borderRadius: BorderRadius.circular(20), child: AnimatedContainer(duration: const Duration(milliseconds: 180), padding: const EdgeInsets.all(16), decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(20), border: Border.all(color: selected ? const Color(0xFF0B5C46) : const Color(0xFFE0E0DB), width: selected ? 2 : 1)), child: Row(children: [Container(width: 72, height: 72, decoration: BoxDecoration(color: item.bookable ? const Color(0xFF0B5C46) : const Color(0xFF64479B), borderRadius: BorderRadius.circular(16)), child: Icon(item.bookable ? Icons.hotel_outlined : Icons.place_outlined, color: Colors.white, size: 30)), const SizedBox(width: 14), Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Text(item.name, maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w700)), const SizedBox(height: 4), Text('${item.city} · ${item.score}/100', style: const TextStyle(color: Color(0xFF6E6E66), fontSize: 13)), const SizedBox(height: 8), Row(children: [Icon(item.fresh == 'Mới cập nhật' ? Icons.verified_outlined : Icons.schedule_outlined, size: 15, color: item.fresh == 'Mới cập nhật' ? const Color(0xFF126B45) : const Color(0xFF9C6B08)), const SizedBox(width: 4), Expanded(child: Text(item.bookable ? 'Có thể đặt phòng' : 'Chỉ khám phá', style: const TextStyle(fontSize: 12, color: Color(0xFF6E6E66))))])]))]));
}

class _MapPlaceholder extends StatelessWidget {
  const _MapPlaceholder({required this.items, required this.selected, required this.onSelect});
  final List<ExploreItem> items;
  final int selected;
  final ValueChanged<int> onSelect;
  @override
  Widget build(BuildContext context) => Container(margin: const EdgeInsets.all(16), decoration: BoxDecoration(color: const Color(0xFFEAF4F1), borderRadius: BorderRadius.circular(24), border: Border.all(color: const Color(0xFFA8D1C4))), child: Stack(children: [const Positioned(top: 18, left: 18, right: 18, child: Text('Bản đồ khu vực', style: TextStyle(fontWeight: FontWeight.w700, color: Color(0xFF084534)))), for (var index = 0; index < items.length; index++) Positioned(left: 45.0 + index * 72, top: 145.0 + (index.isOdd ? 70 : 0), child: GestureDetector(onTap: () => onSelect(index), child: Column(children: [AnimatedContainer(duration: const Duration(milliseconds: 180), width: selected == index ? 50 : 42, height: selected == index ? 50 : 42, decoration: BoxDecoration(color: items[index].bookable ? const Color(0xFF0B5C46) : const Color(0xFF64479B), shape: BoxShape.circle, border: Border.all(color: Colors.white, width: 4), boxShadow: const [BoxShadow(color: Color(0x33000000), blurRadius: 8)]), child: const Icon(Icons.location_on, color: Colors.white)), const SizedBox(height: 4), Container(width: 100, padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 4), decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(8)), child: Text(items[index].name, maxLines: 1, overflow: TextOverflow.ellipsis, textAlign: TextAlign.center, style: const TextStyle(fontSize: 10, fontWeight: FontWeight.w600)))]))), const Positioned(bottom: 18, left: 18, right: 18, child: Text('Provider bản đồ tuân thủ sẽ được nối ở Phiên 19.', style: TextStyle(fontSize: 12, color: Color(0xFF6E6E66))) ]));
}

class _EmptyExplore extends StatelessWidget { const _EmptyExplore(); @override Widget build(BuildContext context) => Center(child: Padding(padding: const EdgeInsets.all(32), child: Column(mainAxisSize: MainAxisSize.min, children: [Icon(Icons.search_off_rounded, size: 44, color: Colors.grey.shade500), const SizedBox(height: 12), const Text('Chưa có kết quả phù hợp', style: TextStyle(fontWeight: FontWeight.w700)), const SizedBox(height: 6), const Text('Thử từ khóa khác hoặc bỏ bớt bộ lọc.', textAlign: TextAlign.center, style: TextStyle(color: Color(0xFF6E6E66)))]))); }
