import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/providers.dart';
import '../../../core/widgets/widgets.dart';
import '../../../data/catalog.dart';
import '../detail_repository.dart';

/// Reviews tab for any catalog item: published VivuGo reviews + summary
/// (`GET /reviews?target_type=&target_id=`) and a "Viết đánh giá" sheet
/// (`POST /reviews`, lands PENDING until moderated). Stays also keep the
/// verified-stay flow from completed bookings. External (Google) ratings are
/// shown separately with their source, never mixed into VivuGo reviews.
class ReviewsSection extends ConsumerWidget {
  const ReviewsSection({super.key, required this.item});
  final CatalogItem item;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final key = (item.type, item.id);
    final reviews = ref.watch(targetReviewsProvider(key));
    final isStay = item.type == CatalogType.accommodation;
    final eligible = isStay
        ? (ref.watch(reviewEligibilityProvider(item.id)).valueOrNull ??
            const <ReviewEligibility>[])
        : const <ReviewEligibility>[];
    final writable = eligible.where((e) => e.canReview).firstOrNull;
    final mine = eligible.where((e) => e.existing != null).firstOrNull;

    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      if (writable != null || mine != null)
        Padding(
          padding: const EdgeInsets.only(bottom: VSpace.md),
          child: VCard(
            shadow: false,
            color: context.vc.primarySoft,
            border: false,
            child: Row(children: [
              Icon(Icons.rate_review_rounded, color: context.vc.primaryText),
              const SizedBox(width: 10),
              Expanded(
                child: Text(
                  writable != null
                      ? 'Bạn đã lưu trú tại đây (${writable.bookingCode}). Chia sẻ cảm nhận nhé!'
                      : 'Bạn đã đánh giá chỗ ở này.',
                  style: context.tt.bodyMedium,
                ),
              ),
              const SizedBox(width: 8),
              VButton(
                label: writable != null ? 'Viết' : 'Sửa',
                compact: true,
                onPressed: () =>
                    _openEligibleEditor(context, ref, writable ?? mine!),
              ),
            ]),
          ),
        )
      else
        Padding(
          padding: const EdgeInsets.only(bottom: VSpace.md),
          child: VButton(
            label: 'Viết đánh giá',
            icon: Icons.rate_review_outlined,
            variant: VButtonVariant.secondary,
            expand: true,
            onPressed: () => _write(context, ref),
          ),
        ),
      AsyncView<StayReviews>(
        value: reviews,
        compactError: true,
        onRetry: () => ref.invalidate(targetReviewsProvider(key)),
        loading: const Column(children: [
          Skeleton(height: 90, radius: VRadius.lg),
          SizedBox(height: VSpace.sm),
          Skeleton(height: 90, radius: VRadius.lg),
        ]),
        data: (r) =>
            Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          if (r.items.isEmpty)
            EmptyView(
              compact: true,
              icon: Icons.reviews_outlined,
              title: 'Chưa có đánh giá',
              message: isStay
                  ? 'Hãy là người đầu tiên chia sẻ cảm nhận về chỗ ở này.'
                  : 'Hãy là người đầu tiên chia sẻ cảm nhận về nơi này.',
            )
          else ...[
            if (r.avg != null)
              _Summary(avg: r.avg!, count: r.count, items: r.items),
            const SizedBox(height: VSpace.md),
            for (final review in r.items)
              Padding(
                  padding: const EdgeInsets.only(bottom: VSpace.sm),
                  child: ReviewCard(review: review)),
          ],
          if (!isStay && item.hasRating) ...[
            const SizedBox(height: VSpace.sm),
            _ExternalRating(item: item),
          ],
        ]),
      ),
    ]);
  }

  /// Sign-in gate (same push/pop contract as favorites), then the sheet.
  Future<void> _write(BuildContext context, WidgetRef ref) async {
    if (!ref.read(sessionProvider).isAuthenticated) {
      final ok = await context.push<bool>(
          '/auth?from=${Uri.encodeComponent('/catalog/${item.slug}')}');
      if (ok != true ||
          !await ref.read(sessionProvider).waitUntilReady() ||
          !context.mounted) {
        return;
      }
    }
    final repo = ref.read(detailRepositoryProvider);
    final saved = await showReviewSheet(
      context,
      heading: 'Viết đánh giá',
      submit: (rating, title, body) => repo.createForTarget(item.type, item.id,
          rating: rating, title: title, body: body),
    );
    if (saved != null) {
      ref.invalidate(targetReviewsProvider((item.type, item.id)));
      ref.invalidate(myReviewsProvider);
    }
  }

  Future<void> _openEligibleEditor(
      BuildContext context, WidgetRef ref, ReviewEligibility e) async {
    final repo = ref.read(detailRepositoryProvider);
    final existing = e.existing;
    final saved = await showReviewSheet(
      context,
      heading: existing != null ? 'Sửa đánh giá' : 'Viết đánh giá',
      initial: existing,
      submit: (rating, title, body) => existing != null
          ? repo.update(existing.id, rating: rating, title: title, body: body)
          : repo.create(
              bookingId: e.bookingId, rating: rating, title: title, body: body),
    );
    if (saved != null) {
      ref.invalidate(targetReviewsProvider((item.type, item.id)));
      ref.invalidate(reviewEligibilityProvider(item.id));
      ref.invalidate(myReviewsProvider);
    }
  }
}

