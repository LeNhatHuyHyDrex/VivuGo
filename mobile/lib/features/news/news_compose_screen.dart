import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:image_picker/image_picker.dart';

import '../../core/api/api_client.dart';
import '../../core/providers.dart';
import '../../core/widgets/widgets.dart';
import '../profile/profile_repository.dart';
import 'news_models.dart';
import 'news_repository.dart';

const _maxTrips = 5;

/// Write or edit a post. Mirrors the web editor: title, category,
/// destination, cover image URL, plain-text content, attached trips.
/// Posts go to moderation (PENDING) before they are published.
class NewsComposeScreen extends ConsumerStatefulWidget {
  const NewsComposeScreen({super.key, this.editId});
  final String? editId;

  @override
  ConsumerState<NewsComposeScreen> createState() => _NewsComposeScreenState();
}

class _NewsComposeScreenState extends ConsumerState<NewsComposeScreen> {
  final _form = GlobalKey<FormState>();
  final _title = TextEditingController();
  final _excerpt = TextEditingController();
  final _destination = TextEditingController();
  final _image = TextEditingController();
  bool _uploadingCover = false;
  final _content = TextEditingController();
  String _category = newsCategories.first;
  final Set<String> _tripIds = {};
  NewsItem? _editing;
  bool _loadingEdit = false;
  Object? _editError;
  bool _saving = false;

  bool get _isEdit => widget.editId != null;

  @override
  void initState() {
    super.initState();
    if (_isEdit) _loadEdit();
  }

  Future<void> _pickCover() async {
    final XFile? file;
    try {
      file = await ImagePicker().pickImage(
          source: ImageSource.gallery,
          maxWidth: 1600,
          maxHeight: 1600,
          imageQuality: 85);
    } catch (_) {
      if (mounted) {
        showSnack(context, 'Không thể mở thư viện ảnh.', error: true);
      }
      return;
    }
    if (file == null) return;
    setState(() => _uploadingCover = true);
    try {
      final url = await ref.read(profileRepositoryProvider).uploadImage(
          await file.readAsBytes(),
          ownerType: 'UPLOAD',
          filename: 'cover.jpg');
      if (!mounted) return;
      setState(() => _image.text = url);
    } catch (e) {
      if (mounted) {
        showSnack(context, e is ApiException ? e.message : e.toString(),
            error: true);
      }
    } finally {
      if (mounted) setState(() => _uploadingCover = false);
    }
  }

  @override
  void dispose() {
    for (final c in [_title, _excerpt, _destination, _image, _content]) {
      c.dispose();
    }
    super.dispose();
  }

  Future<void> _loadEdit() async {
    setState(() {
      _loadingEdit = true;
      _editError = null;
    });
    try {
      final mine = await ref.read(newsRepositoryProvider).mine();
      final post = mine.where((e) => '${e.id}' == widget.editId).firstOrNull;
      if (post == null) {
        throw ApiException(404, message: 'Không tìm thấy bài viết của bạn.');
      }
      // `mine` rows may omit nothing, but fall back to the detail for full content.
      final full = post.content.isEmpty
          ? await ref.read(newsRepositoryProvider).detail(post.id)
          : post;
      if (!mounted) return;
      setState(() {
        _editing = full;
        _title.text = full.title;
        _excerpt.text = full.excerpt;
        _destination.text = full.destination ?? '';
        _image.text = full.image ?? '';
        _content.text = full.content;
        _category = full.category;
        _tripIds
          ..clear()
          ..addAll(full.attachedTrips.map((t) => t.id));
        _loadingEdit = false;
      });
    } catch (e) {
      if (mounted) {
        setState(() {
          _editError = e;
          _loadingEdit = false;
        });
      }
    }
  }

  String? _validateTitle(String? v) {
    final t = v?.trim() ?? '';
    if (t.length < 5) return 'Tiêu đề cần tối thiểu 5 ký tự.';
    if (t.length > 150) return 'Tiêu đề tối đa 150 ký tự.';
    return null;
  }

