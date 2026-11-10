import 'package:flutter/material.dart';

import 'api_client.dart';

/// In-app notification inbox (API_CONTRACT §2.1).
///
/// Reads only the signed-in account's notifications — the backend resolves the
/// user from the bearer token, so no id is sent from the client. Pagination uses
/// the backend keyset cursor returned in `meta.nextCursor`.
class NotificationsScreen extends StatefulWidget {
  const NotificationsScreen({required this.apiClient, super.key});

  final ApiClient apiClient;

  @override
  State<NotificationsScreen> createState() => _NotificationsScreenState();
}

class _NotificationsScreenState extends State<NotificationsScreen> {
  static const int _pageSize = 20;

  List<Map<String, dynamic>> _items = <Map<String, dynamic>>[];
  String? _nextCursor;
  int _unreadCount = 0;
  bool _loading = true;
  bool _loadingMore = false;
  String? _markingId;
  String? _error;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final payload = await widget.apiClient.get('/me/notifications',
          query: const {'limit': '$_pageSize'});
      if (!mounted) return;
      setState(() {
        _items = _rowsOf(payload);
        _nextCursor = _metaOf(payload)['nextCursor'] as String?;
        _unreadCount = (_metaOf(payload)['unreadCount'] as num?)?.toInt() ?? 0;
        _loading = false;
      });
    } catch (exception) {
      if (!mounted) return;
      setState(() {
        _loading = false;
        _error = exception.toString();
      });
    }
  }

  Future<void> _loadMore() async {
    final cursor = _nextCursor;
    if (cursor == null || _loadingMore) return;
    setState(() {
      _loadingMore = true;
      _error = null;
    });
    try {
      final payload = await widget.apiClient.get('/me/notifications',
          query: {'limit': '$_pageSize', 'cursor': cursor});
      if (!mounted) return;
      setState(() {
        _items = <Map<String, dynamic>>[..._items, ..._rowsOf(payload)];
        _nextCursor = _metaOf(payload)['nextCursor'] as String?;
        _loadingMore = false;
      });
    } catch (exception) {
      if (!mounted) return;
      setState(() {
        _loadingMore = false;
        _error = exception.toString();
      });
    }
  }

  Future<void> _markRead(String id) async {
    setState(() => _markingId = id);
    try {
      await widget.apiClient.post('/me/notifications/$id/read');
      if (!mounted) return;
      setState(() {
        _items = _items
            .map((item) => item['id'] == id
                ? <String, dynamic>{
                    ...item,
                    'status': 'READ',
                    'readAt': DateTime.now().toIso8601String(),
                  }
                : item)
            .toList();
        if (_unreadCount > 0) _unreadCount -= 1;
      });
    } catch (exception) {
      if (mounted) setState(() => _error = exception.toString());
    } finally {
      if (mounted) setState(() => _markingId = null);
    }
  }

  static List<Map<String, dynamic>> _rowsOf(Map<String, dynamic> payload) =>
      (payload['data'] as List<dynamic>? ?? const <dynamic>[])
          .whereType<Map<String, dynamic>>()
          .toList();

  static Map<String, dynamic> _metaOf(Map<String, dynamic> payload) =>
      payload['meta'] as Map<String, dynamic>? ?? const <String, dynamic>{};

  bool _isUnread(Map<String, dynamic> item) =>
      item['readAt'] == null && item['status'] != 'READ';

  @override
  Widget build(BuildContext context) => Scaffold(
        appBar: AppBar(
          title: const Text('Thông báo',
              style: TextStyle(fontWeight: FontWeight.w700)),
          actions: [
            if (!_loading && _unreadCount > 0)
              Padding(
                padding: const EdgeInsets.symmetric(horizontal: 16),
                child: Center(
                    child: Text('$_unreadCount chưa đọc',
                        style: const TextStyle(
                            fontSize: 13, fontWeight: FontWeight.w600))),
              ),
            IconButton(
              key: const Key('notifications-refresh'),
              tooltip: 'Tải lại',
              onPressed: _loading ? null : _load,
              icon: const Icon(Icons.refresh),
            ),
          ],
        ),
        body: _loading
            ? const Center(child: CircularProgressIndicator())
            : _error != null && _items.isEmpty
                ? _ErrorState(message: _error!, onRetry: _load)
                : _items.isEmpty
                    ? const Center(
                        child: Padding(
                          padding: EdgeInsets.all(24),
                          child: Text('Chưa có thông báo nào.'),
                        ),
                      )
                    : ListView(
                        padding: const EdgeInsets.all(16),
                        children: [
                          if (_error != null)
                            Padding(
                              padding: const EdgeInsets.only(bottom: 12),
                              child: Text(_error!,
                                  style: TextStyle(
                                      color: Theme.of(context).colorScheme.error)),
                            ),
                          for (final item in _items)
                            _NotificationCard(
                              item: item,
                              unread: _isUnread(item),
                              busy: _markingId == item['id'],
                              onMarkRead: () =>
                                  _markRead('${item['id']}'),
                            ),
                          if (_nextCursor != null)
                            Padding(
                              padding: const EdgeInsets.only(top: 8),
                              child: OutlinedButton(
                                key: const Key('notifications-load-more'),
                                onPressed: _loadingMore ? null : _loadMore,
                                child: Text(
                                    _loadingMore ? 'Đang tải…' : 'Tải thêm'),
                              ),
                            ),
                        ],
                      ),
      );
}

