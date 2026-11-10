import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/providers.dart';
import '../../core/widgets/widgets.dart';
import '../community/community_widgets.dart';
import 'news_models.dart';
import 'news_repository.dart';
import 'news_widgets.dart';

/// "Bài của tôi": the viewer's submissions with moderation status.
class NewsMineScreen extends ConsumerWidget {
  const NewsMineScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final signedIn =
        ref.watch(sessionProvider.select((s) => s.isAuthenticated));
    return Scaffold(
      appBar: const VAppBar(title: 'Bài của tôi'),
      floatingActionButton: signedIn
          ? FloatingActionButton.extended(
              onPressed: () async {
                await context.push('/news/compose');
                ref.invalidate(myNewsProvider);
              },
              backgroundColor: VBrand.primary,
              foregroundColor: VBrand.onPrimary,
              icon: const Icon(Icons.edit_rounded),
              label: const Text('Viết bài'),
            )
          : null,
      body: !signedIn
          ? const SignInRequired(
              message: 'Đăng nhập để xem bài viết của bạn.', from: '/news')
          : RefreshIndicator(
              onRefresh: () async {
                ref.invalidate(myNewsProvider);
                await ref
                    .read(myNewsProvider.future)
                    .catchError((_) => <NewsItem>[]);
              },
              child: AsyncView<List<NewsItem>>(
                value: ref.watch(myNewsProvider),
                onRetry: () => ref.invalidate(myNewsProvider),
                loading: const SingleChildScrollView(
                    child: Padding(
                        padding: EdgeInsets.all(VSpace.gutter),
                        child: NewsListSkeleton(count: 3))),
                data: (posts) {
                  if (posts.isEmpty) {
                    return ListView(children: const [
                      SizedBox(height: 80),
                      EmptyView(
                        icon: Icons.edit_note_rounded,
                        title: 'Bạn chưa có bài viết nào',
                        message:
                            'Chia sẻ kinh nghiệm du lịch của bạn với cộng đồng.',
                      ),
                    ]);
                  }
                  return ListView.separated(
                    physics: const AlwaysScrollableScrollPhysics(),
                    padding: const EdgeInsets.fromLTRB(
                        VSpace.gutter, VSpace.sm, VSpace.gutter, 96),
                    itemCount: posts.length,
                    separatorBuilder: (_, __) =>
                        const SizedBox(height: VSpace.sm),
                    itemBuilder: (_, i) => _MinePost(
                            post: posts[i],
                            onChanged: () => ref.invalidate(myNewsProvider))
                        .staggerIn(i),
                  );
                },
              ),
            ),
    );
  }
}

class _MinePost extends StatelessWidget {
  const _MinePost({required this.post, required this.onChanged});
  final NewsItem post;
  final VoidCallback onChanged;

  @override
  Widget build(BuildContext context) {
    final c = context.vc;
    final canEdit =
        const {'PENDING', 'REJECTED', 'PUBLISHED'}.contains(post.status);
    return VCard(
      onTap: post.isPublished ? () => context.push('/news/${post.id}') : null,
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Row(children: [
          NewsStatusPill(post.status),
          const Spacer(),
          if (post.createdAt != null)
            Text(timeAgo(post.createdAt),
                style: context.tt.labelSmall?.copyWith(color: c.textMuted)),
        ]),
        const SizedBox(height: 8),
        Text(post.title,
            maxLines: 2,
            overflow: TextOverflow.ellipsis,
            style: context.tt.titleSmall),
        if (post.status == 'REJECTED' &&
            (post.moderationNote?.isNotEmpty ?? false)) ...[
          const SizedBox(height: 8),
          Container(
            width: double.infinity,
            padding: const EdgeInsets.all(10),
            decoration: BoxDecoration(
                color: VBrand.danger.withValues(alpha: 0.1),
                borderRadius: BorderRadius.circular(VRadius.sm)),
            child: Text('Lý do từ chối: ${post.moderationNote}',
                style: context.tt.bodySmall?.copyWith(color: VBrand.danger)),
          ),
        ],
        if (post.isPublished) ...[
          const SizedBox(height: 6),
          Text('${post.viewCount} lượt xem · ${post.likeCount} lượt thích',
              style: context.tt.bodySmall),
        ],
        if (canEdit) ...[
          const SizedBox(height: 8),
          Align(
            alignment: Alignment.centerRight,
            child: VButton(
              compact: true,
              variant: VButtonVariant.secondary,
              icon: Icons.edit_outlined,
              label: post.status == 'REJECTED' ? 'Sửa và gửi lại' : 'Chỉnh sửa',
              onPressed: () async {
                await context.push('/news/compose?edit=${post.id}');
                onChanged();
              },
            ),
          ),
        ],
      ]),
    );
  }
}
