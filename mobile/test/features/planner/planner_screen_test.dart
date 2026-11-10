import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:vivugo/features/planner/planner_form.dart';
import 'package:vivugo/features/planner/planner_screen.dart';

import '../../support/test_app.dart';

void _phone(WidgetTester tester) {
  tester.view.physicalSize = const Size(360 * 3, 780 * 3);
  tester.view.devicePixelRatio = 3;
  addTearDown(tester.view.reset);
}

void main() {
  testWidgets('signed out asks to sign in', (tester) async {
    _phone(tester);
    await pumpScreen(tester, const PlannerScreen());
    await tester.pump();
    expect(find.text('Bạn chưa đăng nhập'), findsOneWidget);
  });

  testWidgets('step validation blocks until fields are filled', (tester) async {
    _phone(tester);
    await pumpScreen(tester, const PlannerScreen(), signedIn: true);
    await tester.pump();

    await tester.tap(find.text('Tiếp tục'));
    await tester.pump();
    expect(find.text('Hãy chọn điểm đến.'), findsOneWidget);

    await tester.tap(find.text('Hội An'));
    await tester.pump();
    await tester.tap(find.text('Tiếp tục'));
    await tester.pump();
    expect(find.text('Hãy chọn ngày đi và ngày về.'), findsOneWidget);
  });

  testWidgets('prefilled budget step + interests step, dark mode',
      (tester) async {
    _phone(tester);
    await pumpScreen(
        tester, const PlannerScreen(destination: 'Da Nang', guests: 3),
        signedIn: true, themeMode: ThemeMode.dark);
    await tester.pump();
    // Destination preselected from the route.
    expect(find.byIcon(Icons.check_circle_rounded), findsOneWidget);
    expect(find.text('Đà Nẵng'), findsOneWidget);
  });

  group('PlannerForm', () {
    test('matchCity accepts labels, API keys and web provinces', () {
      expect(matchCity('Da Nang'), 'Đà Nẵng');
      expect(matchCity('Thừa Thiên Huế'), 'Huế');
      expect(matchCity('Quảng Nam'), 'Hội An');
      expect(matchCity('Hà Nội'), isNull);
    });

    test('validation per step and request like the web', () {
      final f = PlannerForm();
      expect(f.firstInvalidStep, 0);
      f
        ..city = 'Đà Nẵng'
        ..start = DateTime(2026, 11, 2)
        ..end = DateTime(2026, 11, 4);
      expect(f.firstInvalidStep, 1);
      f.budget = 7500000;
      f.interests.clear();
      expect(f.firstInvalidStep, 2);
      f.interests.addAll({'nature', 'history'});
      expect(f.firstInvalidStep, isNull);
      expect(f.days, 3);
      final r = f.toRequest().toJson();
      expect(r['startDate'], '2026-11-02');
      // Backend plans [start, end): 3 days → end = start + 3.
      expect(r['endDate'], '2026-11-05');
      expect(r['travelers'], 2);
      expect(r['budgetMinor'], 7500000);
      expect(r['currency'], 'VND');
      expect(r['preferences'], ['history', 'nature']);
      expect(r['transport'], 'MOTORBIKE');
    });
  });
}
