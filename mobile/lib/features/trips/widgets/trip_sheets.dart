import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/widgets/widgets.dart';
import '../../../data/catalog.dart';
import '../data/trip_models.dart';
import '../data/trips_repository.dart';
import 'stop_card.dart';

Future<T?> _sheet<T>(BuildContext context, Widget child) =>
    showModalBottomSheet<T>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      showDragHandle: true,
      backgroundColor: context.vc.surface,
      shape: const RoundedRectangleBorder(
          borderRadius:
              BorderRadius.vertical(top: Radius.circular(VRadius.xl))),
      builder: (_) => child,
    );

/// Sheet body: title row + scrollable content, keyboard safe.
class SheetFrame extends StatelessWidget {
  const SheetFrame(
      {super.key,
      required this.title,
      required this.child,
      this.subtitle,
      this.footer,
      this.scroll = true});
  final String title;
  final String? subtitle;
  final Widget child;
  final Widget? footer;
  final bool scroll;

  @override
  Widget build(BuildContext context) {
    final inset = MediaQuery.viewInsetsOf(context).bottom;
    return Padding(
      padding: EdgeInsets.only(bottom: inset),
      child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Padding(
              padding: const EdgeInsets.fromLTRB(
                  VSpace.gutter, 0, VSpace.gutter, VSpace.sm),
              child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(title, style: context.tt.titleLarge),
                    if (subtitle != null)
                      Text(subtitle!, style: context.tt.bodySmall),
                  ]),
            ),
            Flexible(
              child: scroll
                  ? SingleChildScrollView(
                      padding: const EdgeInsets.fromLTRB(
                          VSpace.gutter, 0, VSpace.gutter, VSpace.md),
                      child: child)
                  : child,
            ),
            if (footer != null)
              Padding(
                padding: EdgeInsets.fromLTRB(
                    VSpace.gutter,
                    VSpace.xs,
                    VSpace.gutter,
                    VSpace.md +
                        (inset > 0 ? 0 : MediaQuery.paddingOf(context).bottom)),
                child: footer,
              ),
          ]),
    );
  }
}

class _FieldLabel extends StatelessWidget {
  const _FieldLabel(this.text);
  final String text;
  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.only(top: VSpace.md, bottom: VSpace.xs),
        child: Text(text,
            style: context.tt.labelSmall
                ?.copyWith(color: context.vc.textMuted, letterSpacing: 0.6)),
      );
}

const _durations = [15, 30, 45, 60, 90, 120, 180, 240];

int? _parseMoney(String v) => int.tryParse(v.replaceAll(RegExp(r'\D'), ''));

// ─── Stop actions ───

enum StopAction { navigate, edit, replace, price, detail, favorite, delete }

Future<StopAction?> showStopActions(BuildContext context, RoutePoint p,
        {required bool isFavorite, required bool canFavorite}) =>
    _sheet(
      context,
      SheetFrame(
        title: p.name,
        subtitle: [
          '${p.time}${p.endTime != null ? ' – ${p.endTime}' : ''}',
          if (p.address.isNotEmpty) p.address,
        ].join(' · '),
        child: Column(children: [
          if (p.hasCoords)
            const _ActionTile(
                icon: Icons.near_me_rounded,
                label: 'Chỉ đường (Google Maps)',
                value: StopAction.navigate),
          const _ActionTile(
              icon: Icons.edit_rounded,
              label: 'Sửa giờ, ngày, ghi chú, giá',
              value: StopAction.edit),
          if (p.entityId != null && p.type != StopType.other) ...[
            const _ActionTile(
                icon: Icons.swap_horiz_rounded,
                label: 'Gợi ý thay thế cùng khung giờ',
                value: StopAction.replace),
            const _ActionTile(
                icon: Icons.auto_awesome_rounded,
                label: 'Nhờ AI tra giá catalog',
                value: StopAction.price),
          ],
          if (p.slug != null)
            const _ActionTile(
                icon: Icons.info_outline_rounded,
                label: 'Xem chi tiết địa điểm',
                value: StopAction.detail),
          if (canFavorite)
            _ActionTile(
              icon: isFavorite
                  ? Icons.favorite_rounded
                  : Icons.favorite_border_rounded,
              label: isFavorite ? 'Bỏ khỏi yêu thích' : 'Lưu vào yêu thích',
              value: StopAction.favorite,
            ),
          const _ActionTile(
              icon: Icons.delete_outline_rounded,
              label: 'Xóa khỏi lịch trình',
              value: StopAction.delete,
              danger: true),
        ]),
      ),
    );

