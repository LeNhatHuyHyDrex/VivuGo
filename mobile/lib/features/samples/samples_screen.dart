import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/widgets/widgets.dart';
import '../community/community_models.dart';
import '../community/community_repository.dart';
import '../community/community_widgets.dart';

/// "Lịch trình mẫu": curated (or approved public) trips from `GET /sample-trips`,
/// filterable by city and length. Opening one shows the full community view.
class SamplesScreen extends ConsumerStatefulWidget {
  const SamplesScreen({super.key});

  @override
  ConsumerState<SamplesScreen> createState() => _SamplesScreenState();
}

enum _Length { any, short, medium, long }

class _SamplesScreenState extends ConsumerState<SamplesScreen> {
  String? _city;
  _Length _length = _Length.any;

  static bool _matches(_Length l, int days) => switch (l) {
        _Length.any => true,
        _Length.short => days <= 2,
        _Length.medium => days >= 3 && days <= 4,
        _Length.long => days >= 5,
      };

  static String _label(_Length l) => switch (l) {
        _Length.any => 'Mọi độ dài',
        _Length.short => '1–2 ngày',
        _Length.medium => '3–4 ngày',
        _Length.long => '5+ ngày',
      };

  @override
  Widget build(BuildContext context) {
    final samples = ref.watch(sampleTripsProvider);
    return Scaffold(
      appBar: const VAppBar(title: 'Lịch trình mẫu'),
      body: RefreshIndicator(
        onRefresh: () async {
          ref.invalidate(sampleTripsProvider);
          await ref
              .read(sampleTripsProvider.future)
              .catchError((_) => <SharedTrip>[]);
        },
        child: AsyncView<List<SharedTrip>>(
          value: samples,
          onRetry: () => ref.invalidate(sampleTripsProvider),
          loading: const SingleChildScrollView(
              child: Padding(
                  padding: EdgeInsets.all(VSpace.gutter),
                  child: SkeletonList(
                      count: 3, itemHeight: 230, padding: EdgeInsets.zero))),
          data: (all) {
            final cities = {
              for (final t in all)
                if (t.destination.isNotEmpty) t.destination
            }.toList()
              ..sort();
            final shown = all
                .where((t) =>
                    (_city == null || t.destination == _city) &&
                    _matches(_length, t.dayCount))
                .toList();
            return ListView(
              physics: const AlwaysScrollableScrollPhysics(),
              padding: const EdgeInsets.only(bottom: VSpace.xxl),
              children: [
                const Padding(
                  padding: EdgeInsets.fromLTRB(
                      VSpace.gutter, 0, VSpace.gutter, VSpace.sm),
                  child: _Intro(),
                ),
                if (all.isNotEmpty) ...[
                  if (cities.length > 1)
                    ChipRow(children: [
                      VChip(
                          label: 'Tất cả điểm đến',
                          selected: _city == null,
                          onTap: () => setState(() => _city = null)),
                      for (final city in cities)
                        VChip(
                            label: city,
                            selected: _city == city,
                            onTap: () => setState(() => _city = city)),
                    ]),
                  const SizedBox(height: VSpace.xs),
                  ChipRow(children: [
                    for (final l in _Length.values)
                      VChip(
                          label: _label(l),
                          selected: _length == l,
                          onTap: () => setState(() => _length = l)),
                  ]),
                ],
                const SizedBox(height: VSpace.sm),
                if (all.isEmpty)
                  EmptyView(
                    icon: Icons.map_outlined,
                    title: 'Chưa có lịch trình mẫu',
                    message: 'Hãy để AI lên lịch trình riêng cho bạn.',
                    actionLabel: 'Tạo lịch trình với AI',
                    onAction: () => context.push('/planner'),
                  )
                else if (shown.isEmpty)
                  EmptyView(
                    icon: Icons.filter_alt_off_outlined,
                    title: 'Không có lịch trình phù hợp',
                    message: 'Thử bỏ bớt bộ lọc.',
                    actionLabel: 'Xóa bộ lọc',
                    onAction: () => setState(() {
                      _city = null;
                      _length = _Length.any;
                    }),
                  )
                else
                  for (var i = 0; i < shown.length; i++)
                    Padding(
                      padding: const EdgeInsets.fromLTRB(
                          VSpace.gutter, 0, VSpace.gutter, VSpace.md),
                      child: _SampleCard(trip: shown[i]).staggerIn(i),
                    ),
                if (all.isNotEmpty)
                  Padding(
                    padding:
                        const EdgeInsets.symmetric(horizontal: VSpace.gutter),
                    child: _AiCta(city: _city),
                  ),
              ],
            );
          },
        ),
      ),
    );
  }
}

