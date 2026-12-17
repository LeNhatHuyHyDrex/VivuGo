import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/widgets/widgets.dart';
import 'community_models.dart';
import 'community_repository.dart';
import 'community_widgets.dart';

/// Sends guests to sign-in and returns false; true when signed in.
bool requireSignIn(BuildContext context, WidgetRef ref, String from) {
  if (ref.read(viewerIdProvider) != null) return true;
  context.push('/auth?from=${Uri.encodeComponent(from)}');
  return false;
}

Future<T?> _sheet<T>(BuildContext context, WidgetBuilder builder) =>
    showModalBottomSheet<T>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      showDragHandle: true,
      builder: builder,
    );

Widget _keyboardSafe(BuildContext context, Widget child) => Padding(
    padding: EdgeInsets.only(bottom: MediaQuery.viewInsetsOf(context).bottom),
    child: child);

// ───────────────────────── comments ─────────────────────────

Future<void> showCommentsSheet(BuildContext context,
    {required String tripId,
    required ValueChanged<int> onCountChanged,
    required int initialCount}) {
  return _sheet<void>(
    context,
    (_) => DraggableScrollableSheet(
      expand: false,
      initialChildSize: 0.8,
      minChildSize: 0.5,
      maxChildSize: 0.95,
      builder: (_, scroll) => CommentsPanel(
          tripId: tripId,
          scrollController: scroll,
          initialCount: initialCount,
          onCountChanged: onCountChanged),
    ),
  );
}

/// Comment list + composer. Used inside a sheet (pass [scrollController]) or
/// inline ([shrinkWrap]).
class CommentsPanel extends ConsumerStatefulWidget {
  const CommentsPanel(
      {super.key,
      required this.tripId,
      this.scrollController,
      this.onCountChanged,
      this.initialCount = 0,
      this.shrinkWrap = false});
  final String tripId;
  final ScrollController? scrollController;
  final ValueChanged<int>? onCountChanged;
  final int initialCount;
  final bool shrinkWrap;

  @override
  ConsumerState<CommentsPanel> createState() => _CommentsPanelState();
}

