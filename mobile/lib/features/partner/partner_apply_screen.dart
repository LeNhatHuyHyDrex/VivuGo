import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_animate/flutter_animate.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/auth/session.dart';
import '../../core/providers.dart';
import '../../core/widgets/widgets.dart';
import 'partner_repository.dart';

/// "Trở thành đối tác" (web `Partner.tsx`): benefits intro, then the signed-in
/// user's application status, or the application form when there is none.
class PartnerApplyScreen extends ConsumerStatefulWidget {
  const PartnerApplyScreen({super.key});

  @override
  ConsumerState<PartnerApplyScreen> createState() => _PartnerApplyScreenState();
}

class _PartnerApplyScreenState extends ConsumerState<PartnerApplyScreen> {
  bool _editing = false;

  /// Latest application returned by a submit, shown until the refetch lands.
  PartnerApplication? _saved;

  void _onSaved(PartnerApplication app) {
    setState(() {
      _saved = app;
      _editing = false;
    });
    ref.invalidate(myPartnerApplicationProvider);
  }

  @override
  Widget build(BuildContext context) {
    final session = ref.watch(sessionProvider);
    return Scaffold(
      appBar: const VAppBar(title: 'Trở thành đối tác'),
      body: SingleChildScrollView(
        keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
        padding: EdgeInsets.fromLTRB(
          VSpace.gutter,
          VSpace.md,
          VSpace.gutter,
          VSpace.xxl + MediaQuery.viewInsetsOf(context).bottom,
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            const _Intro()
                .animate()
                .fadeIn(duration: 250.ms)
                .slideY(begin: .05),
            const SizedBox(height: VSpace.lg),
            _application(session),
          ],
        ),
      ),
    );
  }

  Widget _application(SessionController session) {
    if (session.status == SessionStatus.loading) {
      return const VCard(
        child: Padding(
          padding: EdgeInsets.symmetric(vertical: VSpace.xl),
          child: Center(child: CircularProgressIndicator()),
        ),
      );
    }
    if (!session.isAuthenticated) {
      if (session.status == SessionStatus.error) {
        return VCard(
          child: StatusView(
            icon: Icons.cloud_off_rounded,
            iconColor: VBrand.danger,
            title: 'Không thể tải phiên đăng nhập',
            message: session.error,
            compact: true,
          ),
        );
      }
      return const VCard(child: SignInRequired(from: '/partner'));
    }

    return AsyncView<PartnerApplication?>(
      value: ref.watch(myPartnerApplicationProvider),
      compactError: true,
      onRetry: () => ref.invalidate(myPartnerApplicationProvider),
      data: (app) {
        final current = _saved ?? app;
        if (current == null || _editing) {
          return VCard(
            child: _PartnerForm(
              // Remount when switching between create, edit and status views.
              key: ValueKey('form-${current?.id}-$_editing'),
              initial: _editing ? current : null,
              onSaved: _onSaved,
              onCancel:
                  _editing ? () => setState(() => _editing = false) : null,
            ),
          );
        }
        return _StatusCard(
            app: current, onEdit: () => setState(() => _editing = true));
      },
    );
  }
}

class _Intro extends StatelessWidget {
  const _Intro();

  static const _benefits = [
    (
      icon: Icons.event_available_outlined,
      title: 'Đặt phòng trực tiếp',
      text:
          'Quản lý giá, số phòng trống và chính sách theo từng ngày; đơn đặt phòng về thẳng cổng đối tác.',
    ),
    (
      icon: Icons.auto_awesome_outlined,
      title: 'Được AI gợi ý',
      text:
          'Cơ sở đối tác được ưu tiên khi AI chọn chỗ ở trong ngân sách cho lịch trình của du khách.',
    ),
    (
      icon: Icons.verified_outlined,
      title: 'Minh bạch, đánh giá thật',
      text:
          'Chỉ khách đã lưu trú mới đánh giá được — điểm của bạn phản ánh trải nghiệm thật.',
    ),
  ];