class _ActionTile extends StatelessWidget {
  const _ActionTile(
      {required this.icon,
      required this.label,
      required this.value,
      this.danger = false});
  final IconData icon;
  final String label;
  final StopAction value;
  final bool danger;

  @override
  Widget build(BuildContext context) {
    final color = danger ? VBrand.danger : context.vc.text;
    return ListTile(
      contentPadding: EdgeInsets.zero,
      minTileHeight: 52,
      leading:
          Icon(icon, color: danger ? VBrand.danger : context.vc.primaryText),
      title: Text(label,
          style: context.tt.bodyLarge
              ?.copyWith(color: color, fontWeight: FontWeight.w600)),
      onTap: () => Navigator.pop(context, value),
    );
  }
}

// ─── Edit stop ───

Future<RoutePoint?> showEditStopSheet(
        BuildContext context, RoutePoint point, int maxDays) =>
    _sheet(context, _EditStopSheet(point: point, maxDays: maxDays));

class _EditStopSheet extends StatefulWidget {
  const _EditStopSheet({required this.point, required this.maxDays});
  final RoutePoint point;
  final int maxDays;
  @override
  State<_EditStopSheet> createState() => _EditStopSheetState();
}

class _EditStopSheetState extends State<_EditStopSheet> {
  late final _name = TextEditingController(text: widget.point.name);
  late final _note = TextEditingController(text: widget.point.note ?? '');
  late final _price = TextEditingController(
      text: widget.point.priceKnown ? '${widget.point.estimatedCost}' : '');
  late int _day = widget.point.day;
  late String _time = widget.point.time;
  late int _duration = widget.point.durationMinutes ?? 60;

  @override
  void dispose() {
    _name.dispose();
    _note.dispose();
    _price.dispose();
    super.dispose();
  }

  Future<void> _pickTime() async {
    final t = await showTimePicker(
      context: context,
      initialTime: TimeOfDay(
          hour: toMinutes(_time) ~/ 60, minute: toMinutes(_time) % 60),
      helpText: 'Giờ bắt đầu',
    );
    if (t != null) setState(() => _time = toClock(t.hour * 60 + t.minute));
  }

  void _save() {
    final name = _name.text.trim();
    if (name.isEmpty) {
      showSnack(context, 'Tên địa điểm không được để trống.', error: true);
      return;
    }
    final p = widget.point;
    final cost = _parseMoney(_price.text) ?? 0;
    final priceTouched = cost != p.estimatedCost;
    final start = toMinutes(_time);
    var next = p.copyWith(
      name: name,
      day: _day,
      time: _time,
      durationMinutes: _duration,
      endTime: toClock(start + _duration),
      note: _note.text.trim().isEmpty ? null : _note.text.trim(),
    );
    if (priceTouched) {
      next = next.copyWith(
        estimatedCost: cost,
        costSource: cost > 0 ? CostSource.manual : CostSource.unknown,
        costNote: cost > 0 ? null : 'Chưa có giá',
        unitCost: null,
        quantity: null,
      );
    }
    Navigator.pop(context, next);
  }

  @override
  Widget build(BuildContext context) => SheetFrame(
        title: 'Sửa địa điểm',
        footer: VButton(
            label: 'Lưu thay đổi',
            icon: Icons.check_rounded,
            expand: true,
            onPressed: _save),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          const _FieldLabel('TÊN'),
          TextField(
              controller: _name,
              textCapitalization: TextCapitalization.sentences),
          if (widget.maxDays > 1) ...[
            const _FieldLabel('NGÀY'),
            Wrap(spacing: 8, runSpacing: 8, children: [
              for (var d = 1; d <= widget.maxDays; d++)
                VChip(
                    label: 'Ngày $d',
                    selected: _day == d,
                    onTap: () => setState(() => _day = d)),
            ]),
          ],
          const _FieldLabel('GIỜ BẮT ĐẦU · THỜI LƯỢNG'),
          _TimeTile(time: _time, duration: _duration, onTap: _pickTime),
          const SizedBox(height: VSpace.xs),
          Wrap(spacing: 8, runSpacing: 8, children: [
            for (final d in _durations)
              VChip(
                  label: formatDuration(d),
                  selected: _duration == d,
                  onTap: () => setState(() => _duration = d)),
          ]),
          const _FieldLabel('GIÁ DỰ KIẾN CHO CẢ NHÓM (VNĐ)'),
          TextField(
            controller: _price,
            keyboardType: TextInputType.number,
            inputFormatters: [FilteringTextInputFormatter.digitsOnly],
            decoration: const InputDecoration(
                hintText: 'Để trống nếu chưa biết giá',
                prefixIcon: Icon(Icons.payments_outlined)),
          ),
          const _FieldLabel('GHI CHÚ'),
          TextField(
              controller: _note,
              maxLines: 3,
              minLines: 2,
              decoration:
                  const InputDecoration(hintText: 'Ghi chú cho điểm này')),
        ]),
      );
}