class _Summary extends StatelessWidget {
  const _Summary({required this.avg, required this.count, required this.items});
  final double avg;
  final int count;
  final List<StayReview> items;

  @override
  Widget build(BuildContext context) {
    final c = context.vc;
    final total = items.length;
    return VCard(
      shadow: false,
      child: Row(children: [
        Column(children: [
          Text(formatRating(avg),
              style: context.tt.headlineSmall
                  ?.copyWith(fontSize: 34, color: c.primaryText)),
          _Stars(rating: avg.round(), size: 14),
          const SizedBox(height: 2),
          Text('$count đánh giá', style: context.tt.bodySmall),
        ]),
        const SizedBox(width: VSpace.lg),
        Expanded(
          child: Column(children: [
            for (var star = 5; star >= 1; star--)
              Padding(
                padding: const EdgeInsets.symmetric(vertical: 2),
                child: Row(children: [
                  SizedBox(
                      width: 14,
                      child: Text('$star', style: context.tt.labelSmall)),
                  const Icon(Icons.star_rounded, size: 12, color: VBrand.star),
                  const SizedBox(width: 6),
                  Expanded(
                    child: ClipRRect(
                      borderRadius: BorderRadius.circular(4),
                      child: LinearProgressIndicator(
                        minHeight: 6,
                        value: total == 0
                            ? 0
                            : items.where((r) => r.rating == star).length /
                                total,
                        backgroundColor: c.surface2,
                        color: VBrand.primary,
                      ),
                    ),
                  ),
                ]),
              ),
          ]),
        ),
      ]),
    );
  }
}

class _Stars extends StatelessWidget {
  const _Stars({required this.rating, this.size = 16});
  final int rating;
  final double size;

  @override
  Widget build(BuildContext context) =>
      Row(mainAxisSize: MainAxisSize.min, children: [
        for (var i = 1; i <= 5; i++)
          Icon(i <= rating ? Icons.star_rounded : Icons.star_outline_rounded,
              size: size, color: VBrand.star),
      ]);
}

class ReviewCard extends StatelessWidget {
  const ReviewCard({super.key, required this.review});
  final StayReview review;

  @override
  Widget build(BuildContext context) {
    final c = context.vc;
    final name = review.authorName ?? 'Khách VivuGo';
    return VCard(
      shadow: false,
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Row(children: [
          CircleAvatar(
            radius: 18,
            backgroundColor: c.primarySoft,
            foregroundImage: review.authorAvatar == null
                ? null
                : NetworkImage(review.authorAvatar!),
            onForegroundImageError:
                review.authorAvatar == null ? null : (_, __) {},
            child: Text(name.characters.first.toUpperCase(),
                style: TextStyle(
                    color: c.primaryText, fontWeight: FontWeight.w800)),
          ),
          const SizedBox(width: 10),
          Expanded(
            child:
                Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(name,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: context.tt.titleSmall),
              Row(children: [
                _Stars(rating: review.rating, size: 13),
                const SizedBox(width: 6),
                Flexible(
                    child: Text(timeAgo(review.createdAt),
                        maxLines: 1, style: context.tt.bodySmall)),
              ]),
            ]),
          ),
          if (review.verifiedStay)
            const VBadge('Đã lưu trú', icon: Icons.verified_rounded),
        ]),
        if (review.title != null) ...[
          const SizedBox(height: VSpace.sm),
          Text(review.title!, style: context.tt.titleSmall),
        ],
        if (review.body != null) ...[
          const SizedBox(height: 4),
          Text(review.body!, style: context.tt.bodyMedium),
        ],
      ]),
    );
  }
}

class _ExternalRating extends StatelessWidget {
  const _ExternalRating({required this.item});
  final CatalogItem item;