  @override
  Widget build(BuildContext context) {
    final c = context.vc;
    return VCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text('Đối tác VivuGo',
              style: context.tt.labelLarge?.copyWith(color: c.primaryText)),
          const SizedBox(height: VSpace.sm),
          Text('Đưa cơ sở của bạn đến du khách đang lên kế hoạch',
              style: context.tt.headlineSmall),
          const SizedBox(height: VSpace.sm),
          Text(
            'Khách sạn, homestay, villa hay nhà nghỉ — khi được duyệt, cơ sở của bạn có nút “Đặt phòng” trực tiếp và được AI gợi ý vào lịch trình của du khách phù hợp ngân sách.',
            style: context.tt.bodyMedium?.copyWith(color: c.textMuted),
          ),
          const SizedBox(height: VSpace.lg),
          ..._benefits.map((b) => Padding(
                padding: const EdgeInsets.only(bottom: VSpace.md),
                child: Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Container(
                      width: 40,
                      height: 40,
                      decoration: BoxDecoration(
                          color: c.primarySoft, shape: BoxShape.circle),
                      child: Icon(b.icon, size: 20, color: c.primaryText),
                    ),
                    const SizedBox(width: VSpace.sm),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(b.title, style: context.tt.labelLarge),
                          const SizedBox(height: VSpace.xxs),
                          Text(b.text,
                              style: context.tt.bodySmall
                                  ?.copyWith(color: c.textMuted)),
                        ],
                      ),
                    ),
                  ],
                ),
              )),
        ],
      ),
    );
  }
}

class _StatusCard extends StatelessWidget {
  const _StatusCard({required this.app, required this.onEdit});

  final PartnerApplication app;
  final VoidCallback onEdit;

  @override
  Widget build(BuildContext context) {
    final c = context.vc;
    final (label, message, color, icon) = _statusInfo(app.status, c);
    final reason = app.decisionReason;
    final canEdit = app.status == 'PENDING' || app.status == 'REJECTED';
    return VCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          VBadge(label,
              color: color,
              background: color.withValues(alpha: 0.14),
              icon: icon),
          const SizedBox(height: VSpace.md),
          Text(app.businessName, style: context.tt.titleLarge),
          if (app.submittedAt != null) ...[
            const SizedBox(height: VSpace.xxs),
            Text('Gửi lúc ${formatDateTime(app.submittedAt)}',
                style: context.tt.bodySmall),
          ],
          const SizedBox(height: VSpace.sm),
          Text(message,
              style: context.tt.bodyMedium?.copyWith(color: c.textMuted)),
          if (reason != null) ...[
            const SizedBox(height: VSpace.md),
            Container(
              width: double.infinity,
              padding: const EdgeInsets.all(VSpace.md),
              decoration: BoxDecoration(
                  color: c.surface2,
                  borderRadius: BorderRadius.circular(VRadius.md)),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text('Lý do', style: context.tt.labelLarge),
                  const SizedBox(height: VSpace.xxs),
                  Text(reason, style: context.tt.bodyMedium),
                ],
              ),
            ),
          ],
          if (canEdit) ...[
            const SizedBox(height: VSpace.lg),
            VButton(
              label: app.status == 'PENDING'
                  ? 'Cập nhật thông tin'
                  : 'Sửa và gửi lại',
              variant: app.status == 'PENDING'
                  ? VButtonVariant.outline
                  : VButtonVariant.primary,
              expand: true,
              onPressed: onEdit,
            ),
          ],
        ],
      ),
    );
  }

  static (String, String, Color, IconData) _statusInfo(
          String status, VColors c) =>
      switch (status) {
        'PENDING' => (
            'Đang chờ duyệt',
            'Đơn của bạn đã được gửi. Quản trị viên sẽ xác minh và phản hồi sớm.',
            VBrand.warning,
            Icons.schedule_rounded,
          ),
        'ACTIVE' => (
            'Đã là đối tác',
            'Tài khoản của bạn đã được duyệt. Cổng đối tác trên web sẽ giúp bạn tạo cơ sở, thêm phòng và gửi duyệt mở bán.',
            VBrand.success,
            Icons.verified_rounded,
          ),
        'REJECTED' => (
            'Chưa được duyệt',
            'Đơn chưa được duyệt. Bạn có thể sửa thông tin và gửi lại.',
            VBrand.danger,
            Icons.cancel_rounded,
          ),
        'SUSPENDED' => (
            'Đang tạm ngưng',
            'Tài khoản đối tác đang tạm ngưng. Vui lòng liên hệ bộ phận hỗ trợ để được giúp đỡ.',
            VBrand.danger,
            Icons.cancel_rounded,
          ),
        _ => (
            'Đang xử lý',
            'Đơn của bạn đang được xử lý.',
            c.textMuted,
            Icons.hourglass_empty_rounded
          ),
      };
}

