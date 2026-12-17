import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/api/api_client.dart';
import '../../core/providers.dart';
import '../../core/widgets/widgets.dart';
import '../../data/catalog.dart';
import '../trips/data/trips_repository.dart';
import 'generating_view.dart';
import 'planner_form.dart';

const _interestIcons = <String, IconData>{
  'history': Icons.account_balance_rounded,
  'food': Icons.ramen_dining_rounded,
  'culture': Icons.theater_comedy_rounded,
  'nature': Icons.park_rounded,
  'shopping': Icons.shopping_bag_rounded,
  'adventure': Icons.explore_rounded,
};

const _interestColors = <String, Color>{
  'history': Color(0xFF6366F1),
  'food': Color(0xFFF59E0B),
  'culture': Color(0xFFEC4899),
  'nature': Color(0xFF10B981),
  'shopping': Color(0xFF8B5CF6),
  'adventure': Color(0xFFEF4444),
};

const _transportIcons = <String, IconData>{
  'MOTORBIKE': Icons.two_wheeler_rounded,
  'CAR': Icons.directions_car_rounded,
  'WALK': Icons.directions_walk_rounded,
  'PUBLIC_TRANSIT': Icons.directions_bus_rounded,
};

const _steps = ['Điểm đến', 'Ngân sách', 'Phong cách'];

/// AI planner (web `pages/Planner`): 3 short steps then
/// `POST /ai/planner/generate`, and the plan opens as `/trips/preview`.
class PlannerScreen extends ConsumerStatefulWidget {
  const PlannerScreen({super.key, this.destination, this.budget, this.guests});
  final String? destination;
  final int? budget;
  final int? guests;

  @override
  ConsumerState<PlannerScreen> createState() => _PlannerScreenState();
}

class _PlannerScreenState extends ConsumerState<PlannerScreen> {
  late final PlannerForm _form = PlannerForm(
    city: matchCity(widget.destination),
    budget: widget.budget != null && widget.budget! > 0 ? widget.budget : null,
    travelers: (widget.guests ?? 2).clamp(1, 20),
  );
  late final _budgetCtrl = TextEditingController(
      text: _form.budget == null ? '' : _groupDigits('${_form.budget}'));
  int _step = 0;
  bool _showErrors = false;
  bool _generating = false;
  int _runId = 0;

  @override
  void dispose() {
    _budgetCtrl.dispose();
    super.dispose();
  }

  void _next() {
    final error = _form.errorFor(_step);
    if (error != null) {
      setState(() => _showErrors = true);
      HapticFeedback.mediumImpact();
      return;
    }
    if (_step < 2) {
      setState(() {
        _step++;
        _showErrors = false;
      });
    } else {
      _generate();
    }
  }

  void _back() {
    if (_step == 0) {
      context.pop();
    } else {
      setState(() {
        _step--;
        _showErrors = false;
      });
    }
  }

  Future<void> _generate() async {
    final invalid = _form.firstInvalidStep;
    if (invalid != null) {
      setState(() {
        _step = invalid;
        _showErrors = true;
      });
      return;
    }
    final run = ++_runId;
    setState(() => _generating = true);
    try {
      final plan =
          await ref.read(tripsRepositoryProvider).generate(_form.toRequest());
      if (!mounted || run != _runId) return;
      setState(() => _generating = false);
      HapticFeedback.lightImpact();
      context.push('/trips/preview', extra: plan);
    } catch (e) {
      if (!mounted || run != _runId) return;
      setState(() => _generating = false);
      showSnack(
        context,
        e is ApiException && e.statusCode == 0
            ? 'AI phản hồi quá lâu hoặc mất kết nối. Vui lòng thử lại.'
            : 'Không thể tạo lịch trình lúc này. Vui lòng kiểm tra điểm đến và thử lại.',
        error: true,
      );
    }
  }

  void _cancel() {
    _runId++;
    setState(() => _generating = false);
  }

