import 'package:flutter/material.dart';

class ItineraryEditor extends StatefulWidget {
  const ItineraryEditor(
      {required this.days,
      required this.catalog,
      required this.onChanged,
      super.key});
  final List<Map<String, dynamic>> days;
  final List<Map<String, dynamic>> catalog;
  final ValueChanged<List<Map<String, dynamic>>> onChanged;
  @override
  State<ItineraryEditor> createState() => _ItineraryEditorState();
}

class _ItineraryEditorState extends State<ItineraryEditor> {
  late List<Map<String, dynamic>> days = _copyDays(widget.days);
  static List<Map<String, dynamic>> _copyDays(
      List<Map<String, dynamic>> value) {
    return [
      for (final day in value)
        {
          ...day,
          'items': [
            for (final item in (day['items'] as List<dynamic>? ?? const []))
              if (item is Map) Map<String, dynamic>.from(item)
          ]
        },
    ];
  }

  void _commit() {
    final next = _copyDays(days);
    setState(() => days = next);
    widget.onChanged(next);
  }

  void _remove(int dayIndex, int itemIndex) {
    final items = List<Map<String, dynamic>>.from(
        (days[dayIndex]['items'] as List<dynamic>)
            .whereType<Map<String, dynamic>>())
      ..removeAt(itemIndex);
    days[dayIndex] = {...days[dayIndex], 'items': items};
    _commit();
  }

  void _reorder(int dayIndex, int oldIndex, int newIndex) {
    final items = List<Map<String, dynamic>>.from(
        (days[dayIndex]['items'] as List<dynamic>)
            .whereType<Map<String, dynamic>>());
    if (newIndex > oldIndex) newIndex -= 1;
    items.insert(newIndex, items.removeAt(oldIndex));
    days[dayIndex] = {...days[dayIndex], 'items': items};
    _commit();
  }

  Future<void> _replace(int dayIndex, int itemIndex) async {
    final current = (days[dayIndex]['items'] as List<dynamic>)
        .whereType<Map<String, dynamic>>()
        .elementAt(itemIndex);
    final type = '${current['type'] ?? current['kind'] ?? 'PLACE'}';
    final candidates = widget.catalog
        .where((candidate) =>
            '${candidate['type'] ?? 'PLACE'}' == type ||
            (type == 'ACTIVITY' && candidate['type'] == 'PLACE'))
        .toList();
    if (!mounted) return;
    final selected = await showModalBottomSheet<Map<String, dynamic>>(
        context: context,
        showDragHandle: true,
        builder: (context) => SafeArea(
            child: SizedBox(
                height: 420,
                child: candidates.isEmpty
                    ? const Center(
                        child: Text(
                            'No suitable replacement candidates available.'))
                    : ListView.builder(
                        itemCount: candidates.length,
                        itemBuilder: (context, index) {
                          final candidate = candidates[index];
                          return ListTile(
                              leading: const Icon(Icons.swap_horiz),
                              title: Text(
                                  '${candidate['name'] ?? candidate['title'] ?? 'Destination'}'),
                              subtitle: const Text('Catalog source'),
                              onTap: () => Navigator.pop(context, candidate));
                        }))));
    if (selected == null || !mounted) return;
    final items = List<Map<String, dynamic>>.from(
        (days[dayIndex]['items'] as List<dynamic>)
            .whereType<Map<String, dynamic>>());
    items[itemIndex] = {
      ...current,
      'entityId': selected['id'] ?? selected['entityId'],
      'title': selected['name'] ?? selected['title'] ?? current['title'],
      'type': selected['type'] ?? current['type'] ?? current['kind'],
      'source': 'USER_EDITED',
      'catalogSlug': selected['slug']
    };
    days[dayIndex] = {...days[dayIndex], 'items': items};
    _commit();
  }

  @override
  Widget build(BuildContext context) =>
      Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        const Padding(
            padding: EdgeInsets.only(top: 20, bottom: 4),
            child: Text('Edit itinerary',
                style: TextStyle(fontSize: 18, fontWeight: FontWeight.w700))),
        const Text(
            'Drag to reorder, remove an item, or replace it with a catalog candidate.'),
        for (var dayIndex = 0; dayIndex < days.length; dayIndex++)
          Card(
              margin: const EdgeInsets.only(top: 14),
              child: Padding(
                  padding: const EdgeInsets.all(12),
                  child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text('${days[dayIndex]['date']}',
                            style:
                                const TextStyle(fontWeight: FontWeight.w700)),
                        ReorderableListView.builder(
                            key: ValueKey(
                                'day-$dayIndex-${days[dayIndex]['date']}'),
                            shrinkWrap: true,
                            physics: const NeverScrollableScrollPhysics(),
                            itemCount:
                                (days[dayIndex]['items'] as List<dynamic>? ??
                                        const [])
                                    .length,
                            onReorderItem: (oldIndex, newIndex) =>
                                _reorder(dayIndex, oldIndex, newIndex),
                            itemBuilder: (context, itemIndex) {
                              final item = (days[dayIndex]['items']
                                      as List<dynamic>)[itemIndex]
                                  as Map<String, dynamic>;
                              final grounded =
                                  '${item['entityId'] ?? ''}'.isNotEmpty;
                              return ListTile(
                                  key: ValueKey(
                                      '${item['entityId'] ?? item['title']}-$itemIndex'),
                                  contentPadding: EdgeInsets.zero,
                                  leading: const Icon(Icons.schedule),
                                  title:
                                      Text('${item['title'] ?? 'Destination'}'),
                                  subtitle: Text(
                                      '${item['startTime'] ?? ''} – ${item['endTime'] ?? ''} · ${grounded ? 'Grounded in catalog' : 'No source'}'),
                                  trailing: Wrap(spacing: 0, children: [
                                    IconButton(
                                        tooltip: 'Replace',
                                        icon: const Icon(Icons.swap_horiz),
                                        onPressed: () =>
                                            _replace(dayIndex, itemIndex)),
                                    IconButton(
                                        tooltip: 'Remove',
                                        icon: const Icon(Icons.delete_outline),
                                        onPressed: () =>
                                            _remove(dayIndex, itemIndex)),
                                    const Icon(Icons.drag_handle)
                                  ]));
                            }),
                      ]))),
      ]);
}