/// Application form. Fields and validation mirror the web form and the
/// backend `PartnerOnboardingService.apply` rules.
class _PartnerForm extends ConsumerStatefulWidget {
  const _PartnerForm(
      {super.key, this.initial, required this.onSaved, this.onCancel});

  final PartnerApplication? initial;
  final ValueChanged<PartnerApplication> onSaved;
  final VoidCallback? onCancel;

  @override
  ConsumerState<_PartnerForm> createState() => _PartnerFormState();
}

class _PartnerFormState extends ConsumerState<_PartnerForm> {
  static const _types = [
    ('HOTEL', 'Khách sạn'),
    ('HOMESTAY', 'Homestay'),
    ('VILLA', 'Villa'),
    ('RESORT', 'Resort'),
    ('GUESTHOUSE', 'Nhà nghỉ'),
    ('HOSTEL', 'Hostel'),
    ('APARTMENT', 'Căn hộ'),
    ('RESTAURANT', 'Nhà hàng'),
  ];

  static final _phonePattern = RegExp(r'^[+\d][\d\s.-]{7,}$');
  static final _emailPattern = RegExp(r'^[^\s@]+@[^\s@]+\.[^\s@]+$');
  static final _urlPattern = RegExp(r'^https?://', caseSensitive: false);

  final _formKey = GlobalKey<FormState>();
  late String _type;
  late final TextEditingController _name;
  late final TextEditingController _phone;
  late final TextEditingController _email;
  late final TextEditingController _city;
  late final TextEditingController _website;
  late final TextEditingController _address;
  late final TextEditingController _legalName;
  late final TextEditingController _taxCode;
  late final TextEditingController _note;
  bool _busy = false;

  @override
  void initState() {
    super.initState();
    final app = widget.initial;
    _type = _types.any((t) => t.$1 == app?.businessType)
        ? app!.businessType!
        : 'HOTEL';
    _name = TextEditingController(text: app?.businessName ?? '');
    _phone = TextEditingController(text: app?.contactPhone ?? '');
    _email = TextEditingController(
        text: app?.contactEmail ??
            ref.read(sessionProvider).profile?.email ??
            '');
    _city = TextEditingController(text: app?.city ?? '');
    _website = TextEditingController(text: app?.website ?? '');
    _address = TextEditingController(text: app?.address ?? '');
    _legalName = TextEditingController(text: app?.legalName ?? '');
    _taxCode = TextEditingController(text: app?.taxCode ?? '');
    _note = TextEditingController(text: app?.applicationNote ?? '');
  }

  @override
  void dispose() {
    for (final c in [
      _name,
      _phone,
      _email,
      _city,
      _website,
      _address,
      _legalName,
      _taxCode,
      _note
    ]) {
      c.dispose();
    }
    super.dispose();
  }

