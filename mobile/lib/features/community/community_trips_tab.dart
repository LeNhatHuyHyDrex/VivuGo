import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/widgets/widgets.dart';
import 'community_models.dart';
import 'community_repository.dart';
import 'community_sheets.dart';
import 'community_widgets.dart';

/// Tab 1: moderated trips shared by the community.
class CommunityTripsTab extends ConsumerStatefulWidget {
  const CommunityTripsTab({super.key});

  @override
  ConsumerState<CommunityTripsTab> createState() => _CommunityTripsTabState();
}

class _CommunityTripsTabState extends ConsumerState<CommunityTripsTab>
    with AutomaticKeepAliveClientMixin {
  /// Optimistic / server-confirmed overrides keyed by trip id.
  final Map<String, CommunityEntry> _local = {};
  final Set<String> _liking = {};
  String? _usingTripId;

  @override
  bool get wantKeepAlive => true;

  CommunityEntry _view(CommunityEntry e) => _local[e.trip.id] ?? e;

  Future<void> _like(CommunityEntry e) async {
    if (!requireSignIn(context, ref, '/community')) return;
    final id = e.trip.id;
    if (_liking.contains(id)) return;
    _liking.add(id);
    setState(() => _local[id] = e.copyWith(
        viewerLiked: !e.viewerLiked,
        likeCount: (e.likeCount + (e.viewerLiked ? -1 : 1)).clamp(0, 1 << 30)));
    try {
      final updated =
          await ref.read(communityRepositoryProvider).toggleLike(id);
      if (mounted) setState(() => _local[id] = updated);
    } catch (err) {
      if (mounted) {
        setState(() => _local[id] = e);
        showSnack(context, errorMessage(err), error: true);
      }
    } finally {
      _liking.remove(id);
    }
  }

  Future<void> _use(CommunityEntry e) async {
    if (_usingTripId != null || !requireSignIn(context, ref, '/community')) {
      return;
    }
    setState(() => _usingTripId = e.trip.id);
    try {
      final newId =
          await ref.read(communityRepositoryProvider).derive(e.trip.id);
      if (!mounted) return;
      showSnack(context,
          'Đã sao chép về lịch trình của bạn — giờ bạn có thể chỉnh tùy ý.');
      context.push('/trips/$newId');
    } catch (err) {
      if (mounted) showSnack(context, errorMessage(err), error: true);
    } finally {
      if (mounted) setState(() => _usingTripId = null);
    }
  }

  Future<void> _rate(CommunityEntry e) async {
    if (!requireSignIn(context, ref, '/community')) return;
    final updated = await showRateSheet(context, e);
    if (updated != null && mounted) {
      setState(() => _local[e.trip.id] = updated);
      showSnack(context, 'Cảm ơn bạn đã chấm điểm!');
    }
  }

  void _report(CommunityEntry e) {
    if (!requireSignIn(context, ref, '/community')) return;
    showReportSheet(context, tripId: e.trip.id);
  }

  @override
  Widget build(BuildContext context) {
    super.build(context);
    final feed = ref.watch(communityFeedProvider);
    final viewer = ref.watch(viewerIdProvider);
    return RefreshIndicator(
      onRefresh: () async {
        _local.clear();
        ref.invalidate(communityFeedProvider);
        await ref
            .read(communityFeedProvider.future)
            .catchError((_) => <CommunityEntry>[]);
      },
      child: AsyncView<List<CommunityEntry>>(
        value: feed,
        onRetry: () => ref.invalidate(communityFeedProvider),
        loading: const SingleChildScrollView(
            child: Padding(
                padding: EdgeInsets.all(VSpace.gutter),
                child: SkeletonList(
                    count: 2, itemHeight: 340, padding: EdgeInsets.zero))),
        // Suggested itineraries have their own screen; this feed is for real shared trips.
        data: (all) {
          final entries =
              all.where((e) => e.authorName != 'VivuGo gợi ý').toList();
          return ListView(
            physics: const AlwaysScrollableScrollPhysics(),
            padding: const EdgeInsets.fromLTRB(
                VSpace.gutter, VSpace.sm, VSpace.gutter, VSpace.navClearance),
            children: [
              _ShareBanner(onTap: () {
                if (requireSignIn(context, ref, '/community')) {
                  showShareTripsSheet(context);
                }
              }),
              const SizedBox(height: VSpace.md),
              Text('Chuyến đi từ cộng đồng', style: context.tt.titleLarge),
              const SizedBox(height: 2),
              Text(
                  'Lịch trình đã được kiểm duyệt, chi phí tính theo dữ liệu thật của chuyến đi.',
                  style: context.tt.bodySmall),
              const SizedBox(height: VSpace.sm),
              if (entries.isEmpty)
                const EmptyView(
                  icon: Icons.travel_explore_rounded,
                  title: 'Chưa có chuyến đi nào được chia sẻ',
                  message: 'Hãy là người đầu tiên chia sẻ hành trình của bạn.',
                )
              else
                for (var i = 0; i < entries.length; i++)
                  Padding(
                    padding: const EdgeInsets.only(bottom: VSpace.md),
                    child: TripFeedCard(
                      entry: _view(entries[i]),
                      isOwner:
                          viewer != null && viewer == entries[i].trip.ownerId,
                      onOpen: () =>
                          context.push('/community/${entries[i].trip.id}'),
                      onLike: () => _like(_view(entries[i])),
                      using: _usingTripId == entries[i].trip.id,
                      onUse:
                          _usingTripId != null ? null : () => _use(entries[i]),
                      onComments: () => showCommentsSheet(
                        context,
                        tripId: entries[i].trip.id,
                        initialCount: _view(entries[i]).commentCount,
                        onCountChanged: (n) => setState(() =>
                            _local[entries[i].trip.id] =
                                _view(entries[i]).copyWith(commentCount: n)),
                      ),
                      onRate: () => _rate(_view(entries[i])),
                      onReport: () => _report(entries[i]),
                    ).staggerIn(i),
                  ),
            ],
          );
        },
      ),
    );
  }
}

