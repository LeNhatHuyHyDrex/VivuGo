import 'package:flutter/material.dart';
import 'package:flutter_animate/flutter_animate.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:gpt_markdown/gpt_markdown.dart';

import '../../core/api/api_client.dart';
import '../../core/api/json.dart';
import '../../core/providers.dart';
import '../../core/widgets/widgets.dart';

const _fallbackGreeting =
    'Xin chào! Mình có thể giúp gì cho chuyến đi của bạn?';

const _suggestions = <String>[
  'Gợi ý món ngon địa phương',
  'Địa điểm tham quan nổi bật',
  'Lịch trình 2 ngày ở Đà Nẵng',
  'Tìm nơi lưu trú gần biển',
];

class ChatSettings {
  const ChatSettings({this.enabled = true, this.greeting = _fallbackGreeting});
  final bool enabled;
  final String greeting;
}

/// `GET /v1/settings/website` (public) -> `chatbotEnabled`, `chatbotGreeting`.
final chatSettingsProvider =
    FutureProvider.autoDispose<ChatSettings>((ref) async {
  try {
    final data =
        dataMap(await ref.read(apiClientProvider).get('/settings/website'));
    return ChatSettings(
      enabled: boolOr(data['chatbotEnabled'], true),
      greeting: strOrNull(data['chatbotGreeting']) ?? _fallbackGreeting,
    );
  } on ApiException {
    // Settings are cosmetic here; fall back to the default greeting.
    return const ChatSettings();
  }
});

class ChatSource {
  const ChatSource({required this.name, required this.type, this.slug});
  final String name;
  final String type;
  final String? slug;
}

class ChatMessage {
  const ChatMessage(
      {required this.fromUser,
      required this.text,
      this.sources = const [],
      this.failed = false});
  final bool fromUser;
  final String text;
  final List<ChatSource> sources;
  final bool failed;
}

/// Full-screen AI assistant (`POST /v1/ai/chat`). Works signed out too, like
/// the web chat box. History lives in memory only.
class ChatScreen extends ConsumerWidget {
  const ChatScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final settings = ref.watch(chatSettingsProvider);
    return Scaffold(
      appBar: const VAppBar(title: 'Trợ lý AI'),
      body: AsyncView<ChatSettings>(
        value: settings,
        onRetry: () => ref.invalidate(chatSettingsProvider),
        data: (s) => s.enabled
            ? _ChatBody(greeting: s.greeting)
            : const EmptyView(
                icon: Icons.smart_toy_outlined,
                title: 'Trợ lý AI đang tạm tắt',
                message: 'Vui lòng quay lại sau nhé.',
              ),
      ),
    );
  }
}

class _ChatBody extends ConsumerStatefulWidget {
  const _ChatBody({required this.greeting});
  final String greeting;

  @override
  ConsumerState<_ChatBody> createState() => _ChatBodyState();
}

class _ChatBodyState extends ConsumerState<_ChatBody> {
  final _input = TextEditingController();
  final _scroll = ScrollController();
  final List<ChatMessage> _messages = [];
  bool _sending = false;

  @override
  void dispose() {
    _input.dispose();
    _scroll.dispose();
    super.dispose();
  }