  Future<void> _submit() async {
    if (!(_formKey.currentState?.validate() ?? false)) return;
    setState(() => _busy = true);
    try {
      final saved =
          await submitPartnerApplication(ref.read(apiClientProvider), {
        'businessName': _name.text.trim(),
        'businessType': _type,
        'legalName': _legalName.text.trim(),
        'taxCode': _taxCode.text.trim(),
        'contactEmail': _email.text.trim(),
        'contactPhone': _phone.text.trim(),
        'city': _city.text.trim(),
        'address': _address.text.trim(),
        'website': _website.text.trim(),
        'note': _note.text.trim(),
      });
      if (!mounted) return;
      showSnack(
          context, 'Đã gửi đơn đăng ký. Chúng tôi sẽ liên hệ sau khi xem xét.');
      if (saved != null) widget.onSaved(saved);
    } catch (error) {
      if (mounted) showSnack(context, errorMessage(error), error: true);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  String? _required(String? value, String message) =>
      (value ?? '').trim().isEmpty ? message : null;

  @override
  Widget build(BuildContext context) {
    final c = context.vc;
    final isUpdate = widget.initial != null;
    return Form(
      key: _formKey,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text(isUpdate ? 'Cập nhật đơn đăng ký' : 'Đơn đăng ký',
              style: context.tt.titleLarge),
          const SizedBox(height: VSpace.xxs),
          Text(
            'Thông tin chỉ dùng để xác minh và liên hệ, không hiển thị công khai.',
            style: context.tt.bodySmall?.copyWith(color: c.textMuted),
          ),
          const SizedBox(height: VSpace.lg),
          Text('Loại hình kinh doanh *', style: context.tt.labelLarge),
          const SizedBox(height: VSpace.xs),
          Wrap(
            spacing: VSpace.xs,
            runSpacing: VSpace.xs,
            children: [
              for (final (id, label) in _types)
                VChip(
                    label: label,
                    selected: _type == id,
                    onTap: () => setState(() => _type = id)),
            ],
          ),
          const SizedBox(height: VSpace.lg),
          _field(
            _name,
            'Tên cơ sở / doanh nghiệp',
            isRequired: true,
            max: 160,
            validator: (v) => (v ?? '').trim().length < 3
                ? 'Tên cơ sở cần ít nhất 3 ký tự'
                : null,
          ),
          _field(
            _phone,
            'Số điện thoại',
            isRequired: true,
            max: 30,
            keyboard: TextInputType.phone,
            validator: (v) {
              final t = (v ?? '').trim();
              if (t.isEmpty) return 'Vui lòng nhập số điện thoại';
              return _phonePattern.hasMatch(t)
                  ? null
                  : 'Số điện thoại không hợp lệ';
            },
          ),
          _field(
            _email,
            'Email liên hệ',
            max: 160,
            keyboard: TextInputType.emailAddress,
            validator: (v) {
              final t = (v ?? '').trim();
              return t.isEmpty || _emailPattern.hasMatch(t)
                  ? null
                  : 'Email không hợp lệ';
            },
          ),
          _field(
            _city,
            'Tỉnh / thành phố',
            isRequired: true,
            max: 80,
            hint: 'Đà Nẵng, Hội An, Huế…',
            validator: (v) => _required(v, 'Vui lòng nhập tỉnh/thành phố'),
          ),
          _field(
            _website,
            'Website / fanpage',
            max: 300,
            keyboard: TextInputType.url,
            hint: 'https://',
            validator: (v) {
              final t = (v ?? '').trim();
              return t.isEmpty || _urlPattern.hasMatch(t)
                  ? null
                  : 'Website phải bắt đầu bằng http:// hoặc https://';
            },
          ),
          _field(_address, 'Địa chỉ', max: 240),
          _field(_legalName, 'Tên pháp lý (nếu có)', max: 200),
          _field(_taxCode, 'Mã số thuế (nếu có)', max: 30),
          _field(_note, 'Giới thiệu ngắn',
              max: 1000,
              lines: 4,
              hint: 'Số phòng, điểm nổi bật, kinh nghiệm đón khách…'),
          const SizedBox(height: VSpace.sm),
          VButton(
            label: isUpdate ? 'Gửi lại đơn' : 'Gửi đơn đăng ký',
            expand: true,
            loading: _busy,
            onPressed: _busy ? null : _submit,
          ),
          if (widget.onCancel != null) ...[
            const SizedBox(height: VSpace.xs),
            VButton(
                label: 'Hủy',
                variant: VButtonVariant.ghost,
                expand: true,
                onPressed: widget.onCancel),
          ],
        ],
      ),
    );
  }

  Widget _field(
    TextEditingController controller,
    String label, {
    bool isRequired = false,
    required int max,
    String? hint,
    TextInputType? keyboard,
    int lines = 1,
    String? Function(String?)? validator,
  }) =>
      Padding(
        padding: const EdgeInsets.only(bottom: VSpace.md),
        child: TextFormField(
          controller: controller,
          keyboardType: keyboard,
          minLines: lines,
          maxLines: lines,
          inputFormatters: [LengthLimitingTextInputFormatter(max)],
          validator: validator,
          decoration: InputDecoration(
            labelText: isRequired ? '$label *' : label,
            hintText: hint,
            alignLabelWithHint: lines > 1,
          ),
        ),
      );
}
