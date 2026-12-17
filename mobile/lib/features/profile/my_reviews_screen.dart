import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/providers.dart';
import '../../core/widgets/widgets.dart';
import '../detail/detail_repository.dart';

/// "Đánh giá của tôi": every review the caller wrote with its moderation
/// status: places, stays, restaurants, the site and shared trips. New reviews stay PENDING until VivuGo approves.
class MyReviewsScreen extends ConsumerWidget {
  const MyReviewsScreen({super.key});

  static (String, Color) statusOf(String status) => switch (status) {
        'PENDING' => ('Đang chờ duyệt', VBrand.warning),
        'PUBLISHED' => ('Đã đăng', VBrand.success),
        'HIDDEN' => ('Đã ẩn', const Color(0xFF94A3B8)),
        'REMOVED' => ('Đã gỡ', VBrand.danger),
        _ => ('Không rõ', const Color(0xFF94A3B8)),
      };

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final signedIn =
        ref.watch(sessionProvider.select((s) => s.isAuthenticated));
    if (!signedIn) {
      return const Scaffold(
        appBar: VAppBar(title: 'Đánh giá của tôi'),
        body: SignInRequired(
            message: 'Đăng nhập để xem các đánh giá bạn đã viết.',
            from: '/reviews/mine'),
      );
    }
    final reviews = ref.watch(myReviewsProvider);
    return Scaffold(
      appBar: const VAppBar(title: 'Đánh giá của tôi'),
      body: AsyncView<List<MyReview>>(
        value: reviews,
        onRetry: () => ref.invalidate(myReviewsProvider),
        loading: const SkeletonList(count: 4, itemHeight: 110),
        data: (list) {
          if (list.isEmpty) {
            return EmptyView(
              icon: Icons.rate_review_outlined,
              title: 'Bạn chưa viết đánh giá nào',
              message:
                  'Mở một địa điểm, quán ăn hoặc chỗ ở rồi chọn tab Đánh giá để chia sẻ cảm nhận.',
              actionLabel: 'Khám phá ngay',
              onAction: () => context.go('/explore'),
            );
          }
          return RefreshIndicator(
            onRefresh: () async {
              ref.invalidate(myReviewsProvider);
              await ref.read(myReviewsProvider.future);
            },
            child: ListView.separated(
              physics: const AlwaysScrollableScrollPhysics(),
              padding: const EdgeInsets.fromLTRB(
                  VSpace.gutter, VSpace.xs, VSpace.gutter, VSpace.xxl),
              itemCount: list.length,
              separatorBuilder: (_, __) => const SizedBox(height: VSpace.sm),
              itemBuilder: (context, i) => _MyReviewCard(entry: list[i]),
            ),
          );
        },
      ),
    );
  }
}

class _MyReviewCard extends StatelessWidget {
  const _MyReviewCard({required this.entry});
  final MyReview entry;

  @override
  Widget build(BuildContext context) {
    final r = entry.review;
    final target = entry.target;
    final (label, color) = MyReviewsScreen.statusOf(r.status);
    final slug = target?.slug;
    final route = target?.route ??
        (slug == null || slug.isEmpty ? null : '/catalog/$slug');
    return VCard(
      shadow: false,
      onTap: route == null ? null : () => context.push(route),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Row(children: [
          Expanded(
            child: Text(target?.name ?? 'Mục đã bị gỡ',
                maxLines: 2,
                overflow: TextOverflow.ellipsis,
                style: context.tt.titleSmall),
          ),
          const SizedBox(width: 8),
          VBadge(label,
              color: color,
              background: color.withValues(alpha: context.isDark ? 0.2 : 0.12)),
        ]),
        const SizedBox(height: 4),
        Row(children: [
          for (var i = 1; i <= 5; i++)
            Icon(
                i <= r.rating ? Icons.star_rounded : Icons.star_outline_rounded,
                size: 16,
                color: VBrand.star),
          const SizedBox(width: 8),
          Text(timeAgo(r.createdAt), style: context.tt.bodySmall),
        ]),
        if (r.title != null) ...[
          const SizedBox(height: 6),
          Text(r.title!, style: context.tt.titleSmall),
        ],
        if (r.body != null) ...[
          const SizedBox(height: 2),
          Text(r.body!,
              maxLines: 4,
              overflow: TextOverflow.ellipsis,
              style: context.tt.bodyMedium),
        ],
        if (r.status == 'PENDING') ...[
          const SizedBox(height: 6),
          Text('Đánh giá sẽ hiển thị công khai sau khi được duyệt.',
              style: context.tt.bodySmall),
        ],
      ]),
    );
  }
}
