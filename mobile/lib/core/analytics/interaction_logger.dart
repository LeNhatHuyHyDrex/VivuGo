import 'dart:async';
import 'dart:math';

import 'package:flutter/widgets.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../api/api_client.dart';
import '../providers.dart';

/// Best-effort interaction logging (`POST /v1/interactions`).
///
/// Never throws and never blocks the UI. Events from guests are dropped.
/// Only client-owned events are sent (`impression`, `view_detail`, `dismiss`,
/// `survey_like`, `survey_dislike`); the server logs favorite / add_to_trip /
/// book / reserve / review itself.
class InteractionLogger {
  InteractionLogger({
    required ApiClient api,
    required bool Function() isSignedIn,
    this.flushInterval = const Duration(seconds: 5),
    this.flushAt = 20,
    this.backoff = const Duration(seconds: 30),
    DateTime Function()? now,
    Random? random,
  })  : _api = api,
        _isSignedIn = isSignedIn,
        _now = now ?? DateTime.now,
        _random = random ?? Random.secure();

  static const int maxBatch = 50;
  static const int maxQueue = 200;

  final ApiClient _api;
  final bool Function() _isSignedIn;
  final DateTime Function() _now;
  final Random _random;
  final Duration flushInterval;
  final int flushAt;
  final Duration backoff;

  final List<Map<String, dynamic>> _queue = [];
  final Set<String> _seen = {};
  Timer? _timer;
  DateTime? _blockedUntil;
  bool _inFlight = false;
  bool _disposed = false;

  /// Events waiting to be sent (copy).
  List<Map<String, dynamic>> get pending => List.unmodifiable(_queue);

  /// Random UUID v4.
  String newClientEventId() {
    final b = List<int>.generate(16, (_) => _random.nextInt(256));
    b[6] = (b[6] & 0x0f) | 0x40;
    b[8] = (b[8] & 0x3f) | 0x80;
    String h(int from, int to) => b
        .sublist(from, to)
        .map((x) => x.toRadixString(16).padLeft(2, '0'))
        .join();
    return '${h(0, 4)}-${h(4, 6)}-${h(6, 8)}-${h(8, 10)}-${h(10, 16)}';
  }

  /// Queues one event. [dedupeKey] drops repeats of the same key for the app run.
  void log({
    required String entityType,
    required String entityId,
    required String event,
    String? surface,
    Map<String, dynamic>? context,
    String? dedupeKey,
    String? modelVersion,
  }) {
    try {
      if (_disposed || entityId.isEmpty || !_isSignedIn()) return;
      if (dedupeKey != null && !_seen.add(dedupeKey)) return;
      if (_queue.length >= maxQueue) _queue.removeAt(0);
      _queue.add({
        'entityType': entityType,
        'entityId': entityId,
        'event': event,
        if (surface != null) 'surface': surface,
        if (modelVersion != null) 'modelVersion': modelVersion,
        if (context != null && context.isNotEmpty) 'context': context,
        'clientEventId': newClientEventId(),
      });
      if (_queue.length >= flushAt) {
        unawaited(flush());
      } else {
        _schedule();
      }
    } catch (_) {
      // logging must never break the UI
    }
  }

  void _schedule() {
    if (_timer != null || _disposed) return;
    _timer = Timer(flushInterval, () {
      _timer = null;
      unawaited(flush());
    });
  }

  /// Sends up to [maxBatch] queued events. Safe to call at any time.
  Future<void> flush() async {
    _timer?.cancel();
    _timer = null;
    try {
      if (_disposed || _inFlight || _queue.isEmpty || !_isSignedIn()) return;
      final blocked = _blockedUntil;
      if (blocked != null && _now().isBefore(blocked)) {
        _schedule();
        return;
      }
      _inFlight = true;
      final batch = _queue.take(maxBatch).toList();
      _queue.removeRange(0, batch.length);
      try {
        await _api.post('/interactions', {'events': batch});
      } on ApiException catch (e) {
        if (e.statusCode == 429 || e.statusCode == 0 || e.statusCode >= 500) {
          // Back off and keep the events for later (bounded by maxQueue).
          _blockedUntil = _now().add(backoff);
          _queue.insertAll(0, batch);
          while (_queue.length > maxQueue) {
            _queue.removeLast();
          }
        }
        // other 4xx: drop the batch
      } catch (_) {
        // unexpected error: drop, never throw
      } finally {
        _inFlight = false;
      }
      if (_queue.isNotEmpty && !_disposed) _schedule();
    } catch (_) {
      _inFlight = false;
    }
  }

