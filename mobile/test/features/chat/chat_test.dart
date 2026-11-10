import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:vivugo/features/chat/chat_screen.dart';

import '../../support/test_app.dart';

void main() {
  testWidgets('shows greeting, sends a message and renders the reply',
      (tester) async {
    final backend = FakeBackend({
      'GET /settings/website': {
        'data': {'chatbotEnabled': true, 'chatbotGreeting': 'Chào bạn!'}
      },
      'POST /ai/chat': {
        'data': {
          'reply': 'Hãy thử Mì Quảng',
          'sources': [
            {
              'type': 'RESTAURANT',
              'id': '1',
              'name': 'Bà Mua',
              'slug': 'ba-mua'
            }
          ]
        }
      },
    });
    await pumpScreen(tester, const ChatScreen(), backend: backend);
    await tester.pumpAndSettle();
    expect(find.text('Chào bạn!', findRichText: true), findsOneWidget);
    await tester.enterText(find.byType(TextField), 'Ăn gì ở Đà Nẵng?');
    await tester.tap(find.byKey(const ValueKey('chat-send')));
    await tester.pumpAndSettle();
    expect(find.text('Ăn gì ở Đà Nẵng?', findRichText: true), findsOneWidget);
    expect(find.textContaining('Mì Quảng', findRichText: true), findsOneWidget);
    expect(find.text('Bà Mua'), findsOneWidget);
    expect(backend.calls, contains('POST /ai/chat'));
  });

  testWidgets('failed request shows an error with retry', (tester) async {
    var calls = 0;
    final backend = FakeBackend({
      'POST /ai/chat': (_) {
        calls++;
        return calls == 1
            ? const FakeError(500, 'AI đang bận')
            : {
                'data': {'reply': 'Xong rồi', 'sources': []}
              };
      },
    });
    await pumpScreen(tester, const ChatScreen(), backend: backend);
    await tester.pumpAndSettle();
    await tester.tap(find.text('Gợi ý món ngon địa phương'));
    await tester.pumpAndSettle();
    expect(
        find.textContaining('AI đang bận', findRichText: true), findsOneWidget);
    await tester.tap(find.text('Thử lại'));
    await tester.pumpAndSettle();
    expect(find.textContaining('Xong rồi', findRichText: true), findsOneWidget);
  });

  testWidgets('disabled chatbot shows notice', (tester) async {
    final backend = FakeBackend({
      'GET /settings/website': {
        'data': {'chatbotEnabled': false}
      }
    });
    await pumpScreen(tester, const ChatScreen(), backend: backend);
    await tester.pumpAndSettle();
    expect(find.text('Trợ lý AI đang tạm tắt'), findsOneWidget);
  });
}
