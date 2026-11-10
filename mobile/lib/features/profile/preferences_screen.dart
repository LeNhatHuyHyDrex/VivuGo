import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/providers.dart';
import '../../core/widgets/widgets.dart';
import 'profile_repository.dart';

typedef _Opt = ({String id, String label, IconData icon});

// Same API codes as web `PreferenceModal` / `usePreferenceModal`.
const List<_Opt> _styles = [
  (id: 'CHILL', label: 'Chill & nghỉ dưỡng', icon: Icons.spa_outlined),
  (id: 'ADVENTURE', label: 'Khám phá mạo hiểm', icon: Icons.terrain_rounded),
  (
    id: 'CULTURE',
    label: 'Văn hóa lịch sử',
    icon: Icons.account_balance_outlined
  ),
  (id: 'BEACH', label: 'Biển đảo & nắng', icon: Icons.beach_access_outlined),
  (id: 'MONUMENT', label: 'Di tích & kiến trúc', icon: Icons.castle_outlined),
  (id: 'FOOD', label: 'Thiên đường ẩm thực', icon: Icons.restaurant_rounded),
  (
    id: 'SHOPPING',
    label: 'Mua sắm & thành phố',
    icon: Icons.shopping_bag_outlined
  ),
  (
    id: 'FAMILY',
    label: 'Gia đình & trẻ em',
    icon: Icons.family_restroom_rounded
  ),
];

const List<_Opt> _dietary = [
  (
    id: 'TRADITIONAL',
    label: 'Ẩm thực truyền thống',
    icon: Icons.rice_bowl_outlined
  ),
  (
    id: 'STREET_FOOD',
    label: 'Đồ ăn đường phố',
    icon: Icons.ramen_dining_outlined
  ),
  (id: 'FINE_DINING', label: 'Nhà hàng cao cấp', icon: Icons.wine_bar_outlined),
  (id: 'VEGETARIAN', label: 'Ăn chay', icon: Icons.eco_outlined),
  (id: 'SEAFOOD', label: 'Hải sản', icon: Icons.set_meal_outlined),
  (id: 'SPICY', label: 'Cay nồng', icon: Icons.local_fire_department_outlined),
  (id: 'SWEET', label: 'Ẩm thực ngọt', icon: Icons.cake_outlined),
  (id: 'FUSION', label: 'Fusion & hiện đại', icon: Icons.blender_outlined),
];

const List<_Opt> _transport = [
  (id: 'DRIVING', label: 'Lái xe', icon: Icons.directions_car_outlined),
  (id: 'WALKING', label: 'Đi bộ', icon: Icons.directions_walk_rounded),
  (
    id: 'TRANSIT',
    label: 'Phương tiện công cộng',
    icon: Icons.directions_bus_outlined
  ),
  (id: 'BICYCLE', label: 'Đi xe đạp', icon: Icons.pedal_bike_rounded),
];

const List<_Opt> _budget = [
  (id: 'BUDGET', label: 'Tiết kiệm', icon: Icons.savings_outlined),
  (id: 'MID', label: 'Vừa phải', icon: Icons.account_balance_wallet_outlined),
  (id: 'LUXURY', label: 'Thoải mái', icon: Icons.diamond_outlined),
];

const _stepTitles = ['Phong cách', 'Khẩu vị', 'Di chuyển', 'Ngân sách'];

/// Multi-step chip picker for `PATCH /me/preferences`.
class PreferencesScreen extends ConsumerWidget {
  const PreferencesScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final signedIn =
        ref.watch(sessionProvider.select((s) => s.isAuthenticated));
    if (!signedIn) {
      return const Scaffold(
        appBar: VAppBar(title: 'Sở thích du lịch'),
        body: SignInRequired(from: '/preferences'),
      );
    }
    return Scaffold(
      appBar: const VAppBar(title: 'Sở thích du lịch'),
      body: AsyncView<TravelPreferences>(
        value: ref.watch(preferencesProvider),
        onRetry: () => ref.invalidate(preferencesProvider),
        data: (prefs) => _PreferencesForm(initial: prefs),
      ),
    );
  }
}

class _PreferencesForm extends ConsumerStatefulWidget {
  const _PreferencesForm({required this.initial});
  final TravelPreferences initial;

  @override
  ConsumerState<_PreferencesForm> createState() => _PreferencesFormState();
}

class _PreferencesFormState extends ConsumerState<_PreferencesForm> {
  late final Set<String> _style = {...widget.initial.travelStyles};
  late final Set<String> _diet = {...widget.initial.dietary};
  late final Set<String> _move = {...widget.initial.preferredTransport};
  late String? _budgetLevel = widget.initial.budgetLevel;
  int _step = 0;
  bool _saving = false;

  void _toggle(Set<String> set, String id) =>
      setState(() => set.contains(id) ? set.remove(id) : set.add(id));