  Future<void> _pickDates() async {
    final now = DateTime.now();
    final today = DateTime(now.year, now.month, now.day);
    final picked = await showDateRangePicker(
      context: context,
      firstDate: today,
      lastDate: today.add(const Duration(days: 365)),
      initialDateRange: _form.start == null
          ? null
          : DateTimeRange(start: _form.start!, end: _form.end ?? _form.start!),
      helpText: 'Chọn ngày đi – về',
      saveText: 'Xong',
    );
    if (picked != null && mounted) {
      setState(() {
        _form.start = picked.start;
        _form.end = picked.end;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final session = ref.watch(sessionProvider);
    if (!session.isAuthenticated) {
      // Keep ?destination=&budget=&guests= so the form is prefilled again after sign-in.
      return Scaffold(
        appBar: const VAppBar(title: 'Lập kế hoạch AI'),
        body: SignInRequired(
          from: GoRouterState.of(context).uri.toString(),
          message: 'Đăng nhập để AI lên lịch trình cho chuyến đi của bạn.',
        ),
      );
    }
    final c = context.vc;
    return PopScope(
      canPop: !_generating,
      onPopInvokedWithResult: (didPop, _) {
        if (!didPop && _generating) _cancel();
      },
      child: Stack(children: [
        Scaffold(
          backgroundColor: c.bg,
          appBar: AppBar(
            leading: IconButton(
              tooltip: _step == 0 ? 'Đóng' : 'Quay lại',
              icon: Icon(
                  _step == 0 ? Icons.close_rounded : Icons.arrow_back_rounded),
              onPressed: _back,
            ),
            title: const Text('Lập kế hoạch AI'),
          ),
          body: Column(children: [
            _StepHeader(step: _step),
            Expanded(
              child: AnimatedSwitcher(
                duration: const Duration(milliseconds: 260),
                switchInCurve: Curves.easeOutCubic,
                transitionBuilder: (child, anim) => FadeTransition(
                  opacity: anim,
                  child: SlideTransition(
                    position:
                        Tween(begin: const Offset(0.04, 0), end: Offset.zero)
                            .animate(anim),
                    child: child,
                  ),
                ),
                child: SingleChildScrollView(
                  key: ValueKey(_step),
                  padding: EdgeInsets.fromLTRB(
                      VSpace.gutter,
                      VSpace.xs,
                      VSpace.gutter,
                      VSpace.xl + MediaQuery.viewInsetsOf(context).bottom),
                  keyboardDismissBehavior:
                      ScrollViewKeyboardDismissBehavior.onDrag,
                  child: switch (_step) {
                    0 => _whereWhen(),
                    1 => _budgetPeople(),
                    _ => _style(),
                  },
                ),
              ),
            ),
          ]),
          bottomNavigationBar: BottomActionBar(
            child: Row(children: [
              if (_step > 0) ...[
                VButton(
                    label: 'Quay lại',
                    variant: VButtonVariant.outline,
                    onPressed: _back),
                const SizedBox(width: VSpace.sm),
              ],
              Expanded(
                child: VButton(
                  label: _step < 2 ? 'Tiếp tục' : 'Tạo lịch trình',
                  icon: _step < 2
                      ? Icons.arrow_forward_rounded
                      : Icons.auto_awesome_rounded,
                  expand: true,
                  onPressed: _next,
                ),
              ),
            ]),
          ),
        ),
        if (_generating)
          Positioned.fill(
            child: GeneratingView(
                city: _form.city ?? '', days: _form.days, onCancel: _cancel),
          ),
      ]),
    );
  }

  // ─── Step 1 ───

  Widget _whereWhen() {
    final c = context.vc;
    final dateLabel = _form.start == null
        ? 'Chọn ngày đi – về'
        : '${formatDate(_form.start)} – ${formatDate(_form.end ?? _form.start)}';
    return Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      const _StepTitle(
          title: 'Bạn muốn đi đâu?',
          subtitle: 'VivuGo lên lịch từ địa điểm, quán ăn và chỗ ở có thật.'),
      const _Label('ĐIỂM ĐẾN'),
      for (final city in supportedCities)
        Padding(
          padding: const EdgeInsets.only(bottom: VSpace.xs),
          child: _ChoiceTile(
            icon: Icons.location_city_rounded,
            title: city.label,
            subtitle: switch (city.label) {
              'Đà Nẵng' => 'Biển, cầu, bán đảo Sơn Trà',
              'Hội An' => 'Phố cổ, đèn lồng, làng nghề',
              _ => 'Cố đô, lăng tẩm, ẩm thực cung đình',
            },
            selected: _form.city == city.label,
            onTap: () => setState(() => _form.city = city.label),
          ),
        ),
      const SizedBox(height: VSpace.md),
      const _Label('THỜI GIAN'),
      VCard(
        onTap: _pickDates,
        padding: const EdgeInsets.all(VSpace.md),
        child: Row(children: [
          const _IconDisc(icon: Icons.calendar_month_rounded),
          const SizedBox(width: VSpace.sm),
          Expanded(
            child:
                Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(dateLabel, style: context.tt.titleSmall),
              if (_form.start != null)
                Text(
                  '${_form.days} ngày${_form.days > 1 ? ' · ${_form.days - 1} đêm' : ''}',
                  style: context.tt.bodySmall,
                ),
            ]),
          ),
          Icon(Icons.chevron_right_rounded, color: c.textMuted),
        ]),
      ),
      if (_form.days > maxPlanDays)
        const _Hint('AI chỉ lên lịch $maxPlanDays ngày đầu của chuyến đi.',
            icon: Icons.info_outline_rounded),
      if (_showErrors && _form.errorFor(0) != null)
        _ErrorText(_form.errorFor(0)!),
    ]);
  }

  // ─── Step 2 ───

  Widget _budgetPeople() {
    final c = context.vc;
    return Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      const _StepTitle(
          title: 'Ngân sách & đồng hành',
          subtitle: 'Tổng chi tiêu dự kiến cho cả nhóm, chưa gồm vé máy bay.'),
      const _Label('NGÂN SÁCH DỰ KIẾN'),
      TextField(
        controller: _budgetCtrl,
        keyboardType: TextInputType.number,
        inputFormatters: [
          FilteringTextInputFormatter.digitsOnly,
          _ThousandsFormatter()
        ],
        style: context.tt.titleMedium,
        decoration: InputDecoration(
          hintText: 'Ví dụ: 5.000.000',
          prefixIcon: const Icon(Icons.account_balance_wallet_rounded),
          suffixText: 'VNĐ',
          errorText: _showErrors && (_form.budget ?? 0) <= 0
              ? 'Hãy nhập ngân sách dự kiến.'
              : null,
        ),
        onChanged: (v) =>
            setState(() => _form.budget = int.tryParse(v.replaceAll('.', ''))),
      ),
      const SizedBox(height: VSpace.sm),
      Wrap(spacing: 8, runSpacing: 8, children: [
        for (final p in budgetPresets)
          VChip(
            label: p.label,
            selected: _form.budget == p.value,
            onTap: () => setState(() {
              _form.budget = p.value;
              _budgetCtrl.text = _groupDigits('${p.value}');
            }),
          ),
      ]),
      if ((_form.budget ?? 0) > 0 && _form.travelers > 0)
        _Hint('Khoảng ${formatVnd(_form.budget! / _form.travelers)} / người',
            icon: Icons.person_outline_rounded),
      const SizedBox(height: VSpace.lg),
      const _Label('SỐ NGƯỜI'),
      VCard(
        padding: const EdgeInsets.symmetric(
            horizontal: VSpace.md, vertical: VSpace.sm),
        child: Row(children: [
          const _IconDisc(icon: Icons.groups_rounded),
          const SizedBox(width: VSpace.sm),
          Expanded(
            child:
                Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text('${_form.travelers} người', style: context.tt.titleSmall),
              Text('${(_form.travelers / 2).ceil()} phòng nghỉ',
                  style: context.tt.bodySmall),
            ]),
          ),
          Stepper2(
              value: _form.travelers,
              onChanged: (v) => setState(() => _form.travelers = v)),
        ]),
      ),
      const SizedBox(height: VSpace.lg),
      const _Label('DI CHUYỂN BẰNG'),
      Wrap(spacing: 8, runSpacing: 8, children: [
        for (final t in transportOptions)
          VChip(
            label: t.label,
            icon: _transportIcons[t.id],
            selected: _form.transport == t.id,
            onTap: () => setState(() => _form.transport = t.id),
          ),
      ]),
      Padding(
        padding: const EdgeInsets.only(top: 6),
        child: Text('Dùng để ước tính thời gian di chuyển giữa các điểm.',
            style: context.tt.bodySmall?.copyWith(color: c.textMuted)),
      ),
    ]);
  }

  // ─── Step 3 ───

  Widget _style() {
    final c = context.vc;
    return Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      const _StepTitle(
          title: 'Phong cách du lịch',
          subtitle: 'Chọn những gì bạn muốn trải nghiệm (chọn nhiều).'),
      GridView.count(
        crossAxisCount: 3,
        shrinkWrap: true,
        physics: const NeverScrollableScrollPhysics(),
        mainAxisSpacing: VSpace.xs,
        crossAxisSpacing: VSpace.xs,
        childAspectRatio: 1,
        children: [
          for (final i in plannerInterests)
            _InterestTile(
              label: i.label,
              icon: _interestIcons[i.id]!,
              color: _interestColors[i.id]!,
              selected: _form.interests.contains(i.id),
              onTap: () => setState(() {
                if (!_form.interests.remove(i.id)) _form.interests.add(i.id);
              }),
            ),
        ],
      ),
      if (_showErrors && _form.errorFor(2) != null)
        _ErrorText(_form.errorFor(2)!),
      const SizedBox(height: VSpace.lg),
      VCard(
        color: c.primarySoft,
        border: false,
        shadow: false,
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Row(children: [
            Icon(Icons.checklist_rounded, size: 18, color: c.primaryText),
            const SizedBox(width: 6),
            Text('Tóm tắt chuyến đi',
                style: context.tt.titleSmall?.copyWith(color: c.primaryText)),
          ]),
          const SizedBox(height: VSpace.xs),
          _SummaryRow(
              icon: Icons.place_rounded,
              text: _form.city ?? 'Chưa chọn điểm đến'),
          _SummaryRow(
            icon: Icons.event_rounded,
            text: _form.start == null
                ? 'Chưa chọn ngày'
                : '${formatDate(_form.start)} – ${formatDate(_form.end ?? _form.start)} · ${_form.days} ngày',
          ),
          _SummaryRow(
              icon: Icons.groups_rounded, text: '${_form.travelers} người'),
          _SummaryRow(
            icon: Icons.account_balance_wallet_rounded,
            text: (_form.budget ?? 0) > 0
                ? formatVnd(_form.budget)
                : 'Chưa nhập ngân sách',
          ),
        ]),
      ),
      const SizedBox(height: VSpace.md),
      Row(children: [
        Icon(Icons.verified_user_outlined, size: 16, color: c.textMuted),
        const SizedBox(width: 6),
        Expanded(
          child: Text(
            'Giá chỉ lấy từ dữ liệu thật — mục nào chưa có giá sẽ ghi rõ "Chưa có giá".',
            style: context.tt.bodySmall,
          ),
        ),
      ]),
    ]);
  }
}