class _ShareBanner extends StatelessWidget {
  const _ShareBanner({required this.onTap});
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final c = context.vc;
    return VCard(
      color: c.primarySoft,
      border: false,
      shadow: false,
      onTap: onTap,
      child: Row(children: [
        Container(
          width: 46,
          height: 46,
          decoration: const BoxDecoration(
              gradient: VBrand.gradient, shape: BoxShape.circle),
          child: const Icon(Icons.ios_share_rounded, color: VBrand.onPrimary),
        ),
        const SizedBox(width: 12),
        Expanded(
          child:
              Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text('Chia sẻ hành trình của bạn', style: context.tt.titleSmall),
            Text(
                'Chọn chuyến đi đã lưu — quản trị viên duyệt rồi mọi người xem, thả tim và sao chép.',
                style: context.tt.bodySmall),
          ]),
        ),
        Icon(Icons.chevron_right_rounded, color: c.primaryText),
      ]),
    );
  }
}

/// Feed card: cover with price/days, first-day preview, author + reactions.
class TripFeedCard extends StatelessWidget {
  const TripFeedCard({
    super.key,
    required this.entry,
    required this.isOwner,
    required this.onOpen,
    required this.onLike,
    required this.onUse,
    required this.onComments,
    required this.onRate,
    required this.onReport,
    this.using = false,
  });

  final CommunityEntry entry;
  final bool isOwner;
  final VoidCallback onOpen;
  final VoidCallback onLike;
  final VoidCallback? onUse;
  final VoidCallback onComments;
  final VoidCallback onRate;
  final VoidCallback onReport;
  final bool using;

