import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/widgets/widgets.dart';
import 'community_models.dart';
import 'community_repository.dart';
import 'community_sheets.dart';
import 'community_widgets.dart';

Future<T?> _formSheet<T>(BuildContext context, Widget child) =>
    showModalBottomSheet<T>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      showDragHandle: true,
      builder: (ctx) => SingleChildScrollView(
        padding: EdgeInsets.only(bottom: MediaQuery.viewInsetsOf(ctx).bottom),
        child: Padding(
            padding: const EdgeInsets.fromLTRB(
                VSpace.gutter, 0, VSpace.gutter, VSpace.lg),
            child: child),
      ),
    );

class _ReviewTile extends StatelessWidget {
  const _ReviewTile(
      {required this.author,
      required this.rating,
      this.when,
      this.title,
      this.body,
      this.place,
      this.placeSlug,
      this.verified = false});
  final ReviewAuthor author;
  final int rating;
  final DateTime? when;
  final String? title;
  final String? body;
  final String? place;
  final String? placeSlug;
  final bool verified;

  @override
  Widget build(BuildContext context) {
    final c = context.vc;
    return VCard(
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Row(children: [
          UserAvatar(name: author.displayName, url: author.avatarUrl, size: 36),
          const SizedBox(width: 10),
          Expanded(
            child:
                Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(author.displayName ?? 'Khách VivuGo',
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: context.tt.titleSmall),
              Text(timeAgo(when),
                  style: context.tt.labelSmall?.copyWith(color: c.textMuted)),
            ]),
          ),
          StarsRow(value: rating.toDouble()),
        ]),
        if (verified) ...[
          const SizedBox(height: 8),
          const VBadge('Đã lưu trú', icon: Icons.verified_rounded)
        ],
        if (place != null) ...[
          const SizedBox(height: 8),
          GestureDetector(
            onTap: placeSlug == null
                ? null
                : () => context.push('/catalog/$placeSlug'),
            child: Row(mainAxisSize: MainAxisSize.min, children: [
              Icon(Icons.place_rounded, size: 15, color: c.primaryText),
              const SizedBox(width: 4),
              Flexible(
                  child: Text(place!,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: context.tt.labelLarge
                          ?.copyWith(color: c.primaryText))),
            ]),
          ),
        ],
        if (title != null) ...[
          const SizedBox(height: 8),
          Text(title!, style: context.tt.titleSmall)
        ],
        if (body != null) ...[
          const SizedBox(height: 4),
          Text(body!, style: context.tt.bodyMedium)
        ],
      ]),
    );
  }
}

// ───────────────────────── stays ─────────────────────────

class CommunityStaysTab extends ConsumerStatefulWidget {
  const CommunityStaysTab({super.key});

  @override
  ConsumerState<CommunityStaysTab> createState() => _CommunityStaysTabState();
}