class _CommentsPanelState extends ConsumerState<CommentsPanel> {
  final _text = TextEditingController();
  List<CommunityComment>? _comments;
  Object? _error;
  bool _sending = false;

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _text.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    setState(() => _error = null);
    try {
      final list = await ref
          .read(communityRepositoryProvider)
          .comments(widget.tripId, ref.read(viewerIdProvider));
      if (mounted) setState(() => _comments = list);
    } catch (e) {
      if (mounted) setState(() => _error = e);
    }
  }

  Future<void> _send() async {
    if (!requireSignIn(context, ref, '/community/${widget.tripId}')) return;
    final body = _text.text.trim();
    if (body.isEmpty) return;
    setState(() => _sending = true);
    try {
      final created = await ref
          .read(communityRepositoryProvider)
          .addComment(widget.tripId, body);
      if (!mounted) return;
      setState(() {
        _comments = [...?_comments, created];
        _text.clear();
      });
      widget.onCountChanged?.call(_comments!.length);
    } catch (e) {
      if (mounted) showSnack(context, errorMessage(e), error: true);
    } finally {
      if (mounted) setState(() => _sending = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final c = context.vc;
    final list = _comments;
    final Widget body;
    if (_error != null) {
      body = ErrorView(error: _error!, onRetry: _load, compact: true);
    } else if (list == null) {
      body = const Padding(
          padding: EdgeInsets.all(VSpace.lg),
          child: Center(child: CircularProgressIndicator()));
    } else if (list.isEmpty) {
      body = const EmptyView(
          icon: Icons.chat_bubble_outline_rounded,
          title: 'Chưa có bình luận',
          message: 'Hãy là người đầu tiên bình luận.',
          compact: true);
    } else {
      body = Column(children: [
        for (final cm in list)
          Padding(
            padding: const EdgeInsets.symmetric(vertical: 6),
            child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
              UserAvatar(name: cm.authorName, url: cm.authorAvatar),
              const SizedBox(width: 10),
              Expanded(
                child: Container(
                  padding: const EdgeInsets.all(10),
                  decoration: BoxDecoration(
                      color: c.surface2,
                      borderRadius: BorderRadius.circular(VRadius.md)),
                  child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(children: [
                          Flexible(
                              child: Text(cm.authorName ?? 'Thành viên',
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                  style: context.tt.labelLarge)),
                          const SizedBox(width: 8),
                          Text(timeAgo(cm.createdAt),
                              style: context.tt.labelSmall
                                  ?.copyWith(color: c.textMuted)),
                        ]),
                        const SizedBox(height: 2),
                        Text(cm.body, style: context.tt.bodyMedium),
                      ]),
                ),
              ),
            ]),
          ),
      ]);
    }

    final bottomPad = widget.shrinkWrap ||
            MediaQuery.viewInsetsOf(context).bottom > 0
        ? 12.0
        : 12.0 + MediaQuery.paddingOf(context).bottom;
    final composer = Padding(
      padding: EdgeInsets.fromLTRB(VSpace.gutter, 8, VSpace.gutter, bottomPad),
      child: Row(crossAxisAlignment: CrossAxisAlignment.end, children: [
        Expanded(
          child: TextField(
            controller: _text,
            minLines: 1,
            maxLines: 4,
            maxLength: 2000,
            textCapitalization: TextCapitalization.sentences,
            onTap: () {
              if (ref.read(viewerIdProvider) == null) {
                requireSignIn(context, ref, '/community/${widget.tripId}');
              }
            },
            onChanged: (_) => setState(() {}),
            decoration: InputDecoration(
              hintText: ref.watch(viewerIdProvider) == null
                  ? 'Đăng nhập để bình luận'
                  : 'Viết bình luận…',
              counterText: '',
              filled: true,
              fillColor: c.surface2,
            ),
          ),
        ),
        const SizedBox(width: 8),
        VIconButton(
            icon: Icons.send_rounded,
            tooltip: 'Gửi bình luận',
            onPressed: _sending || _text.text.trim().isEmpty ? null : _send),
      ]),
    );

    if (widget.shrinkWrap) {
      return Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [body, composer]);
    }
    return _keyboardSafe(
      context,
      Column(children: [
        Padding(
          padding: const EdgeInsets.symmetric(horizontal: VSpace.gutter),
          child: Align(
              alignment: Alignment.centerLeft,
              child: Text('Bình luận (${list?.length ?? widget.initialCount})',
                  style: context.tt.titleMedium)),
        ),
        Expanded(
          child: ListView(
              controller: widget.scrollController,
              padding: const EdgeInsets.symmetric(
                  horizontal: VSpace.gutter, vertical: 8),
              children: [body]),
        ),
        composer,
      ]),
    );
  }
}

// ───────────────────────── rate ─────────────────────────

/// Returns the updated entry, or null when cancelled.
Future<CommunityEntry?> showRateSheet(
    BuildContext context, CommunityEntry entry) {
  return _sheet<CommunityEntry>(
    context,
    (ctx) => _keyboardSafe(
      ctx,
      Padding(
          padding: const EdgeInsets.fromLTRB(
              VSpace.gutter, 0, VSpace.gutter, VSpace.lg),
          child: _RateBody(entry: entry)),
    ),
  );
}

class _RateBody extends ConsumerStatefulWidget {
  const _RateBody({required this.entry});
  final CommunityEntry entry;

  @override
  ConsumerState<_RateBody> createState() => _RateBodyState();
}

class _RateBodyState extends ConsumerState<_RateBody> {
  late int _score = widget.entry.viewerRating ?? 0;
  bool _busy = false;