class _TimeTile extends StatelessWidget {
  const _TimeTile(
      {required this.time, required this.duration, required this.onTap});
  final String time;
  final int duration;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final c = context.vc;
    return InkWell(
      borderRadius: BorderRadius.circular(VRadius.md),
      onTap: onTap,
      child: Container(
        padding: const EdgeInsets.symmetric(
            horizontal: VSpace.md, vertical: VSpace.sm),
        decoration: BoxDecoration(
            color: c.surface2, borderRadius: BorderRadius.circular(VRadius.md)),
        child: Row(children: [
          Icon(Icons.schedule_rounded, color: c.primaryText),
          const SizedBox(width: VSpace.sm),
          Text(time, style: context.tt.titleMedium),
          const SizedBox(width: 6),
          Expanded(
              child: Text('→ ${toClock(toMinutes(time) + duration)}',
                  style: context.tt.bodyMedium?.copyWith(color: c.textMuted))),
          Text('Đổi giờ',
              style: context.tt.labelMedium?.copyWith(color: c.primaryText)),
        ]),
      ),
    );
  }
}

// ─── Add stop (catalog search, web AddSpotModal) ───

Future<RoutePoint?> showAddStopSheet(BuildContext context,
        {required String city,
        required int day,
        required int maxDays,
        required int travelers}) =>
    _sheet(
        context,
        _AddStopSheet(
            city: city, day: day, maxDays: maxDays, travelers: travelers));

class _AddStopSheet extends ConsumerStatefulWidget {
  const _AddStopSheet(
      {required this.city,
      required this.day,
      required this.maxDays,
      required this.travelers});
  final String city;
  final int day;
  final int maxDays;
  final int travelers;
  @override
  ConsumerState<_AddStopSheet> createState() => _AddStopSheetState();
}

class _AddStopSheetState extends ConsumerState<_AddStopSheet> {
  final _search = TextEditingController();
  final _name = TextEditingController();
  final _price = TextEditingController();
  final _note = TextEditingController();
  Timer? _debounce;
  String _q = '';
  CatalogItem? _picked;
  bool _manual = false;
  late int _day = widget.day;
  String _time = '09:00';
  int _duration = 60;

  @override
  void dispose() {
    _debounce?.cancel();
    _search.dispose();
    _name.dispose();
    _price.dispose();
    _note.dispose();
    super.dispose();
  }

  void _onSearch(String v) {
    _debounce?.cancel();
    _debounce = Timer(const Duration(milliseconds: 400), () {
      if (mounted) setState(() => _q = v.trim());
    });
  }

  void _pick(CatalogItem item) {
    setState(() {
      _picked = item;
      _manual = false;
      _name.text = item.name;
      _price.text = '';
      _duration = item.type == CatalogType.restaurant ? 75 : 90;
    });
  }

  Future<void> _pickTime() async {
    final t = await showTimePicker(
      context: context,
      initialTime: TimeOfDay(
          hour: toMinutes(_time) ~/ 60, minute: toMinutes(_time) % 60),
    );
    if (t != null) setState(() => _time = toClock(t.hour * 60 + t.minute));
  }