String _groupDigits(String digits) {
  final buf = StringBuffer();
  for (var i = 0; i < digits.length; i++) {
    if (i > 0 && (digits.length - i) % 3 == 0) buf.write('.');
    buf.write(digits[i]);
  }
  return buf.toString();
}

class _ThousandsFormatter extends TextInputFormatter {
  @override
  TextEditingValue formatEditUpdate(
      TextEditingValue oldValue, TextEditingValue newValue) {
    final digits = newValue.text.replaceAll(RegExp(r'\D'), '');
    final trimmed = digits.length > 12 ? digits.substring(0, 12) : digits;
    final text = trimmed.isEmpty
        ? ''
        : _groupDigits(trimmed.replaceFirst(RegExp(r'^0+(?=\d)'), ''));
    return TextEditingValue(
        text: text, selection: TextSelection.collapsed(offset: text.length));
  }
}

class _StepHeader extends StatelessWidget {
  const _StepHeader({required this.step});
  final int step;

  @override
  Widget build(BuildContext context) {
    final c = context.vc;
    return Padding(
      padding:
          const EdgeInsets.fromLTRB(VSpace.gutter, 0, VSpace.gutter, VSpace.sm),
      child: Row(children: [
        for (var i = 0; i < _steps.length; i++) ...[
          if (i > 0) const SizedBox(width: 6),
          Expanded(
            child:
                Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              AnimatedContainer(
                duration: const Duration(milliseconds: 300),
                height: 5,
                decoration: BoxDecoration(
                  gradient: i <= step ? VBrand.gradient : null,
                  color: i <= step ? null : c.border,
                  borderRadius: BorderRadius.circular(VRadius.pill),
                ),
              ),
              const SizedBox(height: 6),
              Text(
                '${i + 1}. ${_steps[i]}',
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: context.tt.labelSmall
                    ?.copyWith(color: i == step ? c.primaryText : c.textMuted),
              ),
            ]),
          ),
        ],
      ]),
    );
  }
}