  /// Forget everything queued (sign-out).
  void clear() {
    _queue.clear();
    _seen.clear();
  }

  void dispose() {
    _disposed = true;
    _timer?.cancel();
    _timer = null;
  }
}

class _LifecycleFlush with WidgetsBindingObserver {
  _LifecycleFlush(this._logger);
  final InteractionLogger _logger;

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.paused ||
        state == AppLifecycleState.inactive ||
        state == AppLifecycleState.hidden) {
      unawaited(_logger.flush());
    }
  }
}

final interactionLoggerProvider = Provider<InteractionLogger>((ref) {
  final logger = InteractionLogger(
    api: ref.watch(apiClientProvider),
    isSignedIn: () => ref.read(sessionProvider).isAuthenticated,
  );
  final observer = _LifecycleFlush(logger);
  WidgetsBinding.instance.addObserver(observer);
  ref.listen<bool>(
    sessionProvider.select((s) => s.isAuthenticated),
    (prev, next) {
      if (!next) logger.clear();
    },
  );
  ref.onDispose(() {
    WidgetsBinding.instance.removeObserver(observer);
    logger.dispose();
  });
  return logger;
});

/// Wraps a list item; logs one `impression` when the item has been built,
/// and at least half on screen, for 1 s. Cheap: one timer per built item,
/// cancelled on dispose; the logger de-duplicates per surface + entity.
class ImpressionTracker extends ConsumerStatefulWidget {
  const ImpressionTracker({
    super.key,
    required this.entityType,
    required this.entityId,
    required this.surface,
    this.city,
    this.position,
    this.requestId,
    this.modelVersion,
    required this.child,
  });

  final String entityType;
  final String entityId;
  final String surface;
  final String? city;
  final int? position;
  final String? requestId;
  final String? modelVersion;
  final Widget child;

  @override
  ConsumerState<ImpressionTracker> createState() => _ImpressionTrackerState();
}

class _ImpressionTrackerState extends ConsumerState<ImpressionTracker> {
  Timer? _timer;

  @override
  void initState() {
    super.initState();
    _timer = Timer(const Duration(seconds: 1), _fire);
  }

  @override
  void dispose() {
    _timer?.cancel();
    super.dispose();
  }

  bool _halfVisible() {
    final box = context.findRenderObject();
    if (box is! RenderBox || !box.hasSize || !box.attached) return false;
    final view = View.maybeOf(context);
    if (view == null) return true;
    final screen = view.physicalSize / view.devicePixelRatio;
    final rect = box.localToGlobal(Offset.zero) & box.size;
    final visible = rect.intersect(Offset.zero & screen);
    if (visible.isEmpty) return false;
    final area = rect.width * rect.height;
    if (area <= 0) return false;
    return (visible.width * visible.height) / area >= 0.5;
  }

  void _fire() {
    if (!mounted || !_halfVisible()) return;
    ref.read(interactionLoggerProvider).log(
          entityType: widget.entityType,
          entityId: widget.entityId,
          event: 'impression',
          surface: widget.surface,
          modelVersion: widget.modelVersion,
          context: {
            if (widget.city != null && widget.city!.isNotEmpty)
              'city': widget.city,
            if (widget.position != null) 'position': widget.position,
            if (widget.requestId != null) 'rec_request_id': widget.requestId,
          },
          dedupeKey:
              'imp|${widget.surface}|${widget.requestId}|${widget.entityId}',
        );
  }

  @override
  Widget build(BuildContext context) => widget.child;
}
