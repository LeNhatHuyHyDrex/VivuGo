import 'package:flutter/material.dart';

import '../../core/widgets/widgets.dart';
import 'community_reviews_tabs.dart';
import 'community_trips_tab.dart';

/// "Cộng đồng": shared trips, verified stay reviews and site feedback.
class CommunityScreen extends StatefulWidget {
  const CommunityScreen({super.key, this.initialTab = 0});
  final int initialTab;

  @override
  State<CommunityScreen> createState() => _CommunityScreenState();
}

class _CommunityScreenState extends State<CommunityScreen>
    with SingleTickerProviderStateMixin {
  static const _labels = [
    'Chuyến đi cộng đồng',
    'Đánh giá chỗ ở',
    'Đánh giá VivuGo'
  ];
  late final TabController _tabs = TabController(
      length: 3, vsync: this, initialIndex: widget.initialTab.clamp(0, 2));

  @override
  void dispose() {
    _tabs.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: const VAppBar(title: 'Cộng đồng'),
      body: Column(children: [
        AnimatedBuilder(
          animation: _tabs.animation!,
          builder: (_, __) => ChipRow(children: [
            for (var i = 0; i < _labels.length; i++)
              VChip(
                  label: _labels[i],
                  selected: _tabs.animation!.value.round() == i,
                  onTap: () => _tabs.animateTo(i)),
          ]),
        ),
        const SizedBox(height: VSpace.xs),
        Expanded(
          child: TabBarView(controller: _tabs, children: const [
            CommunityTripsTab(),
            CommunityStaysTab(),
            CommunitySiteTab()
          ]),
        ),
      ]),
    );
  }
}