class _StepTitle extends StatelessWidget {
  const _StepTitle({required this.title, required this.subtitle});
  final String title;
  final String subtitle;

  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.only(top: VSpace.sm, bottom: VSpace.lg),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text(title, style: context.tt.headlineSmall),
          const SizedBox(height: 4),
          Text(subtitle,
              style:
                  context.tt.bodyMedium?.copyWith(color: context.vc.textMuted)),
        ]),
      );
}

class _Label extends StatelessWidget {
  const _Label(this.text);
  final String text;

  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.only(bottom: VSpace.xs),
        child: Text(text,
            style: context.tt.labelSmall
                ?.copyWith(color: context.vc.textMuted, letterSpacing: 0.8)),
      );
}

class _Hint extends StatelessWidget {
  const _Hint(this.text, {required this.icon});
  final String text;
  final IconData icon;

  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.only(top: VSpace.xs),
        child: Row(children: [
          Icon(icon, size: 15, color: context.vc.textMuted),
          const SizedBox(width: 6),
          Expanded(child: Text(text, style: context.tt.bodySmall)),
        ]),
      );
}

class _ErrorText extends StatelessWidget {
  const _ErrorText(this.text);
  final String text;

  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.only(top: VSpace.sm),
        child: Row(children: [
          const Icon(Icons.error_outline_rounded,
              size: 16, color: VBrand.danger),
          const SizedBox(width: 6),
          Expanded(
              child: Text(text,
                  style: context.tt.bodySmall?.copyWith(color: VBrand.danger))),
        ]),
      );
}

