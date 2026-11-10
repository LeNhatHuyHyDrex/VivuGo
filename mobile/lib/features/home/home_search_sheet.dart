import 'package:flutter/material.dart';

import '../../core/widgets/widgets.dart';

/// Result of the hero search sheet.
class TripSearch {
  const TripSearch(
      {this.destination = '', this.budgetLabel, this.budget, this.guests = 2});
  final String destination;
  final String? budgetLabel;

  /// Upper bound in VND passed to the planner.
  final int? budget;
  final int guests;

  /// `/planner?destination=..&budget=..&guests=..` (only filled fields).
  String get plannerLocation => Uri(path: '/planner', queryParameters: {
        if (destination.trim().isNotEmpty) 'destination': destination.trim(),
        if (budget != null) 'budget': '$budget',
        'guests': '$guests',
      }).toString();
}

const _destinations = <({String name, String desc, IconData icon})>[
  (
    name: 'Đà Nẵng',
    desc: 'Thành phố của những cây cầu',
    icon: Icons.waves_rounded
  ),
  (
    name: 'Thừa Thiên Huế',
    desc: 'Cố đô cổ kính, trầm mặc',
    icon: Icons.account_balance_rounded
  ),
  (
    name: 'Quảng Nam',
    desc: 'Phố cổ Hội An & Mỹ Sơn',
    icon: Icons.holiday_village_rounded
  ),
];

const _budgets = <({String label, String desc, int value})>[
  (label: 'Tiết kiệm', desc: 'Dưới 5 triệu', value: 5000000),
  (label: 'Tiêu chuẩn', desc: '5 - 10 triệu', value: 10000000),
  (label: 'Thoải mái', desc: '10 - 20 triệu', value: 20000000),
  (label: 'Cao cấp', desc: 'Trên 20 triệu', value: 30000000),
];

Future<TripSearch?> showTripSearchSheet(
        BuildContext context, TripSearch initial) =>
    showModalBottomSheet<TripSearch>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      showDragHandle: true,
      builder: (_) => _SearchSheet(initial: initial),
    );

class _SearchSheet extends StatefulWidget {
  const _SearchSheet({required this.initial});
  final TripSearch initial;

  @override
  State<_SearchSheet> createState() => _SearchSheetState();
}

class _SearchSheetState extends State<_SearchSheet> {
  late final TextEditingController _destination =
      TextEditingController(text: widget.initial.destination);
  late int? _budget = widget.initial.budget;
  late int _guests = widget.initial.guests;

  @override
  void dispose() {
    _destination.dispose();
    super.dispose();
  }

  void _submit() {
    final b = _budgets.where((e) => e.value == _budget).firstOrNull;
    Navigator.pop(
      context,
      TripSearch(
          destination: _destination.text.trim(),
          budget: _budget,
          budgetLabel: b?.label,
          guests: _guests),
    );
  }

  @override
  Widget build(BuildContext context) {
    final c = context.vc;
    return Padding(
      padding: EdgeInsets.only(bottom: MediaQuery.viewInsetsOf(context).bottom),
      child: SingleChildScrollView(
        padding: const EdgeInsets.fromLTRB(
            VSpace.gutter, 0, VSpace.gutter, VSpace.lg),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text('Bạn muốn đi đâu?', style: context.tt.titleLarge),
          const SizedBox(height: 4),
          Text('AI sẽ dựng lịch trình theo lựa chọn của bạn.',
              style: context.tt.bodySmall),
          const SizedBox(height: VSpace.md),
          TextField(
            controller: _destination,
            textInputAction: TextInputAction.done,
            onChanged: (_) => setState(() {}),
            decoration: const InputDecoration(
                hintText: 'Điểm đến (VD: Đà Nẵng)',
                prefixIcon: Icon(Icons.place_outlined)),
          ),
          const SizedBox(height: VSpace.sm),
          for (final d in _destinations)
            _OptionTile(
              icon: d.icon,
              title: d.name,
              subtitle: d.desc,
              selected: _destination.text.trim() == d.name,
              onTap: () => setState(() => _destination.text = d.name),
            ),
          const SizedBox(height: VSpace.md),
          Text('Ngân sách', style: context.tt.titleSmall),
          const SizedBox(height: VSpace.xs),
          Wrap(spacing: 8, runSpacing: 8, children: [
            for (final b in _budgets)
              VChip(
                label: '${b.label} · ${b.desc}',
                selected: _budget == b.value,
                onTap: () => setState(
                    () => _budget = _budget == b.value ? null : b.value),
              ),
          ]),
          const SizedBox(height: VSpace.md),
          Row(children: [
            Icon(Icons.group_outlined, color: c.textMuted),
            const SizedBox(width: 8),
            Expanded(child: Text('Số khách', style: context.tt.titleSmall)),
            Stepper2(
                value: _guests, onChanged: (v) => setState(() => _guests = v)),
          ]),
          const SizedBox(height: VSpace.lg),
          VButton(
              label: 'Lập kế hoạch AI',
              icon: Icons.auto_awesome_rounded,
              expand: true,
              onPressed: _submit),
        ]),
      ),
    );
  }
}

class _OptionTile extends StatelessWidget {
  const _OptionTile(
      {required this.icon,
      required this.title,
      required this.subtitle,
      required this.selected,
      required this.onTap});
  final IconData icon;
  final String title;
  final String subtitle;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final c = context.vc;
    return Padding(
      padding: const EdgeInsets.only(bottom: 8),
      child: TapScale(
        onTap: onTap,
        child: AnimatedContainer(
          duration: const Duration(milliseconds: 160),
          padding: const EdgeInsets.all(12),
          decoration: BoxDecoration(
            color: selected ? c.primarySoft : c.surface,
            borderRadius: BorderRadius.circular(VRadius.md),
            border: Border.all(color: selected ? VBrand.primary : c.border),
          ),
          child: Row(children: [
            Icon(icon, color: c.primaryText),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(title, style: context.tt.titleSmall),
                    Text(subtitle, style: context.tt.bodySmall),
                  ]),
            ),
            if (selected)
              Icon(Icons.check_circle_rounded, color: c.primaryText),
          ]),
        ),
      ),
    );
  }
}
