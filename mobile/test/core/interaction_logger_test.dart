import 'dart:convert';

import 'package:flutter_test/flutter_test.dart';
import 'package:vivugo/core/analytics/interaction_logger.dart';

import '../support/test_app.dart';

InteractionLogger _logger(FakeBackend backend,
        {bool signedIn = true, DateTime Function()? now, int flushAt = 20}) =>
    InteractionLogger(
      api: backend.client(),
      isSignedIn: () => signedIn,
      flushAt: flushAt,
      now: now,
    );

void _log(InteractionLogger l, String id,
        {String event = 'impression', String? dedupe}) =>
    l.log(
        entityType: 'PLACE',
        entityId: id,
        event: event,
        surface: 'home',
        context: {'city': 'Da Nang', 'position': 0},
        dedupeKey: dedupe);

void main() {
  test('guests are dropped silently', () async {
    final backend = FakeBackend();
    final l = _logger(backend, signedIn: false);
    _log(l, 'p1');
    expect(l.pending, isEmpty);
    await l.flush();
    expect(backend.calls, isEmpty);
    l.dispose();
  });

  test('queues events with uuid ids and flushes one batch', () async {
    final backend = FakeBackend({
      'POST /interactions': {
        'data': {'accepted': 2, 'dropped': 0}
      },
    });
    final l = _logger(backend);
    _log(l, 'p1');
    _log(l, 'p2', event: 'view_detail');
    expect(l.pending, hasLength(2));
    final id = l.pending.first['clientEventId'] as String;
    expect(
        RegExp(r'^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$')
            .hasMatch(id),
        isTrue);
    expect(l.pending.first['clientEventId'],
        isNot(l.pending.last['clientEventId']));

    await l.flush();
    expect(backend.calls, ['POST /interactions']);
    final body = jsonDecode(backend.requests.single.body) as Map;
    expect((body['events'] as List), hasLength(2));
    expect(l.pending, isEmpty);
    l.dispose();
  });

  test('dedupe key logs an entity once', () {
    final l = _logger(FakeBackend());
    _log(l, 'p1', dedupe: 'imp|home|p1');
    _log(l, 'p1', dedupe: 'imp|home|p1');
    expect(l.pending, hasLength(1));
    l.dispose();
  });

  test('reaching flushAt sends without waiting for the timer', () async {
    final backend = FakeBackend();
    final l = _logger(backend, flushAt: 3);
    _log(l, 'a');
    _log(l, 'b');
    _log(l, 'c');
    await Future<void>.delayed(Duration.zero);
    expect(backend.calls, ['POST /interactions']);
    l.dispose();
  });

  test('429 backs off and keeps the events; 400 drops them', () async {
    var now = DateTime(2026, 1, 1);
    final limited = FakeBackend({'POST /interactions': const FakeError(429)});
    final l = _logger(limited, now: () => now);
    _log(l, 'p1');
    await l.flush();
    expect(l.pending, hasLength(1));
    await l.flush(); // still inside the back-off window
    expect(limited.calls, hasLength(1));
    now = now.add(const Duration(minutes: 1));
    await l.flush();
    expect(limited.calls, hasLength(2));
    l.dispose();

    final bad = FakeBackend({'POST /interactions': const FakeError(400)});
    final d = _logger(bad);
    _log(d, 'p1');
    await d.flush();
    expect(d.pending, isEmpty);
    d.dispose();
  });
}