class _CommunityStaysTabState extends ConsumerState<CommunityStaysTab>
    with AutomaticKeepAliveClientMixin {
  @override
  bool get wantKeepAlive => true;

  Future<void> _write(ReviewEligibility item) async {
    final done = await _formSheet<bool>(context, _StayReviewForm(item: item));
    if (done == true) {
      ref.invalidate(stayReviewsProvider);
      ref.invalidate(eligibilityProvider);
    }
  }

  @override
  Widget build(BuildContext context) {
    super.build(context);
    final reviews = ref.watch(stayReviewsProvider);
    final viewer = ref.watch(viewerIdProvider);
    final eligibility = ref.watch(eligibilityProvider);
    return RefreshIndicator(
      onRefresh: () async {
        ref.invalidate(stayReviewsProvider);
        ref.invalidate(eligibilityProvider);
        await ref.read(stayReviewsProvider.future).catchError(
            (_) => const StayReviews(items: [], summary: RatingSummary()));
      },
      child: AsyncView<StayReviews>(
        value: reviews,
        onRetry: () => ref.invalidate(stayReviewsProvider),
        loading: const SingleChildScrollView(
            child: Padding(
                padding: EdgeInsets.all(VSpace.gutter),
                child: SkeletonList(
                    count: 3, itemHeight: 120, padding: EdgeInsets.zero))),
        data: (data) => ListView(
          physics: const AlwaysScrollableScrollPhysics(),
          padding: const EdgeInsets.fromLTRB(
              VSpace.gutter, VSpace.sm, VSpace.gutter, VSpace.navClearance),
          children: [
            ScoreSummaryCard(
                avg: data.summary.avg,
                count: data.summary.count,
                distribution: data.summary.distribution,
                noun: 'đánh giá lưu trú'),
            const SizedBox(height: VSpace.md),
            Text('Kỳ lưu trú của bạn', style: context.tt.titleMedium),
            const SizedBox(height: 4),
            Text(
                'Chỉ khách đã hoàn tất kỳ lưu trú qua VivuGo mới đánh giá được.',
                style: context.tt.bodySmall),
            const SizedBox(height: VSpace.xs),
            if (viewer == null)
              VCard(
                onTap: () => requireSignIn(context, ref, '/community?tab=1'),
                child: Row(children: [
                  Icon(Icons.lock_outline_rounded, color: context.vc.textMuted),
                  const SizedBox(width: 10),
                  Expanded(
                      child: Text(
                          'Đăng nhập để xem các kỳ lưu trú bạn có thể đánh giá.',
                          style: context.tt.bodyMedium)),
                ]),
              )
            else
              eligibility.when(
                skipLoadingOnRefresh: true,
                loading: () => const Skeleton(height: 72, radius: VRadius.lg),
                error: (e, _) => ErrorView(
                  error: e,
                  compact: true,
                  onRetry: () => ref.invalidate(eligibilityProvider),
                ),
                data: (eligible) => eligible.isEmpty
                    ? VCard(
                        child: Row(children: [
                          Icon(Icons.bed_outlined, color: context.vc.textMuted),
                          const SizedBox(width: 10),
                          Expanded(
                              child: Text(
                                  'Sau khi trả phòng và đơn chuyển sang “Hoàn thành”, bạn sẽ đánh giá được ở đây.',
                                  style: context.tt.bodyMedium)),
                        ]),
                      )
                    : Column(children: [
                        for (final e in eligible)
                          Padding(
                            padding: const EdgeInsets.only(bottom: 8),
                            child: VCard(
                              child: Row(children: [
                                Expanded(
                                  child: Column(
                                      crossAxisAlignment:
                                          CrossAxisAlignment.start,
                                      children: [
                                        Text(e.accommodationName ?? 'Chỗ ở',
                                            maxLines: 1,
                                            overflow: TextOverflow.ellipsis,
                                            style: context.tt.titleSmall),
                                        Text(
                                            'Mã ${e.bookingCode} · trả phòng ${formatDate(e.checkOutDate)}',
                                            style: context.tt.bodySmall),
                                      ]),
                                ),
                                const SizedBox(width: 8),
                                if (e.canReview || e.existing != null)
                                  VButton(
                                      compact: true,
                                      label: e.existing != null
                                          ? 'Sửa'
                                          : 'Viết đánh giá',
                                      onPressed: () => _write(e))
                                else
                                  VBadge(e.reason == 'OWN_PROPERTY'
                                      ? 'Chỗ ở của bạn'
                                      : 'Đã đánh giá'),
                              ]),
                            ),
                          ),
                      ]),
              ),
            const SizedBox(height: VSpace.md),
            Text('Đánh giá gần đây', style: context.tt.titleLarge),
            const SizedBox(height: VSpace.xs),
            if (data.items.isEmpty)
              const EmptyView(
                icon: Icons.bed_outlined,
                title: 'Chưa có đánh giá lưu trú nào',
                message:
                    'Khi khách hoàn tất kỳ nghỉ và đánh giá được duyệt, chúng sẽ xuất hiện tại đây.',
              )
            else
              for (var i = 0; i < data.items.length; i++)
                Padding(
                  padding: const EdgeInsets.only(bottom: 10),
                  child: _ReviewTile(
                    author: data.items[i].author,
                    rating: data.items[i].rating,
                    when: data.items[i].createdAt,
                    title: data.items[i].title,
                    body: data.items[i].body,
                    place: data.items[i].accommodationName,
                    placeSlug: data.items[i].accommodationSlug,
                    verified: data.items[i].isVerifiedStay,
                  ).staggerIn(i),
                ),
          ],
        ),
      ),
    );
  }
}

class _StayReviewForm extends ConsumerStatefulWidget {
  const _StayReviewForm({required this.item});
  final ReviewEligibility item;

  @override
  ConsumerState<_StayReviewForm> createState() => _StayReviewFormState();
}

class _StayReviewFormState extends ConsumerState<_StayReviewForm> {
  late int _rating = widget.item.existing?.rating ?? 0;
  late final _title =
      TextEditingController(text: widget.item.existing?.title ?? '');
  late final _body =
      TextEditingController(text: widget.item.existing?.body ?? '');
  bool _busy = false;