  void _add() {
    final name = _name.text.trim();
    if (name.isEmpty) {
      showSnack(context, 'Hãy nhập tên địa điểm.', error: true);
      return;
    }
    final item = _picked;
    final cost = _parseMoney(_price.text) ?? 0;
    final type = switch (item?.type) {
      CatalogType.restaurant => StopType.restaurant,
      CatalogType.accommodation => StopType.hotel,
      CatalogType.place => StopType.attraction,
      null => StopType.other,
    };
    Navigator.pop(
      context,
      RoutePoint(
        id: '',
        entityId: item?.id,
        name: name,
        lat: item?.lat,
        lng: item?.lng,
        time: _time,
        endTime: toClock(toMinutes(_time) + _duration),
        durationMinutes: _duration,
        type: type,
        day: _day,
        address: item?.location ?? '',
        city: item?.city.isNotEmpty == true ? item!.city : widget.city,
        imageUrl: item?.coverUrl.isNotEmpty == true ? item!.coverUrl : null,
        rating: item?.rating,
        slug: item?.slug,
        estimatedCost: cost,
        costSource: cost > 0 ? CostSource.manual : CostSource.unknown,
        costNote: cost > 0 ? null : 'Chưa có giá',
        note: _note.text.trim().isEmpty ? null : _note.text.trim(),
        provider: item?.sourceKind == 'GOOGLE_PLACES'
            ? 'Google Maps'
            : (item != null ? 'VivuGo' : null),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final showForm = _picked != null || _manual;
    return SizedBox(
      height: MediaQuery.sizeOf(context).height * 0.86,
      child: SheetFrame(
        title: showForm ? 'Thêm vào lịch trình' : 'Thêm địa điểm',
        subtitle: showForm
            ? null
            : 'Tìm trong dữ liệu VivuGo${widget.city.isNotEmpty ? ' tại ${widget.city}' : ''}',
        scroll: showForm,
        footer: showForm
            ? Row(children: [
                VButton(
                  label: 'Quay lại',
                  variant: VButtonVariant.outline,
                  onPressed: () => setState(() {
                    _picked = null;
                    _manual = false;
                  }),
                ),
                const SizedBox(width: VSpace.sm),
                Expanded(
                  child: VButton(
                    label: _picked?.type == CatalogType.accommodation
                        ? 'Đặt làm chỗ ở'
                        : 'Thêm',
                    icon: Icons.add_rounded,
                    expand: true,
                    onPressed: _add,
                  ),
                ),
              ])
            : null,
        child: showForm ? _form() : _searchList(),
      ),
    );
  }

  Widget _searchList() {
    final query = CatalogQuery(
        q: _q.isEmpty ? null : _q,
        city: widget.city.isEmpty ? null : widget.city,
        limit: 20);
    final results = ref.watch(catalogListProvider(query));
    return Column(children: [
      Padding(
        padding: const EdgeInsets.symmetric(horizontal: VSpace.gutter),
        child: TextField(
          controller: _search,
          autofocus: false,
          textInputAction: TextInputAction.search,
          decoration: const InputDecoration(
              hintText: 'Tên địa điểm, quán ăn, chỗ ở…',
              prefixIcon: Icon(Icons.search_rounded)),
          onChanged: _onSearch,
        ),
      ),
      const SizedBox(height: VSpace.xs),
      Expanded(
        child: AsyncView<List<CatalogItem>>(
          value: results,
          compactError: true,
          onRetry: () => ref.invalidate(catalogListProvider(query)),
          loading: const SkeletonList(count: 4, itemHeight: 64),
          data: (items) => ListView(
            padding: const EdgeInsets.fromLTRB(
                VSpace.gutter, 0, VSpace.gutter, VSpace.md),
            children: [
              if (items.isEmpty)
                const EmptyView(
                    title: 'Không tìm thấy',
                    message: 'Thử từ khóa khác hoặc tự nhập địa điểm.',
                    compact: true,
                    icon: Icons.search_off_rounded),
              for (final item in items)
                ListTile(
                  contentPadding: EdgeInsets.zero,
                  leading: NetImage(item.coverUrl,
                      width: 48,
                      height: 48,
                      radius: VRadius.sm,
                      placeholderIcon: item.type.icon,
                      showPlaceholderLabel: false),
                  title: Text(item.name,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: context.tt.titleSmall),
                  subtitle: Text(
                    [
                      item.type.label,
                      if (item.location.isNotEmpty) item.location
                    ].join(' · '),
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: context.tt.bodySmall,
                  ),
                  trailing: Icon(Icons.add_circle_outline_rounded,
                      color: context.vc.primaryText),
                  onTap: () => _pick(item),
                ),
              const SizedBox(height: VSpace.xs),
              VButton(
                label: 'Tự nhập địa điểm',
                icon: Icons.edit_location_alt_rounded,
                variant: VButtonVariant.secondary,
                expand: true,
                onPressed: () => setState(() {
                  _manual = true;
                  _picked = null;
                  _name.text = _search.text.trim();
                }),
              ),
            ],
          ),
        ),
      ),
    ]);
  }

  Widget _form() {
    final item = _picked;
    return Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      if (item != null)
        VCard(
          padding: const EdgeInsets.all(VSpace.sm),
          shadow: false,
          child: Row(children: [
            NetImage(item.coverUrl,
                width: 56,
                height: 56,
                radius: VRadius.sm,
                placeholderIcon: item.type.icon,
                showPlaceholderLabel: false),
            const SizedBox(width: VSpace.sm),
            Expanded(
              child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(item.name, style: context.tt.titleSmall),
                    Text(
                        item.location.isEmpty ? item.type.label : item.location,
                        maxLines: 2,
                        overflow: TextOverflow.ellipsis,
                        style: context.tt.bodySmall),
                  ]),
            ),
          ]),
        )
      else ...[
        const _FieldLabel('TÊN ĐỊA ĐIỂM'),
        TextField(
            controller: _name,
            textCapitalization: TextCapitalization.sentences),
        Padding(
          padding: const EdgeInsets.only(top: 4),
          child: Text('Điểm tự nhập chưa có tọa độ nên không hiện trên bản đồ.',
              style: context.tt.bodySmall),
        ),
      ],
      if (item?.type == CatalogType.accommodation)
        Padding(
          padding: const EdgeInsets.only(top: VSpace.sm),
          child: Text(
              'Chỗ ở sẽ thay chỗ ở hiện tại cho cả chuyến (không lặp theo ngày).',
              style: context.tt.bodySmall),
        )
      else ...[
        if (widget.maxDays > 1) ...[
          const _FieldLabel('NGÀY'),
          Wrap(spacing: 8, runSpacing: 8, children: [
            for (var d = 1; d <= widget.maxDays; d++)
              VChip(
                  label: 'Ngày $d',
                  selected: _day == d,
                  onTap: () => setState(() => _day = d)),
          ]),
        ],
        const _FieldLabel('GIỜ BẮT ĐẦU · THỜI LƯỢNG'),
        _TimeTile(time: _time, duration: _duration, onTap: _pickTime),
        const SizedBox(height: VSpace.xs),
        Wrap(spacing: 8, runSpacing: 8, children: [
          for (final d in _durations)
            VChip(
                label: formatDuration(d),
                selected: _duration == d,
                onTap: () => setState(() => _duration = d)),
        ]),
        const _FieldLabel('GHI CHÚ'),
        TextField(controller: _note, minLines: 1, maxLines: 3),
      ],
      _FieldLabel(item?.type == CatalogType.accommodation
          ? 'GIÁ MỖI ĐÊM (VNĐ)'
          : 'GIÁ DỰ KIẾN CHO CẢ NHÓM (VNĐ)'),
      TextField(
        controller: _price,
        keyboardType: TextInputType.number,
        inputFormatters: [FilteringTextInputFormatter.digitsOnly],
        decoration: InputDecoration(
          hintText: 'Để trống nếu chưa biết giá',
          helperText: (item?.priceFrom ?? 0) > 0
              ? 'Giá tham khảo từ ${formatVnd(item!.priceFrom)}'
              : null,
          prefixIcon: const Icon(Icons.payments_outlined),
        ),
      ),
    ]);
  }
}