  void _scrollToEnd() {
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!_scroll.hasClients) return;
      _scroll.animateTo(_scroll.position.maxScrollExtent,
          duration: const Duration(milliseconds: 250), curve: Curves.easeOut);
    });
  }

  Future<void> _send(String raw) async {
    final text = raw.trim();
    if (text.isEmpty || _sending) return;
    _input.clear();
    setState(() => _messages.add(ChatMessage(fromUser: true, text: text)));
    await _ask(text);
  }

  Future<void> _retry() async {
    final lastUser = _messages.lastWhere((m) => m.fromUser,
        orElse: () => const ChatMessage(fromUser: true, text: ''));
    if (lastUser.text.isEmpty || _sending) return;
    setState(() => _messages.removeWhere((m) => m.failed));
    await _ask(lastUser.text);
  }

  Future<void> _ask(String text) async {
    setState(() => _sending = true);
    _scrollToEnd();
    // Everything before the question just asked; web sends the same shape.
    final past = _messages.where((m) => !m.failed).toList();
    if (past.isNotEmpty) past.removeLast();
    final history = [
      for (final m in past.length > 10 ? past.sublist(past.length - 10) : past)
        {'role': m.fromUser ? 'user' : 'assistant', 'content': m.text},
    ];
    try {
      final api =
          ref.read(apiClientProvider).withTimeout(const Duration(seconds: 60));
      final data = dataMap(
          await api.post('/ai/chat', {'message': text, 'history': history}));
      final reply = strOrNull(data['reply']) ??
          'Mình chưa có câu trả lời cho câu hỏi này.';
      final sources = [
        for (final s in asMapList(data['sources']))
          if (strOrNull(s['name']) != null)
            ChatSource(
                name: str(s['name']),
                type: str(s['type']),
                slug: strOrNull(s['slug'])),
      ];
      if (!mounted) return;
      setState(() => _messages
          .add(ChatMessage(fromUser: false, text: reply, sources: sources)));
    } catch (e) {
      if (!mounted) return;
      setState(() => _messages.add(
          ChatMessage(fromUser: false, text: errorMessage(e), failed: true)));
    } finally {
      if (mounted) setState(() => _sending = false);
      _scrollToEnd();
    }
  }

  @override
  Widget build(BuildContext context) {
    final c = context.vc;
    final showSuggestions = _messages.isEmpty;
    // +1 greeting, +1 typing indicator.
    final count = _messages.length + 1 + (_sending ? 1 : 0);
    return Column(children: [
      Expanded(
        child: ListView.builder(
          controller: _scroll,
          keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
          padding: const EdgeInsets.fromLTRB(
              VSpace.gutter, VSpace.md, VSpace.gutter, VSpace.md),
          itemCount: count + (showSuggestions ? 1 : 0),
          itemBuilder: (context, i) {
            if (i == 0) {
              return _Bubble(
                  message: ChatMessage(fromUser: false, text: widget.greeting));
            }
            if (showSuggestions && i == 1) {
              return Padding(
                padding: const EdgeInsets.only(top: VSpace.xs, left: 40),
                child: Wrap(spacing: 8, runSpacing: 8, children: [
                  for (final s in _suggestions)
                    VChip(label: s, onTap: () => _send(s)),
                ]),
              );
            }
            final index = i - 1 - (showSuggestions ? 1 : 0);
            if (index >= _messages.length) return const _TypingBubble();
            final m = _messages[index];
            return _Bubble(message: m, onRetry: m.failed ? _retry : null)
                .animate()
                .fadeIn(duration: 200.ms)
                .slideY(begin: 0.04);
          },
        ),
      ),
      Container(
        padding: EdgeInsets.fromLTRB(VSpace.gutter, VSpace.sm, VSpace.gutter,
            VSpace.sm + MediaQuery.paddingOf(context).bottom),
        decoration: BoxDecoration(
            color: c.surface, border: Border(top: BorderSide(color: c.border))),
        child: Row(crossAxisAlignment: CrossAxisAlignment.end, children: [
          Expanded(
            child: TextField(
              controller: _input,
              minLines: 1,
              maxLines: 4,
              maxLength: 1000,
              textInputAction: TextInputAction.send,
              onSubmitted: _send,
              decoration: InputDecoration(
                hintText: 'Nhập câu hỏi về chuyến đi…',
                counterText: '',
                border: OutlineInputBorder(
                    borderRadius: BorderRadius.circular(VRadius.xl),
                    borderSide: BorderSide.none),
                enabledBorder: OutlineInputBorder(
                    borderRadius: BorderRadius.circular(VRadius.xl),
                    borderSide: BorderSide.none),
              ),
            ),
          ),
          const SizedBox(width: VSpace.xs),
          TapScale(
            onTap: _sending ? null : () => _send(_input.text),
            haptic: true,
            child: Opacity(
              opacity: _sending ? 0.5 : 1,
              child: Container(
                key: const ValueKey('chat-send'),
                width: 48,
                height: 48,
                decoration: const BoxDecoration(
                    gradient: VBrand.gradient, shape: BoxShape.circle),
                child: const Icon(Icons.send_rounded,
                    color: VBrand.onPrimary, size: 22),
              ),
            ),
          ),
        ]),
      ),
    ]);
  }
}