  @override
  void dispose() {
    _title.dispose();
    _body.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    setState(() => _busy = true);
    final repo = ref.read(communityRepositoryProvider);
    try {
      final ex = widget.item.existing;
      if (ex != null) {
        await repo.updateStayReview(ex.id,
            rating: _rating,
            title: _title.text.trim(),
            body: _body.text.trim());
      } else {
        await repo.createStayReview(
            bookingId: widget.item.bookingId,
            rating: _rating,
            title: _title.text.trim(),
            body: _body.text.trim());
      }
      if (!mounted) return;
      Navigator.of(context).pop(true);
      showSnack(context,
          'Đã gửi đánh giá. Đánh giá sẽ hiển thị sau khi được quản trị viên duyệt.');
    } catch (e) {
      if (mounted) {
        setState(() => _busy = false);
        showSnack(context, errorMessage(e), error: true);
      }
    }
  }

  @override
  Widget build(BuildContext context) => Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(widget.item.accommodationName ?? 'Chỗ ở',
                style: context.tt.titleMedium),
            const SizedBox(height: VSpace.xs),
            StarPicker(
                value: _rating, onChanged: (v) => setState(() => _rating = v)),
            const SizedBox(height: VSpace.xs),
            TextField(
                controller: _title,
                maxLength: 120,
                decoration: const InputDecoration(
                    labelText: 'Tiêu đề (không bắt buộc)')),
            TextField(
              controller: _body,
              minLines: 3,
              maxLines: 6,
              maxLength: 4000,
              decoration: const InputDecoration(
                  labelText: 'Trải nghiệm của bạn',
                  hintText: 'Phòng ốc, vị trí, nhân viên, bữa sáng…'),
            ),
            const SizedBox(height: VSpace.xs),
            VButton(
                label: 'Gửi đánh giá',
                expand: true,
                loading: _busy,
                onPressed: _rating == 0 ? null : _submit),
          ]);
}

// ───────────────────────── site feedback ─────────────────────────

class CommunitySiteTab extends ConsumerStatefulWidget {
  const CommunitySiteTab({super.key});

  @override
  ConsumerState<CommunitySiteTab> createState() => _CommunitySiteTabState();
}

class _CommunitySiteTabState extends ConsumerState<CommunitySiteTab>
    with AutomaticKeepAliveClientMixin {
  @override
  bool get wantKeepAlive => true;

  Future<void> _edit(SiteFeedback? mine) async {
    if (!requireSignIn(context, ref, '/community?tab=2')) return;
    final done =
        await _formSheet<bool>(context, _SiteFeedbackForm(existing: mine));
    if (done == true) {
      ref.invalidate(siteFeedbackProvider);
      ref.invalidate(myFeedbackProvider);
    }
  }

  @override
  Widget build(BuildContext context) {
    super.build(context);
    final list = ref.watch(siteFeedbackProvider);
    final viewer = ref.watch(viewerIdProvider);
    final myFeedback = ref.watch(myFeedbackProvider);
    return RefreshIndicator(
      onRefresh: () async {
        ref.invalidate(siteFeedbackProvider);
        ref.invalidate(myFeedbackProvider);
        await ref.read(siteFeedbackProvider.future).catchError(
            (_) => const SiteFeedbackList(items: [], summary: RatingSummary()));
      },
      child: AsyncView<SiteFeedbackList>(
        value: list,
        onRetry: () => ref.invalidate(siteFeedbackProvider),
        loading: const SingleChildScrollView(
            child: Padding(
                padding: EdgeInsets.all(VSpace.gutter),
                child: SkeletonList(
                    count: 3, itemHeight: 110, padding: EdgeInsets.zero))),
        data: (data) => ListView(
          physics: const AlwaysScrollableScrollPhysics(),
          padding: const EdgeInsets.fromLTRB(
              VSpace.gutter, VSpace.sm, VSpace.gutter, VSpace.navClearance),
          children: [
            ScoreSummaryCard(
                avg: data.summary.avg,
                count: data.summary.count,
                distribution: data.summary.distribution,
                noun: 'đánh giá'),
            const SizedBox(height: VSpace.md),
            if (viewer == null)
              VCard(
                color: context.vc.primarySoft,
                border: false,
                shadow: false,
                child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text('Bạn thấy VivuGo thế nào?',
                          style: context.tt.titleMedium),
                      const SizedBox(height: 4),
                      Text(
                        'Mỗi tài khoản có một đánh giá và có thể sửa bất cứ lúc nào.',
                        style: context.tt.bodySmall,
                      ),
                      const SizedBox(height: VSpace.sm),
                      VButton(
                        label: 'Đăng nhập để đánh giá',
                        icon: Icons.edit_outlined,
                        compact: true,
                        onPressed: () => _edit(null),
                      ),
                    ]),
              )
            else
              myFeedback.when(
                skipLoadingOnRefresh: true,
                loading: () => const Skeleton(height: 112, radius: VRadius.lg),
                error: (e, _) => ErrorView(
                  error: e,
                  compact: true,
                  onRetry: () => ref.invalidate(myFeedbackProvider),
                ),
                data: (mine) => VCard(
                  color: context.vc.primarySoft,
                  border: false,
                  shadow: false,
                  child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text('Bạn thấy VivuGo thế nào?',
                            style: context.tt.titleMedium),
                        const SizedBox(height: 4),
                        Text(
                          mine == null
                              ? 'Mỗi tài khoản có một đánh giá và có thể sửa bất cứ lúc nào.'
                              : 'Đánh giá của bạn: ${mine.rating}/5 — chạm để chỉnh sửa.',
                          style: context.tt.bodySmall,
                        ),
                        if (mine?.status == 'HIDDEN') ...[
                          const SizedBox(height: 6),
                          Text('Đánh giá của bạn đang bị quản trị viên ẩn.',
                              style: context.tt.bodySmall
                                  ?.copyWith(color: VBrand.danger)),
                        ],
                        const SizedBox(height: VSpace.sm),
                        VButton(
                          label: mine == null
                              ? 'Viết đánh giá'
                              : 'Cập nhật đánh giá',
                          icon: Icons.edit_outlined,
                          compact: true,
                          onPressed: () => _edit(mine),
                        ),
                      ]),
                ),
              ),
            const SizedBox(height: VSpace.md),
            Text('Mọi người nói gì', style: context.tt.titleLarge),
            const SizedBox(height: 2),
            Text(
                'Đánh giá từ thành viên đã đăng nhập, không có đánh giá ẩn danh hay đánh giá mẫu.',
                style: context.tt.bodySmall),
            const SizedBox(height: VSpace.xs),
            if (data.items.isEmpty)
              const EmptyView(
                  icon: Icons.forum_outlined,
                  title: 'Chưa có đánh giá nào',
                  message: 'Hãy là người đầu tiên chia sẻ cảm nhận về VivuGo.')
            else
              for (var i = 0; i < data.items.length; i++)
                Padding(
                  padding: const EdgeInsets.only(bottom: 10),
                  child: _ReviewTile(
                    author: data.items[i].author,
                    rating: data.items[i].rating,
                    when: data.items[i].updatedAt,
                    body: data.items[i].body,
                  ).staggerIn(i),
                ),
          ],
        ),
      ),
    );
  }
}

