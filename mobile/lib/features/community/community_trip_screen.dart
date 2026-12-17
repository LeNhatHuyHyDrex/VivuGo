import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/widgets/widgets.dart';
import 'community_models.dart';
import 'community_repository.dart';
import 'community_sheets.dart';
import 'community_widgets.dart';

/// Full view of a shared trip: days/stops, author, rating and comments.
class CommunityTripScreen extends ConsumerStatefulWidget {
  const CommunityTripScreen({super.key, required this.tripId});
  final String tripId;

  @override
  ConsumerState<CommunityTripScreen> createState() =>
      _CommunityTripScreenState();
}

class _CommunityTripScreenState extends ConsumerState<CommunityTripScreen> {
  CommunityEntry? _override;
  bool _likeBusy = false;
  bool _using = false;

  String get _from => '/community/${widget.tripId}';

  Future<void> _like(CommunityEntry e) async {
    if (_likeBusy || !requireSignIn(context, ref, _from)) return;
    setState(() {
      _likeBusy = true;
      _override = e.copyWith(
          viewerLiked: !e.viewerLiked,
          likeCount:
              (e.likeCount + (e.viewerLiked ? -1 : 1)).clamp(0, 1 << 30));
    });
    try {
      final updated =
          await ref.read(communityRepositoryProvider).toggleLike(widget.tripId);
      if (mounted) setState(() => _override = updated);
    } catch (err) {
      if (mounted) {
        setState(() => _override = e);
        showSnack(context, errorMessage(err), error: true);
      }
    } finally {
      if (mounted) setState(() => _likeBusy = false);
    }
  }

  Future<void> _use() async {
    if (!requireSignIn(context, ref, _from)) return;
    setState(() => _using = true);
    try {
      final newId =
          await ref.read(communityRepositoryProvider).derive(widget.tripId);
      if (!mounted) return;
      showSnack(context,
          'Đã sao chép về lịch trình của bạn — giờ bạn có thể chỉnh tùy ý.');
      context.push('/trips/$newId');
    } catch (err) {
      if (mounted) showSnack(context, errorMessage(err), error: true);
    } finally {
      if (mounted) setState(() => _using = false);
    }
  }

  Future<void> _rate(CommunityEntry e) async {
    if (!requireSignIn(context, ref, _from)) return;
    final updated = await showRateSheet(context, e);
    if (updated != null && mounted) {
      setState(() => _override = updated);
      showSnack(context, 'Cảm ơn bạn đã chấm điểm!');
    }
  }

  @override
  Widget build(BuildContext context) {
    final detail = ref.watch(communityDetailProvider(widget.tripId));
    final viewer = ref.watch(viewerIdProvider);
    return detail.when(
      loading: () => const Scaffold(
        appBar: VAppBar(),
        body: Padding(
            padding: EdgeInsets.all(VSpace.gutter),
            child: Skeleton(height: 260, radius: VRadius.lg)),
      ),
      error: (e, _) => Scaffold(
          appBar: const VAppBar(),
          body: ErrorView(
              error: e,
              onRetry: () =>
                  ref.invalidate(communityDetailProvider(widget.tripId)))),
      data: (loaded) {
        final entry = _override ?? loaded;
        final trip = entry.trip;
        final isOwner = viewer != null && viewer == trip.ownerId;
        final hasCover = trip.cover != null;
        return Scaffold(
          bottomNavigationBar: BottomActionBar(
            child: Row(children: [
              AnimatedHeart(
                  liked: entry.viewerLiked,
                  count: entry.likeCount,
                  busy: _likeBusy,
                  onTap: () => _like(entry)),
              const SizedBox(width: 8),
              Expanded(
                child: isOwner
                    ? VButton(
                        label: 'Mở lịch trình của bạn',
                        expand: true,
                        variant: VButtonVariant.secondary,
                        onPressed: () => context.push('/trips/${trip.id}'))
                    : VButton(
                        label: 'Dùng lịch trình này',
                        icon: Icons.copy_rounded,
                        expand: true,
                        loading: _using,
                        onPressed: _use),
              ),
            ]),
          ),
          body: RefreshIndicator(
            onRefresh: () async {
              _override = null;
              ref.invalidate(communityDetailProvider(widget.tripId));
              await ref
                  .read(communityDetailProvider(widget.tripId).future)
                  .catchError((_) => loaded);
            },
            child: CustomScrollView(
                physics: const AlwaysScrollableScrollPhysics(),
                slivers: [
                  SliverAppBar(
                    pinned: true,
                    expandedHeight: hasCover ? 280 : null,
                    automaticallyImplyLeading: false,
                    leadingWidth: 56,
                    leading: Padding(
                      padding: const EdgeInsets.only(left: 12),
                      child: Center(
                          child: VIconButton(
                              icon: Icons.arrow_back_rounded,
                              onImage: hasCover,
                              tooltip: 'Quay lại',
                              onPressed: () => context.canPop()
                                  ? context.pop()
                                  : context.go('/community'))),
                    ),
                    actions: [
                      VIconButton(
                        icon: Icons.flag_outlined,
                        onImage: hasCover,
                        tooltip: 'Báo cáo',
                        onPressed: () {
                          if (requireSignIn(context, ref, _from)) {
                            showReportSheet(context, tripId: trip.id);
                          }
                        },
                      ),
                      const SizedBox(width: 12),
                    ],
                    flexibleSpace: hasCover
                        ? FlexibleSpaceBar(
                            collapseMode: CollapseMode.parallax,
                            background: Stack(fit: StackFit.expand, children: [
                              NetImage(trip.cover),
                              const DecoratedBox(
                                  decoration: BoxDecoration(
                                      gradient: VBrand.heroScrim)),
                            ]),
                          )
                        : null,
                  ),
                  SliverToBoxAdapter(
                      child: _Content(
                          entry: entry,
                          isOwner: isOwner,
                          onRate: () => _rate(entry),
                          onCommentCount: (n) => setState(() =>
                              _override = entry.copyWith(commentCount: n)))),
                ]),
          ),
        );
      },
    );
  }
}