  @override
  Widget build(BuildContext context) {
    final c = context.vc;
    final trip = entry.trip;
    final days = trip.days;
    final cost = trip.totalCost;
    final preview = (days.isEmpty ? <TripStop>[] : days.first.stops)
        .where((s) => s.kind != 'ACCOMMODATION')
        .take(3)
        .toList();
    return VCard(
      padding: EdgeInsets.zero,
      onTap: onOpen,
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        SizedBox(
          height: 180,
          child: Stack(fit: StackFit.expand, children: [
            NetImage(trip.cover, placeholderIcon: Icons.landscape_outlined),
            const DecoratedBox(
                decoration: BoxDecoration(gradient: VBrand.heroScrim)),
            if (entry.averageRating != null)
              Positioned(
                top: 10,
                left: 10,
                child: Container(
                  padding:
                      const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                  decoration: BoxDecoration(
                      color: Colors.black.withValues(alpha: 0.45),
                      borderRadius: BorderRadius.circular(VRadius.pill)),
                  child: RatingPill(
                      rating: entry.averageRating,
                      count: entry.ratingCount,
                      onImage: true),
                ),
              ),
            Positioned(
              top: 6,
              right: 6,
              child: PopupMenuButton<String>(
                tooltip: 'Tùy chọn',
                icon: const Icon(Icons.more_horiz_rounded, color: Colors.white),
                onSelected: (v) => v == 'rate' ? onRate() : onReport(),
                itemBuilder: (_) => [
                  if (!isOwner)
                    const PopupMenuItem(
                        value: 'rate', child: Text('Chấm điểm chuyến đi')),
                  const PopupMenuItem(
                      value: 'report', child: Text('Báo cáo nội dung')),
                ],
              ),
            ),
            Positioned(
              left: 12,
              right: 12,
              bottom: 10,
              child: Wrap(spacing: 6, runSpacing: 6, children: [
                VBadge(
                    cost > 0
                        ? formatVnd(cost)
                        : trip.budgetMinor != null
                            ? '~${formatVnd(trip.budgetMinor!.round())}'
                            : 'Chưa có giá',
                    icon: Icons.payments_outlined,
                    onImage: true),
                VBadge('${trip.dayCount} ngày',
                    icon: Icons.calendar_today_outlined, onImage: true),
              ]),
            ),
          ]),
        ),
        Padding(
          padding: const EdgeInsets.all(VSpace.md),
          child:
              Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text(trip.title,
                maxLines: 2,
                overflow: TextOverflow.ellipsis,
                style: context.tt.titleMedium),
            const SizedBox(height: 4),
            Wrap(spacing: 12, children: [
              _Meta(Icons.place_outlined,
                  trip.destination.isEmpty ? 'Việt Nam' : trip.destination),
              if (trip.travelers != null)
                _Meta(Icons.group_outlined, '${trip.travelers} người'),
            ]),
            if (preview.isNotEmpty) ...[
              const SizedBox(height: 10),
              for (final s in preview)
                Padding(
                  padding: const EdgeInsets.symmetric(vertical: 2),
                  child: Row(children: [
                    Container(
                        width: 7,
                        height: 7,
                        decoration: BoxDecoration(
                            color: c.primaryText, shape: BoxShape.circle)),
                    const SizedBox(width: 8),
                    SizedBox(
                        width: 44,
                        child: Text(s.startTime ?? '—',
                            style: context.tt.labelSmall
                                ?.copyWith(color: c.textMuted))),
                    Expanded(
                        child: Text(s.title,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: context.tt.bodyMedium)),
                  ]),
                ),
              if (days.length > 1)
                Text('… và ${days.length - 1} ngày khác',
                    style:
                        context.tt.bodySmall?.copyWith(color: c.primaryText)),
            ],
            const SizedBox(height: 8),
            Row(children: [
              UserAvatar(
                  name: entry.authorName, url: entry.authorAvatar, size: 28),
              const SizedBox(width: 8),
              Expanded(
                  child: Text(entry.authorName ?? 'Thành viên VivuGo',
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: context.tt.labelLarge)),
              AnimatedHeart(
                  liked: entry.viewerLiked,
                  count: entry.likeCount,
                  onTap: onLike),
              TapScale(
                onTap: onComments,
                child: ConstrainedBox(
                  constraints:
                      const BoxConstraints(minHeight: 44, minWidth: 44),
                  child: Row(
                      mainAxisSize: MainAxisSize.min,
                      mainAxisAlignment: MainAxisAlignment.center,
                      children: [
                        const SizedBox(width: 8),
                        Icon(Icons.chat_bubble_outline_rounded,
                            size: 20, color: c.textMuted),
                        const SizedBox(width: 4),
                        Text('${entry.commentCount}',
                            style: context.tt.labelLarge
                                ?.copyWith(color: c.textMuted)),
                      ]),
                ),
              ),
            ]),
            const SizedBox(height: 4),
            Row(children: [
              Expanded(
                  child: VButton(
                      label: 'Chi tiết',
                      variant: VButtonVariant.outline,
                      compact: true,
                      onPressed: onOpen)),
              const SizedBox(width: 8),
              Expanded(
                child: isOwner
                    ? VButton(
                        label: 'Của bạn',
                        variant: VButtonVariant.secondary,
                        compact: true,
                        onPressed: onOpen)
                    : VButton(
                        label: 'Dùng lịch trình',
                        icon: Icons.copy_rounded,
                        compact: true,
                        loading: using,
                        onPressed: onUse),
              ),
            ]),
          ]),
        ),
      ]),
    );
  }
}

class _Meta extends StatelessWidget {
  const _Meta(this.icon, this.text);
  final IconData icon;
  final String text;

  @override
  Widget build(BuildContext context) =>
      Row(mainAxisSize: MainAxisSize.min, children: [
        Icon(icon, size: 15, color: context.vc.textMuted),
        const SizedBox(width: 4),
        Flexible(
            child: Text(text,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: context.tt.bodySmall)),
      ]);
}