class _SiteFeedbackForm extends ConsumerStatefulWidget {
  const _SiteFeedbackForm({this.existing});
  final SiteFeedback? existing;

  @override
  ConsumerState<_SiteFeedbackForm> createState() => _SiteFeedbackFormState();
}

class _SiteFeedbackFormState extends ConsumerState<_SiteFeedbackForm> {
  late int _rating = widget.existing?.rating ?? 0;
  late final _body = TextEditingController(text: widget.existing?.body ?? '');
  String? _error;
  bool _busy = false;

  @override
  void dispose() {
    _body.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (_rating < 1) {
      setState(() => _error = 'Hãy chọn số sao.');
      return;
    }
    if (_body.text.trim().length < 10) {
      setState(() => _error = 'Hãy viết ít nhất 10 ký tự.');
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await ref
          .read(communityRepositoryProvider)
          .submitFeedback(_rating, _body.text.trim());
      if (!mounted) return;
      Navigator.of(context).pop(true);
      showSnack(
          context,
          widget.existing == null
              ? 'Cảm ơn bạn đã đánh giá VivuGo!'
              : 'Đã cập nhật đánh giá của bạn.');
    } catch (e) {
      if (mounted) {
        setState(() => _busy = false);
        showSnack(context, errorMessage(e), error: true);
      }
    }
  }

  @override
  Widget build(BuildContext context) => Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
                widget.existing == null
                    ? 'Đánh giá VivuGo'
                    : 'Đánh giá của bạn',
                style: context.tt.titleMedium),
            const SizedBox(height: VSpace.xs),
            StarPicker(
                value: _rating, onChanged: (v) => setState(() => _rating = v)),
            const SizedBox(height: VSpace.xs),
            TextField(
              controller: _body,
              minLines: 4,
              maxLines: 8,
              maxLength: 2000,
              decoration: InputDecoration(
                  labelText: 'Cảm nhận',
                  hintText: 'Điều bạn thích, điều cần cải thiện…',
                  errorText: _error,
                  helperText: 'Tối thiểu 10 ký tự'),
            ),
            const SizedBox(height: VSpace.xs),
            VButton(
                label: widget.existing == null
                    ? 'Gửi đánh giá'
                    : 'Cập nhật đánh giá',
                expand: true,
                loading: _busy,
                onPressed: _submit),
          ]);
}