  @override
  Widget build(BuildContext context) {
    if (!item.hasRating) {
      return const EmptyView(
        compact: true,
        icon: Icons.reviews_outlined,
        title: 'Chưa có đánh giá',
        message: 'VivuGo chưa có đánh giá cho địa điểm này.',
      );
    }
    final c = context.vc;
    return VCard(
      shadow: false,
      child: Row(children: [
        Text(formatRating(item.rating),
            style: context.tt.headlineSmall
                ?.copyWith(fontSize: 34, color: c.primaryText)),
        const SizedBox(width: VSpace.md),
        Expanded(
          child:
              Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            _Stars(rating: item.rating!.round()),
            const SizedBox(height: 4),
            Text(
              [
                if ((item.reviewCount ?? 0) > 0) '${item.reviewCount} đánh giá',
                if (item.sourceLabel != null) 'trên ${item.sourceLabel}',
              ].join(' '),
              style: context.tt.bodySmall,
            ),
            Text('Điểm từ nguồn bên ngoài, chưa có đánh giá trong VivuGo.',
                style: context.tt.bodySmall),
          ]),
        ),
      ]),
    );
  }
}

/// Opens the review sheet; resolves to the saved review (null when dismissed).
Future<StayReview?> showReviewSheet(
  BuildContext context, {
  required String heading,
  required Future<StayReview> Function(int rating, String title, String body)
      submit,
  StayReview? initial,
}) =>
    showModalBottomSheet<StayReview>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      showDragHandle: true,
      builder: (_) =>
          ReviewSheet(heading: heading, submit: submit, initial: initial),
    );

/// Stars + title + body. Keyboard-safe; maps 409/403/404 to friendly messages.
class ReviewSheet extends StatefulWidget {
  const ReviewSheet(
      {super.key, required this.heading, required this.submit, this.initial});
  final String heading;
  final StayReview? initial;
  final Future<StayReview> Function(int rating, String title, String body)
      submit;

  @override
  State<ReviewSheet> createState() => _ReviewSheetState();
}

class _ReviewSheetState extends State<ReviewSheet> {
  late int _rating = widget.initial?.rating ?? 0;
  late final _title = TextEditingController(text: widget.initial?.title ?? '');
  late final _body = TextEditingController(text: widget.initial?.body ?? '');
  bool _busy = false;
  String? _error;

  @override
  void dispose() {
    _title.dispose();
    _body.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    if (_rating < 1) {
      setState(() => _error = 'Hãy chọn số sao trước khi gửi.');
      return;
    }
    FocusScope.of(context).unfocus();
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final saved =
          await widget.submit(_rating, _title.text.trim(), _body.text.trim());
      if (!mounted) return;
      final messenger = ScaffoldMessenger.maybeOf(context);
      final pending = saved.status == 'PENDING';
      Navigator.pop(context, saved);
      messenger?.showSnackBar(SnackBar(
          content: Text(pending
              ? 'Đã gửi đánh giá, đang chờ duyệt.'
              : 'Cảm ơn bạn đã đánh giá!')));
    } catch (e) {
      if (mounted) setState(() => _error = reviewErrorText(e));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => Padding(
        padding: EdgeInsets.fromLTRB(VSpace.gutter, 0, VSpace.gutter,
            VSpace.lg + MediaQuery.viewInsetsOf(context).bottom),
        child: SingleChildScrollView(
          child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(widget.heading, style: context.tt.titleLarge),
                const SizedBox(height: 4),
                Text('Đánh giá sẽ hiển thị sau khi được VivuGo duyệt.',
                    style: context.tt.bodySmall),
                const SizedBox(height: VSpace.md),
                Center(
                  child: Row(mainAxisSize: MainAxisSize.min, children: [
                    for (var i = 1; i <= 5; i++)
                      IconButton(
                        iconSize: 36,
                        tooltip: '$i sao',
                        onPressed: () => setState(() {
                          _rating = i;
                          _error = null;
                        }),
                        icon: Icon(
                            i <= _rating
                                ? Icons.star_rounded
                                : Icons.star_outline_rounded,
                            color: VBrand.star),
                      ),
                  ]),
                ),
                const SizedBox(height: VSpace.sm),
                TextField(
                  controller: _title,
                  maxLength: 120,
                  textInputAction: TextInputAction.next,
                  decoration:
                      const InputDecoration(labelText: 'Tiêu đề (tuỳ chọn)'),
                ),
                const SizedBox(height: VSpace.xs),
                TextField(
                  controller: _body,
                  maxLines: 4,
                  maxLength: 2000,
                  decoration: const InputDecoration(
                      labelText: 'Cảm nhận của bạn', alignLabelWithHint: true),
                ),
                if (_error != null) ...[
                  const SizedBox(height: VSpace.xs),
                  Text(_error!,
                      style:
                          context.tt.bodySmall?.copyWith(color: VBrand.danger)),
                ],
                const SizedBox(height: VSpace.sm),
                VButton(
                    label: 'Gửi đánh giá',
                    icon: Icons.send_rounded,
                    expand: true,
                    loading: _busy,
                    onPressed: _save),
              ]),
        ),
      );
}