  String? _validateContent(String? v) {
    final t = v?.trim() ?? '';
    if (t.length < 50) return 'Nội dung cần tối thiểu 50 ký tự.';
    return null;
  }

  String? _validateImage(String? v) {
    final t = v?.trim() ?? '';
    if (t.isEmpty) return null;
    final uri = Uri.tryParse(t);
    if (uri == null ||
        !(uri.scheme == 'http' || uri.scheme == 'https') ||
        uri.host.isEmpty) {
      return 'Ảnh bìa phải bắt đầu bằng http:// hoặc https://';
    }
    return null;
  }

  Future<void> _submit() async {
    if (!(_form.currentState?.validate() ?? false)) return;
    FocusScope.of(context).unfocus();
    final draft = NewsDraft(
      title: _title.text.trim(),
      content: _content.text.trim(),
      category: _category,
      excerpt: _excerpt.text.trim(),
      image: _image.text.trim(),
      destination: _destination.text.trim(),
      attachedTripIds: _tripIds.toList(),
    );
    setState(() => _saving = true);
    try {
      final repo = ref.read(newsRepositoryProvider);
      if (_editing != null) {
        await repo.update(_editing!.id, draft);
      } else {
        await repo.submit(draft);
      }
      ref.invalidate(myNewsProvider);
      if (!mounted) return;
      showSnack(context, 'Bài viết đã được gửi và đang chờ duyệt.');
      context.canPop() ? context.pop(true) : context.go('/news');
    } catch (e) {
      if (mounted) {
        setState(() => _saving = false);
        showSnack(context, errorMessage(e), error: true);
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final signedIn =
        ref.watch(sessionProvider.select((s) => s.isAuthenticated));
    final title = _isEdit ? 'Chỉnh sửa bài viết' : 'Viết bài';
    if (!signedIn) {
      return Scaffold(
        appBar: VAppBar(title: title),
        body: SignInRequired(
            message: 'Đăng nhập để viết bài chia sẻ.',
            from: _isEdit
                ? '/news/compose?edit=${widget.editId}'
                : '/news/compose'),
      );
    }
    if (_loadingEdit) {
      return Scaffold(
          appBar: VAppBar(title: title),
          body: const Center(child: CircularProgressIndicator()));
    }
    if (_editError != null) {
      return Scaffold(
          appBar: VAppBar(title: title),
          body: ErrorView(error: _editError!, onRetry: _loadEdit));
    }
    final c = context.vc;
    final trips = ref.watch(shareableTripsProvider);
    return Scaffold(
      appBar: VAppBar(title: title),
      bottomNavigationBar: BottomActionBar(
        child: Column(mainAxisSize: MainAxisSize.min, children: [
          Text(
              'Bài viết sẽ ở trạng thái "Đang chờ duyệt" cho đến khi quản trị viên phê duyệt.',
              textAlign: TextAlign.center,
              style: context.tt.bodySmall),
          const SizedBox(height: 8),
          VButton(
            label: _isEdit ? 'Gửi lại để duyệt' : 'Gửi bài',
            icon: Icons.send_rounded,
            expand: true,
            loading: _saving,
            onPressed: _submit,
          ),
        ]),
      ),
      body: Form(
        key: _form,
        child: ListView(
          keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
          padding: EdgeInsets.fromLTRB(VSpace.gutter, VSpace.sm, VSpace.gutter,
              VSpace.xl + MediaQuery.viewInsetsOf(context).bottom),
          children: [
            TextFormField(
              controller: _title,
              maxLength: 150,
              textCapitalization: TextCapitalization.sentences,
              validator: _validateTitle,
              decoration: const InputDecoration(
                  labelText: 'Tiêu đề',
                  hintText: 'Ví dụ: 3 ngày 2 đêm ở Đà Lạt chỉ với 3 triệu'),
            ),
            const SizedBox(height: VSpace.sm),
            Text('Chuyên mục', style: context.tt.labelLarge),
            const SizedBox(height: 8),
            Wrap(spacing: 8, runSpacing: 8, children: [
              for (final cat in newsCategories)
                VChip(
                    label: cat,
                    selected: _category == cat,
                    onTap: () => setState(() => _category = cat)),
            ]),
            const SizedBox(height: VSpace.md),
            TextFormField(
              controller: _destination,
              maxLength: 100,
              decoration: const InputDecoration(
                  labelText: 'Điểm đến (không bắt buộc)',
                  hintText: 'Đà Lạt, Hội An...'),
            ),
            TextFormField(
              controller: _excerpt,
              maxLength: 300,
              maxLines: 3,
              decoration: const InputDecoration(
                  labelText: 'Tóm tắt (không bắt buộc)',
                  hintText: 'Để trống để tự lấy từ nội dung'),
            ),
            TextFormField(
              controller: _image,
              keyboardType: TextInputType.url,
              validator: _validateImage,
              onChanged: (_) => setState(() {}),
              decoration: const InputDecoration(
                  labelText: 'Ảnh bìa (đường dẫn http/https)',
                  hintText: 'https://...'),
            ),
            const SizedBox(height: 8),
            Align(
              alignment: Alignment.centerLeft,
              child: VButton(
                label: _uploadingCover ? 'Đang tải ảnh…' : 'Chọn ảnh từ máy',
                icon: Icons.photo_library_outlined,
                variant: VButtonVariant.secondary,
                compact: true,
                loading: _uploadingCover,
                onPressed: _uploadingCover ? null : _pickCover,
              ),
            ),
            if (_validateImage(_image.text) == null &&
                _image.text.trim().isNotEmpty) ...[
              const SizedBox(height: 8),
              SizedBox(
                  height: 150,
                  child: NetImage(_image.text.trim(), radius: VRadius.md)),
            ],
            const SizedBox(height: VSpace.md),
            TextFormField(
              controller: _content,
              minLines: 8,
              maxLines: 20,
              maxLength: 20000,
              keyboardType: TextInputType.multiline,
              validator: _validateContent,
              decoration: const InputDecoration(
                labelText: 'Nội dung',
                alignLabelWithHint: true,
                hintText: 'Chia sẻ trải nghiệm, mẹo và gợi ý của bạn...',
                helperText: 'Văn bản thuần, không hỗ trợ HTML.',
              ),
            ),
            const SizedBox(height: VSpace.sm),
            Text('Đính kèm lịch trình của bạn (tối đa $_maxTrips)',
                style: context.tt.titleSmall),
            const SizedBox(height: 8),
            trips.when(
              loading: () => const Skeleton(height: 64, radius: VRadius.md),
              error: (_, __) => Text('Không tải được lịch trình đã chia sẻ.',
                  style: context.tt.bodySmall),
              data: (list) {
                if (list.isEmpty) {
                  return Text(
                    'Bạn chưa có lịch trình nào đã được chia sẻ công khai và duyệt. Chia sẻ một chuyến đi trong mục Cộng đồng để đính kèm tại đây.',
                    style: context.tt.bodySmall?.copyWith(color: c.textMuted),
                  );
                }
                return Column(children: [
                  for (final t in list)
                    CheckboxListTile(
                      contentPadding: EdgeInsets.zero,
                      dense: true,
                      controlAffinity: ListTileControlAffinity.leading,
                      value: _tripIds.contains(t.id),
                      title: Text(t.title,
                          maxLines: 2, overflow: TextOverflow.ellipsis),
                      subtitle: t.destinationSummary == null
                          ? null
                          : Text(t.destinationSummary!),
                      onChanged: !_tripIds.contains(t.id) &&
                              _tripIds.length >= _maxTrips
                          ? null
                          : (v) => setState(() => v == true
                              ? _tripIds.add(t.id)
                              : _tripIds.remove(t.id)),
                    ),
                ]);
              },
            ),
          ],
        ),
      ),
    );
  }
}