class _NotificationCard extends StatelessWidget {
  const _NotificationCard({
    required this.item,
    required this.unread,
    required this.busy,
    required this.onMarkRead,
  });

  final Map<String, dynamic> item;
  final bool unread;
  final bool busy;
  final VoidCallback onMarkRead;

  @override
  Widget build(BuildContext context) {
    final title = item['title'] as String? ?? '${item['type'] ?? 'Thông báo'}';
    final body = item['body'] as String?;
    final createdAt = item['createdAt'] as String? ?? '';
    return Card(
      margin: const EdgeInsets.only(bottom: 12),
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Row(children: [
            if (unread)
              Container(
                width: 8,
                height: 8,
                margin: const EdgeInsets.only(right: 8),
                decoration: const BoxDecoration(
                    color: Color(0xFF0B5C46), shape: BoxShape.circle),
              ),
            Expanded(
              child: Text(title,
                  style: const TextStyle(
                      fontSize: 16, fontWeight: FontWeight.w700)),
            ),
          ]),
          if (body != null)
            Padding(
                padding: const EdgeInsets.only(top: 6),
                child: Text(body, style: const TextStyle(color: Color(0xFF4A4A44)))),
          Padding(
            padding: const EdgeInsets.only(top: 8),
            child: Text('$createdAt${unread ? ' · Chưa đọc' : ' · Đã đọc'}',
                style: const TextStyle(fontSize: 12, color: Color(0xFF6E6E66))),
          ),
          if (unread)
            Align(
              alignment: Alignment.centerRight,
              child: TextButton(
                onPressed: busy ? null : onMarkRead,
                child: Text(busy ? 'Đang lưu…' : 'Đánh dấu đã đọc'),
              ),
            ),
        ]),
      ),
    );
  }
}

class _ErrorState extends StatelessWidget {
  const _ErrorState({required this.message, required this.onRetry});

  final String message;
  final VoidCallback onRetry;

  @override
  Widget build(BuildContext context) => Center(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: Column(mainAxisSize: MainAxisSize.min, children: [
            const Icon(Icons.notifications_off_outlined, size: 42),
            const SizedBox(height: 12),
            Text(message, textAlign: TextAlign.center),
            const SizedBox(height: 12),
            FilledButton(onPressed: onRetry, child: const Text('Thử lại')),
          ]),
        ),
      );
}
