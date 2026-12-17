import 'package:flutter/material.dart';
import 'package:flutter_animate/flutter_animate.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/providers.dart';
import '../../core/widgets/widgets.dart';
import 'data/trip_models.dart';
import 'data/trips_repository.dart';
import 'widgets/dashboard_cards.dart';
import 'widgets/trip_sheets.dart' show confirmDialog;

enum _Filter {
  all('Tất cả'),
  upcoming('Sắp tới'),
  ongoing('Đang đi'),
  completed('Đã xong');

  const _Filter(this.label);
  final String label;

  bool matches(TripSummary t) => switch (this) {
        _Filter.all => true,
        _Filter.upcoming => t.phase == TripPhase.upcoming,
        _Filter.ongoing => t.phase == TripPhase.ongoing,
        _Filter.completed => t.phase == TripPhase.completed,
      };
}

/// "Chuyến đi" tab — the web Dashboard on a phone: today panel, smart tip,
/// weather, budget analysis and my saved trips (`GET /trips`).
class TripsScreen extends ConsumerStatefulWidget {
  const TripsScreen({super.key});

  @override
  ConsumerState<TripsScreen> createState() => _TripsScreenState();
}

class _TripsScreenState extends ConsumerState<TripsScreen> {
  _Filter _filter = _Filter.all;
  String? _budgetTripId;

  Future<void> _delete(TripSummary t) async {
    final ok = await confirmDialog(context,
        title: 'Xóa lịch trình?',
        message: '"${t.title}" sẽ được lưu trữ và ẩn khỏi danh sách.',
        confirm: 'Xóa',
        danger: true);
    if (!ok || !mounted) return;
    try {
      await ref.read(tripsRepositoryProvider).transition(t.id, 'ARCHIVED');
      ref.invalidate(myTripsProvider);
      if (mounted) showSnack(context, 'Đã xóa lịch trình.');
    } catch (e) {
      if (mounted) showSnack(context, errorMessage(e), error: true);
    }
  }

  Future<void> _pickBudgetTrip(List<TripSummary> trips) async {
    final id = await showModalBottomSheet<String>(
      context: context,
      useSafeArea: true,
      showDragHandle: true,
      isScrollControlled: true,
      backgroundColor: context.vc.surface,
      builder: (ctx) => ConstrainedBox(
        constraints:
            BoxConstraints(maxHeight: MediaQuery.sizeOf(ctx).height * 0.7),
        child: ListView(
            shrinkWrap: true,
            padding: const EdgeInsets.only(bottom: VSpace.lg),
            children: [
              Padding(
                padding: const EdgeInsets.fromLTRB(
                    VSpace.gutter, 0, VSpace.gutter, VSpace.xs),
                child: Text('Phân tích chuyến nào?', style: ctx.tt.titleLarge),
              ),
              for (final t in trips)
                ListTile(
                  title: Text(t.title,
                      maxLines: 1, overflow: TextOverflow.ellipsis),
                  subtitle: Text(t.dateRange),
                  trailing: Text(
                      t.totalCost > 0 ? formatVndCompact(t.totalCost) : '—'),
                  onTap: () => Navigator.pop(ctx, t.id),
                ),
            ]),
      ),
    );
    if (id != null && mounted) setState(() => _budgetTripId = id);
  }

  @override
  Widget build(BuildContext context) {
    final session = ref.watch(sessionProvider);
    final c = context.vc;
    if (!session.isAuthenticated) {
      return Scaffold(
        backgroundColor: c.bg,
        body: const SafeArea(
          child: Column(children: [
            _Title(count: null),
            Expanded(
                child: SignInRequired(
                    from: '/trips',
                    message:
                        'Đăng nhập để xem và quản lý các chuyến đi của bạn.')),
            SizedBox(height: VSpace.navClearance),
          ]),
        ),
      );
    }

    final value = ref.watch(myTripsProvider);
    final trips = value.valueOrNull;
    return Scaffold(
      backgroundColor: c.bg,
      body: SafeArea(
        bottom: false,
        child: RefreshIndicator(
          onRefresh: () => ref
              .refresh(myTripsProvider.future)
              .catchError((_) => const <TripSummary>[]),
          child: CustomScrollView(
            physics: const AlwaysScrollableScrollPhysics(),
            slivers: [
              SliverToBoxAdapter(child: _Title(count: trips?.length)),
              ...value.when(
                skipLoadingOnRefresh: true,
                loading: () => [
                  const SliverToBoxAdapter(
                      child: SkeletonList(count: 3, itemHeight: 230))
                ],
                error: (e, _) => [
                  SliverFillRemaining(
                    hasScrollBody: false,
                    child: ErrorView(
                        error: e,
                        onRetry: () => ref.invalidate(myTripsProvider)),
                  ),
                ],
                data: (list) => list.isEmpty ? [_empty()] : _content(list),
              ),
              const SliverToBoxAdapter(
                  child: SizedBox(height: VSpace.navClearance)),
            ],
          ),
        ),
      ),
    );
  }