class _Bubble extends StatelessWidget {
  const _Bubble({required this.message, this.onRetry});
  final ChatMessage message;
  final VoidCallback? onRetry;

  @override
  Widget build(BuildContext context) {
    final c = context.vc;
    final user = message.fromUser;
    final maxWidth = MediaQuery.sizeOf(context).width * 0.78;
    final bg = user
        ? null
        : (message.failed ? VBrand.danger.withValues(alpha: 0.1) : c.surface);
    final fg = user ? VBrand.onPrimary : c.text;
    final bubble = Container(
      constraints: BoxConstraints(maxWidth: maxWidth),
      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
      decoration: BoxDecoration(
        color: bg,
        gradient: user ? VBrand.gradient : null,
        border: user
            ? null
            : Border.all(
                color: message.failed
                    ? VBrand.danger.withValues(alpha: 0.4)
                    : c.border),
        borderRadius: BorderRadius.only(
          topLeft: const Radius.circular(18),
          topRight: const Radius.circular(18),
          bottomLeft: Radius.circular(user ? 18 : 4),
          bottomRight: Radius.circular(user ? 4 : 18),
        ),
      ),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        user
            ? SelectableText(message.text,
                style: context.tt.bodyMedium?.copyWith(color: fg))
            : GptMarkdown(message.text,
                style: context.tt.bodyMedium?.copyWith(color: fg)),
        if (message.sources.isNotEmpty) ...[
          const SizedBox(height: 8),
          Wrap(spacing: 6, runSpacing: 6, children: [
            for (final s in message.sources.take(5))
              ActionChip(
                visualDensity: VisualDensity.compact,
                avatar:
                    Icon(Icons.place_outlined, size: 16, color: c.primaryText),
                label:
                    Text(s.name, maxLines: 1, overflow: TextOverflow.ellipsis),
                onPressed: s.slug == null
                    ? null
                    : () => context.push('/catalog/${s.slug}'),
              ),
          ]),
        ],
        if (onRetry != null)
          Padding(
            padding: const EdgeInsets.only(top: 6),
            child: VButton(
                label: 'Thử lại',
                compact: true,
                variant: VButtonVariant.danger,
                onPressed: onRetry),
          ),
      ]),
    );
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 5),
      child: Row(
        mainAxisAlignment:
            user ? MainAxisAlignment.end : MainAxisAlignment.start,
        crossAxisAlignment: CrossAxisAlignment.end,
        children: [
          if (!user) ...[const _BotAvatar(), const SizedBox(width: 8)],
          Flexible(child: bubble),
        ],
      ),
    );
  }
}

class _BotAvatar extends StatelessWidget {
  const _BotAvatar();

  @override
  Widget build(BuildContext context) => Container(
        width: 32,
        height: 32,
        decoration: const BoxDecoration(
            gradient: VBrand.gradient, shape: BoxShape.circle),
        child: const Icon(Icons.auto_awesome_rounded,
            size: 17, color: VBrand.onPrimary),
      );
}

class _TypingBubble extends StatelessWidget {
  const _TypingBubble();

  @override
  Widget build(BuildContext context) {
    final c = context.vc;
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 5),
      child: Row(children: [
        const _BotAvatar(),
        const SizedBox(width: 8),
        Container(
          key: const ValueKey('typing'),
          padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
          decoration: BoxDecoration(
            color: c.surface,
            border: Border.all(color: c.border),
            borderRadius: BorderRadius.circular(18),
          ),
          child: Row(mainAxisSize: MainAxisSize.min, children: [
            for (var i = 0; i < 3; i++)
              Container(
                width: 7,
                height: 7,
                margin: const EdgeInsets.symmetric(horizontal: 2),
                decoration:
                    BoxDecoration(color: c.textMuted, shape: BoxShape.circle),
              ).animate(onPlay: (ctl) => ctl.repeat(reverse: true)).fade(
                  begin: 0.3, end: 1, delay: (i * 150).ms, duration: 500.ms),
          ]),
        ),
      ]),
    );
  }
}