class _Content extends StatelessWidget {
  const _Content(
      {required this.entry,
      required this.isOwner,
      required this.onRate,
      required this.onCommentCount});
  final CommunityEntry entry;
  final bool isOwner;
  final VoidCallback onRate;
  final ValueChanged<int> onCommentCount;

  @override
  Widget build(BuildContext context) {
    final c = context.vc;
    final trip = entry.trip;
    final cost = trip.totalCost;
    return Padding(
      padding: const EdgeInsets.fromLTRB(
          VSpace.gutter, VSpace.md, VSpace.gutter, VSpace.xl),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        const VBadge('Chuyến đi cộng đồng', icon: Icons.groups_rounded),
        const SizedBox(height: 8),
        Text(trip.title,
            style: context.tt.headlineSmall?.copyWith(height: 1.25)),
        const SizedBox(height: 10),
        Wrap(spacing: 8, runSpacing: 8, children: [
          VBadge(trip.destination.isEmpty ? 'Việt Nam' : trip.destination,
              icon: Icons.place_outlined),
          VBadge('${trip.dayCount} ngày', icon: Icons.calendar_today_outlined),
          if (trip.travelers != null)
            VBadge('${trip.travelers} người', icon: Icons.group_outlined),
          VBadge(
              cost > 0
                  ? formatVnd(cost)
                  : trip.budgetMinor != null
                      ? '~${formatVnd(trip.budgetMinor!.round())}'
                      : 'Chưa có giá',
              icon: Icons.payments_outlined),
        ]),
        const SizedBox(height: VSpace.md),
        VCard(
          child: Row(children: [
            UserAvatar(
                name: entry.authorName, url: entry.authorAvatar, size: 44),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text('Người chia sẻ',
                        style: context.tt.labelSmall
                            ?.copyWith(color: c.textMuted)),
                    Text(entry.authorName ?? 'Thành viên VivuGo',
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: context.tt.titleSmall),
                    if (entry.followerCount > 0)
                      Text('${entry.followerCount} người theo dõi',
                          style: context.tt.bodySmall),
                  ]),
            ),
          ]),
        ),
        const SizedBox(height: VSpace.sm),
        VCard(
          child: Row(children: [
            Expanded(child: _Stat('${entry.likeCount}', 'Lượt thích')),
            Expanded(child: _Stat('${entry.commentCount}', 'Bình luận')),
            Expanded(
                child: _Stat(
                    entry.averageRating == null
                        ? '—'
                        : formatRating(entry.averageRating),
                    '${entry.ratingCount} lượt chấm')),
          ]),
        ),
        if (!isOwner) ...[
          const SizedBox(height: VSpace.sm),
          VCard(
            onTap: onRate,
            child: Row(children: [
              const Icon(Icons.star_rounded, color: VBrand.star),
              const SizedBox(width: 10),
              Expanded(
                child: Text(
                    entry.viewerRating != null
                        ? 'Bạn đã chấm ${entry.viewerRating} sao — chạm để đổi'
                        : 'Chấm điểm chuyến đi này',
                    style: context.tt.titleSmall),
              ),
              Icon(Icons.chevron_right_rounded, color: c.textMuted),
            ]),
          ),
        ],
        const SizedBox(height: VSpace.lg),
        Text('Lịch trình', style: context.tt.titleLarge),
        const SizedBox(height: VSpace.xs),
        if (trip.items.isEmpty)
          const EmptyView(
              icon: Icons.map_outlined,
              title: 'Chuyến đi chưa có điểm dừng',
              compact: true)
        else
          for (final entry in trip.days.indexed)
            _DayCard(index: entry.$1, day: entry.$2),
        const SizedBox(height: VSpace.md),
        Text('Bình luận', style: context.tt.titleLarge),
        CommentsPanel(
            tripId: trip.id, shrinkWrap: true, onCountChanged: onCommentCount),
      ]),
    );
  }
}