  Future<void> _submit() async {
    setState(() => _busy = true);
    try {
      final updated = await ref
          .read(communityRepositoryProvider)
          .rate(widget.entry.trip.id, _score);
      if (mounted) Navigator.of(context).pop(updated);
    } catch (e) {
      if (mounted) {
        setState(() => _busy = false);
        showSnack(context, errorMessage(e), error: true);
      }
    }
  }

  @override
  Widget build(BuildContext context) =>
      Column(mainAxisSize: MainAxisSize.min, children: [
        Text('Chấm điểm chuyến đi', style: context.tt.titleMedium),
        const SizedBox(height: 4),
        Text(
            widget.entry.viewerRating != null
                ? 'Bạn đã chấm ${widget.entry.viewerRating} sao — chọn lại để đổi.'
                : 'Lịch trình có hữu ích với bạn không?',
            textAlign: TextAlign.center,
            style: context.tt.bodySmall),
        const SizedBox(height: VSpace.md),
        StarPicker(value: _score, onChanged: (v) => setState(() => _score = v)),
        const SizedBox(height: VSpace.md),
        VButton(
            label: 'Gửi đánh giá',
            expand: true,
            loading: _busy,
            onPressed: _score == 0 ? null : _submit),
      ]);
}

// ───────────────────────── report ─────────────────────────

Future<void> showReportSheet(BuildContext context, {required String tripId}) {
  return _sheet<void>(
      context, (ctx) => _keyboardSafe(ctx, _ReportBody(tripId: tripId)));
}

class _ReportBody extends ConsumerStatefulWidget {
  const _ReportBody({required this.tripId});
  final String tripId;

  @override
  ConsumerState<_ReportBody> createState() => _ReportBodyState();
}

class _ReportBodyState extends ConsumerState<_ReportBody> {
  final _reason = TextEditingController();
  String? _error;
  bool _busy = false;

  @override
  void dispose() {
    _reason.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (_reason.text.trim().length < 10) {
      setState(() => _error = 'Hãy mô tả lý do ít nhất 10 ký tự.');
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await ref
          .read(communityRepositoryProvider)
          .reportTrip(widget.tripId, _reason.text.trim());
      if (!mounted) return;
      Navigator.of(context).pop();
      showSnack(context, 'Đã gửi báo cáo tới quản trị viên. Cảm ơn bạn!');
    } catch (e) {
      if (mounted) {
        setState(() => _busy = false);
        showSnack(context, errorMessage(e), error: true);
      }
    }
  }

  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.fromLTRB(
            VSpace.gutter, 0, VSpace.gutter, VSpace.lg),
        child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text('Báo cáo nội dung', style: context.tt.titleMedium),
              const SizedBox(height: VSpace.sm),
              TextField(
                controller: _reason,
                minLines: 3,
                maxLines: 5,
                maxLength: 500,
                decoration: InputDecoration(
                    hintText: 'Vì sao chuyến đi này không phù hợp?',
                    errorText: _error),
              ),
              const SizedBox(height: VSpace.xs),
              VButton(
                  label: 'Gửi báo cáo',
                  expand: true,
                  loading: _busy,
                  onPressed: _submit),
            ]),
      );
}

// ───────────────────────── share my trips ─────────────────────────

Future<void> showShareTripsSheet(BuildContext context) {
  return _sheet<void>(
    context,
    (_) => DraggableScrollableSheet(
      expand: false,
      initialChildSize: 0.7,
      minChildSize: 0.4,
      maxChildSize: 0.95,
      builder: (_, scroll) => ShareTripsPanel(scrollController: scroll),
    ),
  );
}

/// The viewer's saved trips with their moderation state and a share action.
class ShareTripsPanel extends ConsumerStatefulWidget {
  const ShareTripsPanel({super.key, this.scrollController});
  final ScrollController? scrollController;

  @override
  ConsumerState<ShareTripsPanel> createState() => _ShareTripsPanelState();
}

class _ShareTripsPanelState extends ConsumerState<ShareTripsPanel> {
  String? _sharing;

