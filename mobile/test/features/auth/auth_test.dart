import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:vivugo/core/widgets/widgets.dart';
import 'package:vivugo/features/auth/auth_screen.dart';
import 'package:vivugo/features/auth/forgot_password_screen.dart';

import '../../support/fake_auth.dart';
import '../../support/test_app.dart';

void _phone(WidgetTester tester) {
  tester.view.physicalSize = const Size(360 * 3, 800 * 3);
  tester.view.devicePixelRatio = 3;
  addTearDown(tester.view.reset);
}

Finder _submit(String label) => find.widgetWithText(VButton, label);

void main() {
  testWidgets('Google button signs in through the gateway', (tester) async {
    _phone(tester);
    final auth = await pumpScreen(tester, const AuthScreen());
    await tester.tap(find.widgetWithText(VButton, 'Tiếp tục với Google'));
    await tester.pumpAndSettle();
    expect(auth.googleCalls, 1);
    expect(auth.currentUser?.email, 'google.user@gmail.com');
  });

  testWidgets('dismissing the Google chooser shows no error', (tester) async {
    _phone(tester);
    final auth = await pumpScreen(tester, const AuthScreen());
    auth.googleAccepts = false;
    await tester.tap(find.widgetWithText(VButton, 'Tiếp tục với Google'));
    await tester.pumpAndSettle();
    expect(auth.googleCalls, 1);
    expect(find.textContaining('Không thể'), findsNothing);
    expect(find.widgetWithText(VButton, 'Tiếp tục với Google'), findsOneWidget);
  });

  testWidgets('Google configuration error is explained in Vietnamese',
      (tester) async {
    _phone(tester);
    final auth = await pumpScreen(tester, const AuthScreen());
    auth.googleError =
        FakeFirebaseAuthException('google-clientConfigurationError');
    await tester.tap(find.widgetWithText(VButton, 'Tiếp tục với Google'));
    await tester.pumpAndSettle();
    expect(find.textContaining('SHA-1'), findsOneWidget);
  });

  testWidgets('empty login shows validation errors and does not call Firebase',
      (tester) async {
    _phone(tester);
    final auth = await pumpScreen(tester, const AuthScreen());
    await tester.tap(_submit('Đăng nhập'));
    await tester.pump();
    expect(find.text('Vui lòng nhập email'), findsOneWidget);
    expect(find.text('Vui lòng nhập mật khẩu'), findsOneWidget);
    expect(auth.signInCalls, 0);
    expect(tester.takeException(), isNull);
  });

  testWidgets('valid login signs in through the gateway', (tester) async {
    _phone(tester);
    final auth = await pumpScreen(tester, const AuthScreen());
    await tester.enterText(find.byType(TextFormField).at(0), 'a@b.vn');
    await tester.enterText(find.byType(TextFormField).at(1), 'secret12');
    await tester.tap(_submit('Đăng nhập'));
    await tester.pumpAndSettle();
    expect(auth.signInCalls, 1);
  });

  testWidgets('login failure shows the Vietnamese Firebase message',
      (tester) async {
    _phone(tester);
    final auth = await pumpScreen(tester, const AuthScreen());
    auth.signInError = FakeFirebaseAuthException('invalid-credential');
    await tester.enterText(find.byType(TextFormField).at(0), 'a@b.vn');
    await tester.enterText(find.byType(TextFormField).at(1), 'secret12');
    await tester.tap(_submit('Đăng nhập'));
    await tester.pumpAndSettle();
    expect(find.text('Email hoặc mật khẩu không đúng.'), findsOneWidget);
  });

  testWidgets('register validates confirmation and registers (dark)',
      (tester) async {
    _phone(tester);
    final auth = await pumpScreen(tester, const AuthScreen(register: true),
        themeMode: ThemeMode.dark);
    await tester.enterText(find.byType(TextFormField).at(0), 'Nguyen Van A');
    await tester.enterText(find.byType(TextFormField).at(1), 'a@b.vn');
    await tester.enterText(find.byType(TextFormField).at(2), 'secret12');
    await tester.enterText(find.byType(TextFormField).at(3), 'different1');
    await tester.ensureVisible(_submit('Đăng ký'));
    await tester.tap(_submit('Đăng ký'));
    await tester.pump();
    expect(find.text('Mật khẩu xác nhận không khớp'), findsOneWidget);
    expect(auth.registerCalls, 0);

    await tester.enterText(find.byType(TextFormField).at(3), 'secret12');
    await tester.tap(find.byType(Checkbox));
    await tester.pump();
    await tester.ensureVisible(_submit('Đăng ký'));
    await tester.tap(_submit('Đăng ký'));
    await tester.pumpAndSettle();
    expect(auth.registerCalls, 1);
  });

  testWidgets('forgot password sends a reset email', (tester) async {
    _phone(tester);
    final auth = await pumpScreen(tester, const ForgotPasswordScreen());
    await tester.enterText(find.byType(TextFormField), 'a@b.vn');
    await tester.tap(find.text('Gửi liên kết đặt lại'));
    await tester.pumpAndSettle();
    expect(auth.resetEmails, ['a@b.vn']);
    expect(find.text('Đã gửi email'), findsOneWidget);
  });
}