class _Stat extends StatelessWidget {
  const _Stat(this.value, this.label);
  final String value;
  final String label;

  @override
  Widget build(BuildContext context) => Column(children: [
        Text(value, style: context.tt.titleLarge),
        Text(label,
            style:
                context.tt.labelSmall?.copyWith(color: context.vc.textMuted)),
      ]);
}

class _DayCard extends StatelessWidget {
  const _DayCard({required this.index, required this.day});
  final int index;
  final TripDay day;

  @override
  Widget build(BuildContext context) {
    final date = DateTime.tryParse(day.date);
    return Padding(
      padding: const EdgeInsets.only(bottom: VSpace.sm),
      child: VCard(
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Row(children: [
            Container(
              width: 34,
              height: 34,
              alignment: Alignment.center,
              decoration: const BoxDecoration(
                  gradient: VBrand.gradient, shape: BoxShape.circle),
              child: Text('${index + 1}',
                  style:
                      context.tt.labelLarge?.copyWith(color: VBrand.onPrimary)),
            ),
            const SizedBox(width: 10),
            Expanded(
              child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(day.theme ?? 'Ngày ${index + 1}',
                        maxLines: 2,
                        overflow: TextOverflow.ellipsis,
                        style: context.tt.titleSmall),
                    if (date != null)
                      Text(formatWeekday(date), style: context.tt.bodySmall),
                  ]),
            ),
          ]),
          const SizedBox(height: 8),
          for (final s in day.stops) _StopRow(stop: s),
        ]),
      ),
    );
  }
}

class _StopRow extends StatelessWidget {
  const _StopRow({required this.stop});
  final TripStop stop;

  @override
  Widget build(BuildContext context) {
    final c = context.vc;
    final time = [
      if (stop.startTime != null) stop.startTime!,
      if (stop.endTime != null) stop.endTime!
    ].join(' – ');
    final row = Padding(
      padding: const EdgeInsets.symmetric(vertical: 6),
      child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
        if (stop.imageUrl != null) ...[
          SizedBox(
              width: 52,
              height: 52,
              child: NetImage(stop.imageUrl,
                  radius: VRadius.sm, showPlaceholderLabel: false)),
          const SizedBox(width: 10),
        ],
        Expanded(
          child:
              Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text('${stop.kindLabel}${time.isEmpty ? '' : ' · $time'}',
                style: context.tt.labelSmall?.copyWith(color: c.primaryText)),
            Text(stop.title,
                style: context.tt.bodyMedium
                    ?.copyWith(fontWeight: FontWeight.w600)),
            if (stop.note != null)
              Text(stop.note!,
                  maxLines: 2,
                  overflow: TextOverflow.ellipsis,
                  style: context.tt.bodySmall),
          ]),
        ),
        if (stop.canOpen) Icon(Icons.chevron_right_rounded, color: c.textMuted),
      ]),
    );
    return stop.canOpen
        ? TapScale(
            onTap: () => context.push('/catalog/${stop.slug}'),
            scale: 0.99,
            child: row)
        : row;
  }
}