  static (String, Color)? _moderation(SharedTrip t) {
    if (t.visibility == 'PRIVATE') return null;
    return switch (t.moderation) {
      'APPROVED' => ('Đang hiển thị', VBrand.success),
      'PENDING' => ('Chờ duyệt', VBrand.warning),
      'REJECTED' => ('Bị từ chối', VBrand.danger),
      'HIDDEN' => ('Bị ẩn', VBrand.danger),
      _ => null,
    };
  }

  Future<void> _share(SharedTrip t) async {
    setState(() => _sharing = t.id);
    try {
      await ref.read(communityRepositoryProvider).publish(t.id);
      ref.invalidate(myShareableTripsProvider);
      ref.invalidate(communityFeedProvider);
      if (mounted) {
        showSnack(context,
            'Đã gửi chuyến đi. Sau khi quản trị viên duyệt, chuyến đi sẽ xuất hiện trên cộng đồng.');
      }
    } catch (e) {
      if (mounted) showSnack(context, errorMessage(e), error: true);
    } finally {
      if (mounted) setState(() => _sharing = null);
    }
  }

  @override
  Widget build(BuildContext context) {
    final trips = ref.watch(myShareableTripsProvider);
    return AsyncView<List<SharedTrip>>(
      value: trips,
      onRetry: () => ref.invalidate(myShareableTripsProvider),
      loading: const Padding(
          padding: EdgeInsets.all(VSpace.gutter),
          child: SkeletonList(count: 3, itemHeight: 76)),
      data: (list) {
        if (list.isEmpty) {
          return EmptyView(
            icon: Icons.luggage_outlined,
            title: 'Bạn chưa có chuyến đi đã lưu',
            message: 'Lên lịch trình với AI rồi quay lại để chia sẻ.',
            actionLabel: 'Lên lịch trình với AI',
            onAction: () {
              Navigator.of(context).pop();
              context.push('/planner');
            },
          );
        }
        return ListView.separated(
          controller: widget.scrollController,
          padding: const EdgeInsets.fromLTRB(
              VSpace.gutter, 0, VSpace.gutter, VSpace.xl),
          itemCount: list.length + 1,
          separatorBuilder: (_, __) => const SizedBox(height: VSpace.xs),
          itemBuilder: (context, i) {
            if (i == 0) {
              return Padding(
                padding: const EdgeInsets.only(bottom: 4),
                child: Text(
                    'Chọn chuyến đi để chia sẻ. Quản trị viên sẽ kiểm duyệt trước khi hiển thị.',
                    style: context.tt.bodySmall),
              );
            }
            final t = list[i - 1];
            final status = _moderation(t);
            final canShare =
                t.visibility == 'PRIVATE' || t.moderation == 'REJECTED';
            return VCard(
              padding: const EdgeInsets.all(10),
              shadow: false,
              child: Row(children: [
                SizedBox(
                    width: 56,
                    height: 56,
                    child: NetImage(t.cover,
                        radius: VRadius.sm, showPlaceholderLabel: false)),
                const SizedBox(width: 10),
                Expanded(
                  child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(t.title,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: context.tt.titleSmall),
                        Text(
                            '${t.destination.isEmpty ? 'Việt Nam' : t.destination} · ${t.dayCount} ngày',
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: context.tt.bodySmall),
                        if (status != null) ...[
                          const SizedBox(height: 4),
                          VBadge(status.$1,
                              color: status.$2,
                              background: status.$2.withValues(alpha: 0.15))
                        ],
                      ]),
                ),
                if (canShare)
                  VButton(
                    compact: true,
                    label: t.moderation == 'REJECTED' ? 'Gửi lại' : 'Chia sẻ',
                    loading: _sharing == t.id,
                    onPressed: _sharing == null ? () => _share(t) : null,
                  ),
              ]),
            );
          },
        );
      },
    );
  }
}