  Widget _empty() => SliverFillRemaining(
        hasScrollBody: false,
        child: Column(mainAxisAlignment: MainAxisAlignment.center, children: [
          EmptyView(
            icon: Icons.luggage_rounded,
            title: 'Chưa có chuyến đi nào',
            message:
                'Để VivuGo lên lịch trình đầu tiên với chỗ ở, giờ giấc và ngân sách phù hợp.',
            actionLabel: 'Lên lịch trình với AI',
            onAction: () => context.push('/planner'),
          ),
          TextButton.icon(
            onPressed: () => context.push('/samples'),
            icon: const Icon(Icons.menu_book_rounded),
            label: const Text('Xem lịch trình mẫu'),
          ),
        ]),
      );

  List<Widget> _content(List<TripSummary> trips) {
    final nearest = nearestTrip(trips);
    final budgetTrip =
        trips.where((t) => t.id == _budgetTripId).firstOrNull ?? nearest;
    final visible = trips.where(_filter.matches).toList();
    final counts = {
      for (final f in _Filter.values) f: trips.where(f.matches).length
    };
    Widget pad(Widget w) => Padding(
        padding: const EdgeInsets.fromLTRB(
            VSpace.gutter, 0, VSpace.gutter, VSpace.md),
        child: w);

    return [
      SliverList.list(children: [
        if (nearest != null && nearest.phase == TripPhase.ongoing)
          pad(TodayPanel(trip: nearest)),
        pad(InsightCard(trip: nearest)),
        if (nearest != null && nearest.phase != TripPhase.completed)
          pad(TripWeatherCard(trip: nearest)),
        if (budgetTrip != null)
          pad(BudgetCard(
              trip: budgetTrip,
              onChangeTrip:
                  trips.length > 1 ? () => _pickBudgetTrip(trips) : null)),
        pad(Row(children: [
          Expanded(
              child: _QuickLink(
                  icon: Icons.menu_book_rounded,
                  label: 'Lịch trình mẫu',
                  onTap: () => context.push('/samples'))),
          const SizedBox(width: VSpace.sm),
          Expanded(
              child: _QuickLink(
                  icon: Icons.favorite_rounded,
                  label: 'Yêu thích',
                  onTap: () => context.push('/favorites'))),
        ])),
        const SectionHeader(
            title: 'Lịch trình của tôi',
            padding: EdgeInsets.fromLTRB(
                VSpace.gutter, VSpace.xs, VSpace.gutter, VSpace.sm)),
        ChipRow(children: [
          for (final f in _Filter.values)
            VChip(
              label: '${f.label} (${counts[f]})',
              selected: _filter == f,
              onTap: () => setState(() => _filter = f),
            ),
        ]),
        const SizedBox(height: VSpace.md),
      ]),
      if (visible.isEmpty)
        SliverToBoxAdapter(
          child: EmptyView(
              compact: true,
              icon: Icons.filter_alt_off_rounded,
              title: 'Không có chuyến nào ${_filter.label.toLowerCase()}'),
        )
      else
        SliverPadding(
          padding: const EdgeInsets.symmetric(horizontal: VSpace.gutter),
          sliver: SliverList.separated(
            itemCount: visible.length,
            separatorBuilder: (_, __) => const SizedBox(height: VSpace.md),
            itemBuilder: (context, i) {
              final t = visible[i];
              final card = TripCard(
                  trip: t,
                  onOpen: () => context.push('/trips/${t.id}'),
                  onDelete: () => _delete(t));
              return i < 6
                  ? card
                      .animate()
                      .fadeIn(duration: 250.ms, delay: (40 * i).ms)
                      .slideY(begin: .05)
                  : card;
            },
          ),
        ),
    ];
  }
}

class _Title extends StatelessWidget {
  const _Title({required this.count});
  final int? count;

  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.fromLTRB(
            VSpace.gutter, VSpace.md, VSpace.gutter, VSpace.md),
        child: Row(children: [
          Expanded(
            child:
                Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text('Chuyến đi', style: context.tt.headlineSmall),
              Text(
                count == null
                    ? 'Quản lý lịch trình của bạn'
                    : 'Bạn có $count chuyến đi đang quản lý',
                style: context.tt.bodySmall,
              ),
            ]),
          ),
          VButton(
              label: 'Tạo mới',
              icon: Icons.add_rounded,
              compact: true,
              onPressed: () => context.push('/planner')),
        ]),
      );
}

class _QuickLink extends StatelessWidget {
  const _QuickLink(
      {required this.icon, required this.label, required this.onTap});
  final IconData icon;
  final String label;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) => VCard(
        onTap: onTap,
        padding: const EdgeInsets.symmetric(
            horizontal: VSpace.sm, vertical: VSpace.sm),
        child: Row(children: [
          Icon(icon, color: context.vc.primaryText, size: 20),
          const SizedBox(width: 8),
          Expanded(
              child: Text(label,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: context.tt.labelLarge)),
          Icon(Icons.chevron_right_rounded,
              color: context.vc.textMuted, size: 18),
        ]),
      );
}