  Future<void> _save() async {
    setState(() => _saving = true);
    try {
      await ref.read(profileRepositoryProvider).savePreferences(
            travelStyles: _style.toList(),
            budgetLevel: _budgetLevel,
            dietary: _diet.toList(),
            preferredTransport: _move.toList(),
          );
      ref.invalidate(preferencesProvider);
      if (!mounted) return;
      showSnack(context, 'Đã lưu sở thích');
      if (context.canPop()) context.pop();
    } catch (e) {
      if (mounted) showSnack(context, errorMessage(e), error: true);
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  Widget _chips(List<_Opt> options, bool Function(String) selected,
          void Function(String) onTap) =>
      Wrap(
        spacing: 8,
        runSpacing: 10,
        children: [
          for (final o in options)
            _OptionChip(
                option: o, selected: selected(o.id), onTap: () => onTap(o.id)),
        ],
      );

  Widget _stepBody() => switch (_step) {
        0 => _chips(_styles, _style.contains, (id) => _toggle(_style, id)),
        1 => _chips(_dietary, _diet.contains, (id) => _toggle(_diet, id)),
        2 => _chips(_transport, _move.contains, (id) => _toggle(_move, id)),
        _ => _chips(
            _budget,
            (id) => _budgetLevel == id,
            (id) =>
                setState(() => _budgetLevel = _budgetLevel == id ? null : id)),
      };

  String get _hint => switch (_step) {
        0 => 'Bạn thích kiểu chuyến đi nào? (chọn nhiều)',
        1 => 'Khẩu vị ăn uống của bạn?',
        2 => 'Bạn thường di chuyển bằng gì?',
        _ => 'Mức chi tiêu mong muốn cho mỗi chuyến đi?',
      };

  @override
  Widget build(BuildContext context) {
    final c = context.vc;
    final last = _step == _stepTitles.length - 1;
    return Column(children: [
      Padding(
        padding: const EdgeInsets.fromLTRB(
            VSpace.gutter + 4, VSpace.xs, VSpace.gutter + 4, 0),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Row(children: [
            for (var i = 0; i < _stepTitles.length; i++) ...[
              if (i > 0) const SizedBox(width: 6),
              Expanded(
                child: AnimatedContainer(
                  duration: const Duration(milliseconds: 220),
                  height: 5,
                  decoration: BoxDecoration(
                    color: i <= _step ? VBrand.primary : c.border,
                    borderRadius: BorderRadius.circular(3),
                  ),
                ),
              ),
            ],
          ]),
          const SizedBox(height: VSpace.md),
          Text(
              'Bước ${_step + 1}/${_stepTitles.length} · ${_stepTitles[_step]}',
              style: context.tt.labelMedium?.copyWith(color: c.primaryText)),
          const SizedBox(height: 4),
          Text(_hint, style: context.tt.titleMedium),
        ]),
      ),
      Expanded(
        child: SingleChildScrollView(
          padding: const EdgeInsets.all(VSpace.gutter + 4),
          child: AnimatedSwitcher(
            duration: const Duration(milliseconds: 220),
            child: KeyedSubtree(key: ValueKey(_step), child: _stepBody()),
          ),
        ),
      ),
      BottomActionBar(
        child: Row(children: [
          if (_step > 0) ...[
            Expanded(
              child: VButton(
                label: 'Quay lại',
                expand: true,
                variant: VButtonVariant.outline,
                onPressed: _saving ? null : () => setState(() => _step--),
              ),
            ),
            const SizedBox(width: VSpace.sm),
          ],
          Expanded(
            flex: 2,
            child: VButton(
              label: last ? 'Lưu sở thích' : 'Tiếp tục',
              expand: true,
              loading: _saving,
              onPressed: last ? _save : () => setState(() => _step++),
            ),
          ),
        ]),
      ),
    ]);
  }
}

/// Selectable pill that can never overflow its parent (labels ellipsize).
class _OptionChip extends StatelessWidget {
  const _OptionChip(
      {required this.option, required this.selected, required this.onTap});
  final _Opt option;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final c = context.vc;
    final fg = selected ? VBrand.onPrimary : c.text;
    return ConstrainedBox(
      constraints: BoxConstraints(
          maxWidth: MediaQuery.sizeOf(context).width - 2 * (VSpace.gutter + 4)),
      child: TapScale(
        onTap: onTap,
        haptic: true,
        child: AnimatedContainer(
          duration: const Duration(milliseconds: 180),
          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
          decoration: BoxDecoration(
            gradient: selected ? VBrand.gradient : null,
            color: selected ? null : c.surface,
            borderRadius: BorderRadius.circular(VRadius.pill),
            border: Border.all(color: selected ? Colors.transparent : c.border),
          ),
          child: Row(mainAxisSize: MainAxisSize.min, children: [
            Icon(option.icon, size: 16, color: fg),
            const SizedBox(width: 6),
            Flexible(
              child: Text(option.label,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: context.tt.labelMedium?.copyWith(color: fg)),
            ),
          ]),
        ),
      ),
    );
  }
}