// ─── Replacements (plan.suggest_replacements) ───

Future<ReplacementCandidate?> showReplacementsSheet(
  BuildContext context, {
  required String title,
  required String subtitle,
  required Future<List<ReplacementCandidate>> Function() load,
  required String Function(ReplacementCandidate c) priceText,
  String? Function(ReplacementCandidate c)? warning,
  bool partnersFirst = false,
}) =>
    _sheet(
      context,
      _ReplacementsSheet(
          title: title,
          subtitle: subtitle,
          load: load,
          priceText: priceText,
          warning: warning,
          partnersFirst: partnersFirst),
    );

class _ReplacementsSheet extends StatefulWidget {
  const _ReplacementsSheet({
    required this.title,
    required this.subtitle,
    required this.load,
    required this.priceText,
    this.warning,
    this.partnersFirst = false,
  });
  final String title;
  final String subtitle;
  final Future<List<ReplacementCandidate>> Function() load;
  final String Function(ReplacementCandidate c) priceText;
  final String? Function(ReplacementCandidate c)? warning;
  final bool partnersFirst;

  @override
  State<_ReplacementsSheet> createState() => _ReplacementsSheetState();
}

class _ReplacementsSheetState extends State<_ReplacementsSheet> {
  late Future<List<ReplacementCandidate>> _future = widget.load();