class _Intro extends ConsumerWidget {
  const _Intro();

  @override
  Widget build(BuildContext context, WidgetRef ref) => Text(
      'Gợi ý hành trình có sẵn — xem chi tiết rồi sao chép về làm của riêng bạn.',
      style: context.tt.bodyMedium?.copyWith(color: context.vc.textMuted));
}

class _SampleCard extends StatelessWidget {
  const _SampleCard({required this.trip});
  final SharedTrip trip;

  @override
  Widget build(BuildContext context) {
    final c = context.vc;
    final cost = trip.totalCost;
    return VCard(
      padding: EdgeInsets.zero,
      onTap: () => context.push('/community/${trip.id}'),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        SizedBox(
          height: 170,
          child: Stack(fit: StackFit.expand, children: [
            NetImage(trip.cover, placeholderIcon: Icons.landscape_outlined),
            const DecoratedBox(
                decoration: BoxDecoration(gradient: VBrand.heroScrim)),
            Positioned(
              left: 12,
              right: 12,
              bottom: 10,
              child: Wrap(spacing: 6, runSpacing: 6, children: [
                VBadge('${trip.dayCount} ngày',
                    icon: Icons.calendar_today_outlined, onImage: true),
                if (trip.travelers != null)
                  VBadge('${trip.travelers} người',
                      icon: Icons.group_outlined, onImage: true),
              ]),
            ),
          ]),
        ),
        Padding(
          padding: const EdgeInsets.all(VSpace.md),
          child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Expanded(
              child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(trip.title,
                        maxLines: 2,
                        overflow: TextOverflow.ellipsis,
                        style: context.tt.titleMedium),
                    const SizedBox(height: 4),
                    Row(children: [
                      Icon(Icons.place_outlined, size: 15, color: c.textMuted),
                      const SizedBox(width: 4),
                      Flexible(
                          child: Text(
                              trip.destination.isEmpty
                                  ? 'Việt Nam'
                                  : trip.destination,
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: context.tt.bodySmall)),
                    ]),
                  ]),
            ),
            const SizedBox(width: 12),
            Column(crossAxisAlignment: CrossAxisAlignment.end, children: [
              Text('Chi phí ước tính',
                  style: context.tt.labelSmall?.copyWith(color: c.textMuted)),
              Text(
                  cost > 0
                      ? formatVndCompact(cost)
                      : trip.budgetMinor != null
                          ? '~${formatVndCompact(trip.budgetMinor!.round())}'
                          : 'Chưa có giá',
                  style:
                      context.tt.titleMedium?.copyWith(color: c.primaryText)),
            ]),
          ]),
        ),
      ]),
    );
  }
}

class _AiCta extends StatelessWidget {
  const _AiCta({this.city});
  final String? city;

  @override
  Widget build(BuildContext context) => VCard(
        gradient: VBrand.gradient,
        border: false,
        onTap: () => context.push(city == null
            ? '/planner'
            : '/planner?destination=${Uri.encodeQueryComponent(city!)}'),
        child: Row(children: [
          const Icon(Icons.auto_awesome_rounded, color: VBrand.onPrimary),
          const SizedBox(width: 12),
          Expanded(
            child:
                Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text('Muốn một lịch trình riêng?',
                  style:
                      context.tt.titleSmall?.copyWith(color: VBrand.onPrimary)),
              Text('Để AI thiết kế theo ngân sách và sở thích của bạn.',
                  style:
                      context.tt.bodySmall?.copyWith(color: VBrand.onPrimary)),
            ]),
          ),
          const Icon(Icons.chevron_right_rounded, color: VBrand.onPrimary),
        ]),
      );
}