class _IconDisc extends StatelessWidget {
  const _IconDisc({required this.icon});
  final IconData icon;

  @override
  Widget build(BuildContext context) => Container(
        width: 42,
        height: 42,
        decoration: BoxDecoration(
            color: context.vc.primarySoft,
            borderRadius: BorderRadius.circular(VRadius.md)),
        child: Icon(icon, color: context.vc.primaryText, size: 22),
      );
}

class _ChoiceTile extends StatelessWidget {
  const _ChoiceTile(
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
    return TapScale(
      onTap: onTap,
      haptic: true,
      child: AnimatedContainer(
        duration: const Duration(milliseconds: 200),
        padding: const EdgeInsets.all(VSpace.sm),
        decoration: BoxDecoration(
          color: selected ? c.primarySoft : c.surface,
          borderRadius: BorderRadius.circular(VRadius.lg),
          border: Border.all(
              color: selected ? VBrand.primary : c.border,
              width: selected ? 1.6 : 1),
        ),
        child: Row(children: [
          _IconDisc(icon: icon),
          const SizedBox(width: VSpace.sm),
          Expanded(
            child:
                Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(title, style: context.tt.titleSmall),
              Text(subtitle,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: context.tt.bodySmall),
            ]),
          ),
          AnimatedSwitcher(
            duration: const Duration(milliseconds: 180),
            child: Icon(
              selected
                  ? Icons.check_circle_rounded
                  : Icons.radio_button_unchecked_rounded,
              key: ValueKey(selected),
              color: selected ? c.primaryText : c.border,
            ),
          ),
        ]),
      ),
    );
  }
}

class _InterestTile extends StatelessWidget {
  const _InterestTile(
      {required this.label,
      required this.icon,
      required this.color,
      required this.selected,
      required this.onTap});
  final String label;
  final IconData icon;
  final Color color;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final c = context.vc;
    return Semantics(
      selected: selected,
      button: true,
      label: label,
      child: TapScale(
        onTap: onTap,
        haptic: true,
        child: AnimatedContainer(
          duration: const Duration(milliseconds: 200),
          decoration: BoxDecoration(
            color: selected
                ? color.withValues(alpha: context.isDark ? 0.22 : 0.12)
                : c.surface,
            borderRadius: BorderRadius.circular(VRadius.lg),
            border: Border.all(
                color: selected ? color : c.border, width: selected ? 1.6 : 1),
          ),
          child: Stack(children: [
            Center(
              child: Column(mainAxisSize: MainAxisSize.min, children: [
                Icon(icon, size: 30, color: selected ? color : c.textMuted),
                const SizedBox(height: 6),
                Text(label,
                    style: context.tt.labelMedium
                        ?.copyWith(color: selected ? c.text : c.textMuted)),
              ]),
            ),
            if (selected)
              Positioned(
                  top: 6,
                  right: 6,
                  child:
                      Icon(Icons.check_circle_rounded, size: 18, color: color)),
          ]),
        ),
      ),
    );
  }
}

class _SummaryRow extends StatelessWidget {
  const _SummaryRow({required this.icon, required this.text});
  final IconData icon;
  final String text;

  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.only(top: 4),
        child: Row(children: [
          Icon(icon, size: 16, color: context.vc.textMuted),
          const SizedBox(width: 8),
          Expanded(child: Text(text, style: context.tt.bodyMedium)),
        ]),
      );
}