  @override
  Widget build(BuildContext context) => SheetFrame(
        title: widget.title,
        subtitle: widget.subtitle,
        child: FutureBuilder<List<ReplacementCandidate>>(
          future: _future,
          builder: (context, snap) {
            if (snap.connectionState != ConnectionState.done) {
              return const SkeletonList(
                  count: 3, itemHeight: 72, padding: EdgeInsets.zero);
            }
            if (snap.hasError) {
              return ErrorView(
                  error: snap.error!,
                  compact: true,
                  onRetry: () => setState(() => _future = widget.load()));
            }
            var list = snap.data ?? const <ReplacementCandidate>[];
            if (widget.partnersFirst) {
              list = [...list]..sort((a, b) {
                  final p = (b.canBook ? 1 : 0) - (a.canBook ? 1 : 0);
                  if (p != 0) return p;
                  int price(ReplacementCandidate c) =>
                      c.estimatedCostMinor > 0 ? c.estimatedCostMinor : 1 << 40;
                  return price(a).compareTo(price(b));
                });
            }
            if (list.isEmpty) {
              return const EmptyView(
                  title: 'Chưa có gợi ý cùng loại',
                  message: 'Khu vực này chưa có lựa chọn thay thế.',
                  compact: true);
            }
            return Column(children: [
              for (final c in list)
                Padding(
                  padding: const EdgeInsets.only(bottom: VSpace.xs),
                  child: _CandidateTile(
                      c: c,
                      price: widget.priceText(c),
                      warning: widget.warning?.call(c)),
                ),
            ]);
          },
        ),
      );
}

class _CandidateTile extends StatelessWidget {
  const _CandidateTile({required this.c, required this.price, this.warning});
  final ReplacementCandidate c;
  final String price;
  final String? warning;

  @override
  Widget build(BuildContext context) {
    final vc = context.vc;
    return VCard(
      padding: const EdgeInsets.all(VSpace.sm),
      shadow: false,
      onTap: () => Navigator.pop(context, c),
      child: Row(children: [
        NetImage(c.imageUrl,
            width: 60,
            height: 60,
            radius: VRadius.sm,
            placeholderIcon: Icons.place_rounded,
            showPlaceholderLabel: false),
        const SizedBox(width: VSpace.sm),
        Expanded(
          child:
              Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text(c.title,
                maxLines: 2,
                overflow: TextOverflow.ellipsis,
                style: context.tt.titleSmall),
            if (c.address.isNotEmpty)
              Text(c.address,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: context.tt.bodySmall),
            const SizedBox(height: 4),
            Wrap(
                spacing: 8,
                runSpacing: 4,
                crossAxisAlignment: WrapCrossAlignment.center,
                children: [
                  if ((c.rating ?? 0) > 0) RatingPill(rating: c.rating),
                  if (c.type == 'ACCOMMODATION')
                    c.canBook
                        ? const VBadge('Đặt được trên VivuGo',
                            icon: Icons.handshake_rounded)
                        : VBadge('Chỉ tham khảo',
                            color: vc.textMuted, background: vc.surface2),
                ]),
          ]),
        ),
        const SizedBox(width: VSpace.xs),
        Column(crossAxisAlignment: CrossAxisAlignment.end, children: [
          Text(price,
              style: context.tt.labelLarge?.copyWith(
                  color: c.estimatedCostMinor > 0 ? vc.text : vc.textMuted)),
          if (warning != null)
            Text(warning!,
                style: context.tt.labelSmall?.copyWith(color: VBrand.warning)),
          const SizedBox(height: 4),
          Text('Chọn',
              style: context.tt.labelMedium?.copyWith(color: vc.primaryText)),
        ]),
      ]),
    );
  }
}

// ─── Price dialog ───

Future<int?> showPriceDialog(BuildContext context,
    {required String title, int initial = 0}) {
  final ctrl = TextEditingController(text: initial > 0 ? '$initial' : '');
  return showDialog<int>(
    context: context,
    builder: (ctx) => AlertDialog(
      title: Text(title),
      content: TextField(
        controller: ctrl,
        autofocus: true,
        keyboardType: TextInputType.number,
        inputFormatters: [FilteringTextInputFormatter.digitsOnly],
        decoration:
            const InputDecoration(suffixText: 'VNĐ', hintText: 'Ví dụ 800000'),
      ),
      actions: [
        TextButton(
            onPressed: () => Navigator.pop(ctx), child: const Text('Hủy')),
        FilledButton(
          onPressed: () {
            final v = _parseMoney(ctrl.text) ?? 0;
            Navigator.pop(ctx, v > 0 ? v : null);
          },
          child: const Text('Lưu'),
        ),
      ],
    ),
  ).whenComplete(ctrl.dispose);
}

Future<String?> showTextDialog(BuildContext context,
    {required String title, required String initial}) {
  final ctrl = TextEditingController(text: initial);
  return showDialog<String>(
    context: context,
    builder: (ctx) => AlertDialog(
      title: Text(title),
      content: TextField(
          controller: ctrl,
          autofocus: true,
          textCapitalization: TextCapitalization.sentences,
          maxLength: 200),
      actions: [
        TextButton(
            onPressed: () => Navigator.pop(ctx), child: const Text('Hủy')),
        FilledButton(
          onPressed: () => Navigator.pop(
              ctx, ctrl.text.trim().isEmpty ? null : ctrl.text.trim()),
          child: const Text('Lưu'),
        ),
      ],
    ),
  ).whenComplete(ctrl.dispose);
}

Future<bool> confirmDialog(BuildContext context,
    {required String title,
    required String message,
    String confirm = 'Đồng ý',
    bool danger = false}) async {
  final ok = await showDialog<bool>(
    context: context,
    builder: (ctx) => AlertDialog(
      title: Text(title),
      content: Text(message),
      actions: [
        TextButton(
            onPressed: () => Navigator.pop(ctx, false),
            child: const Text('Hủy')),
        FilledButton(
          style: danger
              ? FilledButton.styleFrom(
                  backgroundColor: VBrand.danger, foregroundColor: Colors.white)
              : null,
          onPressed: () => Navigator.pop(ctx, true),
          child: Text(confirm),
        ),
      ],
    ),
  );
  return ok ?? false;
}

// ─── Budget ───

Future<void> showBudgetSheet(BuildContext context, ItineraryState state) =>
    _sheet(context, _BudgetSheet(state: state));

class _BudgetSheet extends ConsumerStatefulWidget {
  const _BudgetSheet({required this.state});
  final ItineraryState state;
  @override
  ConsumerState<_BudgetSheet> createState() => _BudgetSheetState();
}

class _BudgetSheetState extends ConsumerState<_BudgetSheet> {
  BudgetReview? _review;
  bool _loading = false;

  Future<void> _ask() async {
    setState(() => _loading = true);
    try {
      final r =
          await ref.read(tripsRepositoryProvider).reviewBudget(widget.state);
      if (!mounted) return;
      setState(() => _review = r);
    } catch (e) {
      if (mounted) showSnack(context, errorMessage(e), error: true);
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final c = context.vc;
    final s = widget.state;
    final total = totalTripCost(s);
    final budget = s.meta.budget;
    final over = budget > 0 && total > budget;
    final b = costBuckets(s);
    final rows = [
      (
        s.lodging != null
            ? 'Lưu trú (${s.lodging!.nights} đêm × ${s.lodging!.rooms} phòng)'
            : 'Lưu trú',
        b.lodging,
        const Color(0xFF8B5CF6),
        Icons.hotel_rounded
      ),
      ('Ăn uống', b.food, const Color(0xFFF59E0B), Icons.restaurant_rounded),
      (
        'Tham quan & hoạt động',
        b.activities,
        const Color(0xFFEC4899),
        Icons.local_activity_rounded
      ),
    ];
    final r = _review;
    return SheetFrame(
      title: 'Kiểm tra ngân sách',
      subtitle:
          '${s.points.length} địa điểm${s.lodging != null ? ' + chỗ ở' : ''}',
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        if (budget > 0) ...[
          Row(children: [
            Expanded(
                child: Text(
                    'Đã dùng ${(total / budget * 100).toStringAsFixed(0)}% ngân sách',
                    style: context.tt.labelLarge)),
            Text(formatVnd(budget),
                style: context.tt.labelLarge?.copyWith(color: c.textMuted)),
          ]),
          const SizedBox(height: 6),
          ClipRRect(
            borderRadius: BorderRadius.circular(VRadius.pill),
            child: LinearProgressIndicator(
              value: (total / budget).clamp(0, 1).toDouble(),
              minHeight: 8,
              backgroundColor: c.surface2,
              color: over ? VBrand.danger : VBrand.primary,
            ),
          ),
          if (over)
            Padding(
              padding: const EdgeInsets.only(top: 6),
              child: Text('Vượt ${formatVnd(total - budget)}',
                  style:
                      context.tt.labelMedium?.copyWith(color: VBrand.danger)),
            ),
          const SizedBox(height: VSpace.md),
        ],
        for (final row in rows) ...[
          Row(children: [
            Container(
              width: 32,
              height: 32,
              decoration: BoxDecoration(
                  color: row.$3.withValues(alpha: 0.14),
                  borderRadius: BorderRadius.circular(10)),
              child: Icon(row.$4, size: 17, color: row.$3),
            ),
            const SizedBox(width: VSpace.sm),
            Expanded(child: Text(row.$1, style: context.tt.bodyMedium)),
            Text(row.$2 > 0 ? formatVnd(row.$2) : 'Chưa có giá',
                style: context.tt.labelLarge
                    ?.copyWith(color: row.$2 > 0 ? c.text : c.textMuted)),
          ]),
          Padding(
            padding: const EdgeInsets.only(left: 44, top: 6, bottom: VSpace.sm),
            child: ClipRRect(
              borderRadius: BorderRadius.circular(VRadius.pill),
              child: LinearProgressIndicator(
                value: total > 0 ? row.$2 / total : 0,
                minHeight: 5,
                backgroundColor: c.surface2,
                color: row.$3,
              ),
            ),
          ),
        ],
        Divider(color: c.border),
        Row(children: [
          Expanded(
              child: Text('Tổng cộng hiện tại', style: context.tt.titleSmall)),
          Text(total > 0 ? formatVnd(total) : 'Chưa có giá',
              style: context.tt.titleMedium
                  ?.copyWith(color: over ? VBrand.danger : VBrand.success)),
        ]),
        if (s.meta.travelers > 1 && total > 0)
          Padding(
            padding: const EdgeInsets.only(top: 4),
            child: Row(children: [
              Expanded(
                  child: Text('Mỗi người (${s.meta.travelers} khách)',
                      style: context.tt.bodySmall)),
              Text(formatVnd((total / s.meta.travelers).ceil()),
                  style: context.tt.labelLarge),
            ]),
          ),
        const SizedBox(height: VSpace.md),
        VButton(
          label: _loading ? 'AI đang đánh giá…' : 'Nhờ AI đánh giá ngân sách',
          icon: Icons.auto_awesome_rounded,
          variant: VButtonVariant.secondary,
          expand: true,
          loading: _loading,
          onPressed: _ask,
        ),
        if (r != null) ...[
          const SizedBox(height: VSpace.sm),
          VCard(
            shadow: false,
            color: c.surface2,
            child:
                Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              _ReviewLine('Độ chính xác giá',
                  '${r.accuracyPct}% (${r.knownCount}/${r.knownCount + r.unknownCount} mục có giá)'),
              _ReviewLine('Tỉ lệ',
                  'Lưu trú ${r.accommodationPct}% · Ăn uống ${r.foodPct}% · Hoạt động ${r.activitiesPct}%'),
              _ReviewLine('Dự phòng',
                  '+${r.contingencyPct}% (${formatVnd(r.contingencyMinor)}) → ${formatVnd(r.withBufferMinor)}'),
              if (r.overBudget)
                Padding(
                  padding: const EdgeInsets.only(top: 6),
                  child: Text(
                      'Vượt ngân sách — nên đổi chỗ ở/món đắt bằng gợi ý thay thế.',
                      style: context.tt.bodySmall?.copyWith(
                          color: VBrand.danger, fontWeight: FontWeight.w700)),
                ),
              for (final a in r.advice)
                Padding(
                    padding: const EdgeInsets.only(top: 4),
                    child: Text('• $a',
                        style: context.tt.bodySmall?.copyWith(color: c.text))),
              if (r.aiAdvice.isNotEmpty) ...[
                const SizedBox(height: VSpace.xs),
                Text('Gợi ý từ AI',
                    style:
                        context.tt.labelLarge?.copyWith(color: c.primaryText)),
                for (final a in r.aiAdvice)
                  Padding(
                      padding: const EdgeInsets.only(top: 4),
                      child: Text('• $a',
                          style:
                              context.tt.bodySmall?.copyWith(color: c.text))),
              ],
              if (r.computedLocally)
                Padding(
                  padding: const EdgeInsets.only(top: 6),
                  child: Text(
                      'Tính ngay trên máy vì chưa kết nối được máy chủ.',
                      style:
                          context.tt.labelSmall?.copyWith(color: c.textMuted)),
                ),
            ]),
          ),
        ],
      ]),
    );
  }
}

class _ReviewLine extends StatelessWidget {
  const _ReviewLine(this.label, this.value);
  final String label;
  final String value;
  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.only(bottom: 4),
        child: Text.rich(
            TextSpan(children: [
              TextSpan(
                  text: '$label: ',
                  style: const TextStyle(fontWeight: FontWeight.w700)),
              TextSpan(text: value),
            ]),
            style: context.tt.bodySmall?.copyWith(color: context.vc.text)),
      );
}
