import 'package:flutter/material.dart';

import 'api_client.dart';
import 'session.dart';

class MobileBookingFlow extends StatefulWidget {
  const MobileBookingFlow({
    required this.apiClient,
    required this.session,
    required this.accommodationId,
    required this.accommodationName,
    super.key,
  });

  final ApiClient apiClient;
  final SessionController session;
  final String accommodationId;
  final String accommodationName;

  @override
  State<MobileBookingFlow> createState() => _MobileBookingFlowState();
}

class _MobileBookingFlowState extends State<MobileBookingFlow> {
  DateTime checkIn = DateTime.now().add(const Duration(days: 14));
  DateTime checkOut = DateTime.now().add(const Duration(days: 16));
  List<Map<String, dynamic>> rooms = <Map<String, dynamic>>[];
  Map<String, dynamic>? selectedRoom;
  Map<String, dynamic>? availability;
  Map<String, dynamic>? booking;
  Map<String, dynamic>? payment;
  bool loadingRooms = true;
  bool loadingQuote = false;
  bool submitting = false;
  bool refreshingPayment = false;
  String? error;
  int roomsCount = 1;
  int adults = 2;
  int children = 0;
  final guestName = TextEditingController();
  final guestEmail = TextEditingController();
  final specialRequest = TextEditingController();

  @override
  void initState() {
    super.initState();
    guestEmail.text = widget.session.profile?.email ?? '';
    _loadRooms();
  }

  @override
  void dispose() {
    guestName.dispose();
    guestEmail.dispose();
    specialRequest.dispose();
    super.dispose();
  }

  String _date(DateTime value) =>
      '${value.year.toString().padLeft(4, '0')}-${value.month.toString().padLeft(2, '0')}-${value.day.toString().padLeft(2, '0')}';

  Future<void> _loadRooms() async {
    setState(() {
      loadingRooms = true;
      error = null;
    });
    try {
      final payload = await widget.apiClient
          .get('/accommodations/${widget.accommodationId}/room-types');
      final raw = payload['data'];
      final next = raw is List
          ? raw.whereType<Map<String, dynamic>>().toList()
          : <Map<String, dynamic>>[];
      if (!mounted) return;
      setState(() {
        rooms = next;
        selectedRoom = next.isEmpty ? null : next.first;
        loadingRooms = false;
      });
      if (selectedRoom != null) await _quote();
    } catch (exception) {
      if (!mounted) return;
      setState(() {
        loadingRooms = false;
        error = exception.toString();
      });
    }
  }

  Future<void> _quote() async {
    final room = selectedRoom;
    if (room == null) return;
    setState(() {
      loadingQuote = true;
      error = null;
      availability = null;
    });
    try {
      final payload = await widget.apiClient.get(
        '/accommodations/${room['id']}/availability',
        query: {
          'check_in': _date(checkIn),
          'check_out': _date(checkOut),
          'rooms': '$roomsCount',
        },
      );
      if (!mounted) return;
      setState(() {
        availability = payload['data'] as Map<String, dynamic>?;
        loadingQuote = false;
      });
    } catch (exception) {
      if (!mounted) return;
      setState(() {
        loadingQuote = false;
        error = exception.toString();
      });
    }
  }

  Future<void> _chooseDates() async {
    final picked = await showDateRangePicker(
      context: context,
      firstDate: DateTime.now(),
      lastDate: DateTime.now().add(const Duration(days: 730)),
      initialDateRange: DateTimeRange(start: checkIn, end: checkOut),
      helpText: 'Chọn thời gian lưu trú',
    );
    if (picked == null) return;
    setState(() {
      checkIn = picked.start;
      checkOut = picked.end;
    });
    await _quote();
  }

  Future<void> _createBooking() async {
    if (!widget.session.isAuthenticated) {
      setState(() => error = 'Bạn cần đăng nhập để đặt phòng.');
      return;
    }
    if (selectedRoom == null || availability?['available'] != true) {
      setState(
          () => error = 'Phòng chưa được xác nhận còn trống cho ngày đã chọn.');
      return;
    }
    if (guestName.text.trim().isEmpty || guestEmail.text.trim().isEmpty) {
      setState(() => error = 'Vui lòng nhập tên và email người lưu trú.');
      return;
    }
    setState(() {
      submitting = true;
      error = null;
    });
    try {
      final idempotency =
          'mobile-booking-${DateTime.now().microsecondsSinceEpoch}';
      final created = await widget.apiClient.post(
        '/bookings',
        {
          'accommodation_id': widget.accommodationId,
          'room_type_id': selectedRoom!['id'],
          'check_in': _date(checkIn),
          'check_out': _date(checkOut),
          'adults': adults,
          'children': children,
          'rooms_count': roomsCount,
          'guest_name': guestName.text.trim(),
          'guest_email': guestEmail.text.trim(),
          'special_request': specialRequest.text.trim(),
        },
        {'Idempotency-Key': idempotency},
      );
      if (!mounted) return;
      setState(() {
        booking = created['data'] as Map<String, dynamic>?;
        submitting = false;
      });
    } catch (exception) {
      if (!mounted) return;
      setState(() {
        submitting = false;
        error = exception.toString();
      });
    }
  }

  Future<void> _completeSandboxPayment() async {
    final current = booking;
    if (current == null) return;
    setState(() {
      submitting = true;
      error = null;
    });
    try {
      final created = await widget.apiClient.post(
          '/payments',
          {'booking_id': current['id'], 'provider': 'MOCK'},
          {'Idempotency-Key': 'mobile-payment-${current['id']}'});
      final paymentData = created['data'] as Map<String, dynamic>?;
      if (paymentData == null) {
        throw StateError('Payment response missing data.');
      }
      if (!mounted) return;
      setState(() => payment = paymentData);
      await widget.apiClient
          .post('/payments/${paymentData['id']}/simulate-success');
      await _refreshPayment(paymentData['id'] as String, confirm: true);
      if (mounted) setState(() => submitting = false);
    } catch (exception) {
      if (!mounted) return;
      setState(() {
        submitting = false;
        error = exception.toString();
      });
    }
  }

  Future<void> _refreshPayment(String paymentId, {bool confirm = false}) async {
    final currentBooking = booking;
    if (currentBooking == null) return;
    setState(() => refreshingPayment = true);
    try {
      final paymentResponse =
          await widget.apiClient.get('/payments/$paymentId');
      final paymentData = paymentResponse['data'] as Map<String, dynamic>?;
      if (paymentData == null) {
        throw StateError('Payment response missing data.');
      }
      final bookingResponse =
          await widget.apiClient.get('/bookings/${currentBooking['id']}');
      final latestBooking = bookingResponse['data'] as Map<String, dynamic>?;
      if (latestBooking == null) {
        throw StateError('Booking response missing data.');
      }
      var resolvedBooking = latestBooking;
      if (confirm &&
          paymentData['status'] == 'SUCCESS' &&
          latestBooking['status'] == 'PAID') {
        final confirmed = await widget.apiClient
            .post('/bookings/${currentBooking['id']}/confirm');
        resolvedBooking =
            confirmed['data'] as Map<String, dynamic>? ?? latestBooking;
      }
      if (!mounted) return;
      setState(() {
        payment = paymentData;
        booking = resolvedBooking;
        refreshingPayment = false;
      });
    } catch (exception) {
      if (!mounted) return;
      setState(() {
        refreshingPayment = false;
        error = exception.toString();
      });
    }
  }

  String _paymentStateLabel() {
    switch ('${payment?['status'] ?? 'PENDING'}'.toUpperCase()) {
      case 'SUCCESS':
        return 'Thanh toán thành công · Booking đã xác nhận';
      case 'FAILED':
        return 'Thanh toán thất bại · Vui lòng thử lại';
      case 'EXPIRED':
        return 'Thanh toán đã hết hạn · Vui lòng tạo giao dịch mới';
      case 'PROCESSING':
        return 'Đang chờ backend xác nhận thanh toán';
      default:
        return 'Đang chờ thanh toán';
    }
  }

  Widget _paymentCard() {
    final currentPayment = payment;
    if (currentPayment == null) return const SizedBox.shrink();
    final status = '${currentPayment['status'] ?? 'PENDING'}'.toUpperCase();
    final isSuccess = status == 'SUCCESS' && booking?['status'] == 'CONFIRMED';
    final isTerminalFailure = status == 'FAILED' || status == 'EXPIRED';
    return Card(
      color: isSuccess
          ? const Color(0xFFEAF7F0)
          : isTerminalFailure
              ? const Color(0xFFFFF3E8)
              : Colors.white,
      child: Padding(
        padding: const EdgeInsets.all(12),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text(_paymentStateLabel(),
              style: const TextStyle(fontWeight: FontWeight.w800)),
          if (currentPayment['qrPayload'] != null) ...[
            const SizedBox(height: 8),
            const Text('Mã QR thanh toán sandbox',
                style: TextStyle(fontWeight: FontWeight.w700)),
            const SizedBox(height: 8),
            _SandboxQrFallback(payload: '${currentPayment['qrPayload']}'),
            const SizedBox(height: 8),
            const Text('Payload (dùng để đối chiếu trong sandbox):'),
            SelectableText('${currentPayment['qrPayload']}'),
          ],
          const SizedBox(height: 8),
          OutlinedButton.icon(
            onPressed: refreshingPayment
                ? null
                : () => _refreshPayment('${currentPayment['id']}'),
            icon: const Icon(Icons.refresh),
            label: Text(
                refreshingPayment ? 'Đang kiểm tra…' : 'Kiểm tra trạng thái'),
          ),
        ]),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final total = availability?['total'] as Map<String, dynamic>?;
    final isConfirmed = booking?['status'] == 'CONFIRMED';
    return Scaffold(
      appBar: AppBar(
          title: const Text('Đặt phòng',
              style: TextStyle(fontWeight: FontWeight.w800))),
      body: loadingRooms
          ? const Center(child: CircularProgressIndicator())
          : RefreshIndicator(
              onRefresh: _loadRooms,
              child: ListView(
                padding: const EdgeInsets.fromLTRB(16, 8, 16, 32),
                children: [
                  Text(widget.accommodationName,
                      style: const TextStyle(
                          fontSize: 24, fontWeight: FontWeight.w800)),
                  const SizedBox(height: 6),
                  const Text(
                      'Giá và tình trạng phòng được lấy trực tiếp từ backend.',
                      style: TextStyle(color: Color(0xFF6E6E66))),
                  const SizedBox(height: 20),
                  if (rooms.isEmpty)
                    _notice(Icons.hotel_outlined, 'Chưa có loại phòng bookable',
                        'Nơi lưu trú này hiện chưa có inventory được xác minh để đặt trực tiếp.')
                  else ...[
                    _sectionTitle('1. Chọn loại phòng'),
                    RadioGroup<String>(
                      groupValue: selectedRoom?['id']?.toString(),
                      onChanged: (value) {
                        final room =
                            rooms.cast<Map<String, dynamic>?>().firstWhere(
                                  (entry) => entry?['id']?.toString() == value,
                                  orElse: () => null,
                                );
                        if (room == null) return;
                        setState(() {
                          selectedRoom = room;
                          availability = null;
                        });
                        _quote();
                      },
                      child: Column(children: rooms.map(_roomCard).toList()),
                    ),
                    const SizedBox(height: 16),
                    _sectionTitle('2. Ngày và số lượng'),
                    Card(
                      child: ListTile(
                        leading: const Icon(Icons.date_range_outlined),
                        title: Text('${_date(checkIn)} → ${_date(checkOut)}'),
                        subtitle: Text(
                            '$roomsCount phòng · $adults người lớn · $children trẻ em'),
                        trailing: IconButton(
                            tooltip: 'Đổi ngày',
                            onPressed: _chooseDates,
                            icon: const Icon(Icons.edit_calendar_outlined)),
                      ),
                    ),
                    Row(children: [
                      Expanded(
                          child: _stepper('Phòng', roomsCount, (value) {
                        setState(() => roomsCount = value);
                        _quote();
                      })),
                      const SizedBox(width: 8),
                      Expanded(
                          child: _stepper('Người lớn', adults, (value) {
                        setState(() => adults = value);
                      })),
                    ]),
                    const SizedBox(height: 8),
                    if (loadingQuote) const LinearProgressIndicator(),
                    if (availability != null)
                      _availabilityCard(availability!, total),
                    const SizedBox(height: 16),
                    _sectionTitle('3. Thông tin người lưu trú'),
                    TextField(
                        controller: guestName,
                        decoration: const InputDecoration(
                            labelText: 'Họ tên',
                            prefixIcon: Icon(Icons.person_outline))),
                    const SizedBox(height: 10),
                    TextField(
                        controller: guestEmail,
                        keyboardType: TextInputType.emailAddress,
                        decoration: const InputDecoration(
                            labelText: 'Email',
                            prefixIcon: Icon(Icons.mail_outline))),
                    const SizedBox(height: 10),
                    TextField(
                        controller: specialRequest,
                        maxLines: 2,
                        decoration: const InputDecoration(
                            labelText: 'Ghi chú (không bắt buộc)',
                            prefixIcon: Icon(Icons.notes_outlined))),
                    const SizedBox(height: 16),
                    if (booking == null)
                      FilledButton.icon(
                          onPressed: submitting ? null : _createBooking,
                          icon: const Icon(Icons.lock_outline),
                          label: Text(submitting
                              ? 'Đang tạo booking…'
                              : 'Giữ phòng và tiếp tục'))
                    else ...[
                      _notice(Icons.check_circle_outline, 'Booking đã được tạo',
                          'Mã booking: ${booking!['bookingCode'] ?? booking!['id'] ?? 'Không rõ'}\nTrạng thái hiện tại: ${booking!['status'] ?? 'PENDING_PAYMENT'}'),
                      const SizedBox(height: 12),
                      if (!isConfirmed && payment == null)
                        FilledButton.icon(
                            onPressed:
                                submitting ? null : _completeSandboxPayment,
                            icon: const Icon(Icons.payments_outlined),
                            label: Text(submitting
                                ? 'Đang tạo giao dịch…'
                                : 'Tạo thanh toán sandbox'))
                      else
                        const _SuccessCard(),
                      if (payment != null) _paymentCard(),
                    ],
                  ],
                  if (error != null)
                    Padding(
                        padding: const EdgeInsets.only(top: 16),
                        child: _notice(
                            Icons.error_outline, 'Chưa thể tiếp tục', error!)),
                ],
              ),
            ),
    );
  }

  Widget _roomCard(Map<String, dynamic> room) {
    final selected = selectedRoom?['id'] == room['id'];
    final price = room['basePriceMinor'];
    return Card(
      color: selected ? const Color(0xFFEAF7F0) : Colors.white,
      child: RadioListTile<String>(
        value: '${room['id']}',
        title: Text('${room['name'] ?? 'Phòng lưu trú'}',
            style: const TextStyle(fontWeight: FontWeight.w800)),
        subtitle: Text(
            '${room['description'] ?? 'Thông tin phòng từ đối tác'}\nTối đa ${room['maxOccupancy'] ?? '—'} khách · ${price is num ? '${price.toStringAsFixed(0)} ${room['currency'] ?? 'VND'}' : 'Giá theo backend'}'),
        isThreeLine: true,
      ),
    );
  }

  Widget _availabilityCard(
      Map<String, dynamic> data, Map<String, dynamic>? total) {
    final available = data['available'] == true;
    return Card(
        color: available ? const Color(0xFFEAF7F0) : const Color(0xFFFFF3E8),
        child: ListTile(
            leading: Icon(
                available
                    ? Icons.verified_outlined
                    : Icons.warning_amber_outlined,
                color: available ? const Color(0xFF0B5C46) : Colors.deepOrange),
            title: Text(
                available
                    ? 'Còn phòng cho ngày đã chọn'
                    : 'Không đủ phòng cho ngày đã chọn',
                style: const TextStyle(fontWeight: FontWeight.w800)),
            subtitle: Text(total == null
                ? 'Backend chưa trả tổng tiền.'
                : 'Tạm tính: ${total['formatted'] ?? total['amountMinor'] ?? '—'}')));
  }

  Widget _stepper(String label, int value, ValueChanged<int> onChanged) => Card(
          child: Row(children: [
        Expanded(
            child: Padding(
                padding: const EdgeInsets.only(left: 12),
                child: Text('$label\n$value',
                    style: const TextStyle(fontWeight: FontWeight.w700)))),
        IconButton(
            onPressed: value > 1 ? () => onChanged(value - 1) : null,
            icon: const Icon(Icons.remove_circle_outline)),
        IconButton(
            onPressed: () => onChanged(value + 1),
            icon: const Icon(Icons.add_circle_outline))
      ]));

  Widget _sectionTitle(String text) => Padding(
      padding: const EdgeInsets.only(bottom: 8),
      child: Text(text,
          style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w800)));

  Widget _notice(IconData icon, String title, String message) => Card(
      child: ListTile(
          leading: Icon(icon, color: const Color(0xFF0B5C46)),
          title:
              Text(title, style: const TextStyle(fontWeight: FontWeight.w800)),
          subtitle: Text(message)));
}

class _SuccessCard extends StatelessWidget {
  const _SuccessCard();
  @override
  Widget build(BuildContext context) => const Card(
      color: Color(0xFFEAF7F0),
      child: ListTile(
          leading: Icon(Icons.verified, color: Color(0xFF0B5C46)),
          title: Text('Đặt phòng đã xác nhận',
              style: TextStyle(fontWeight: FontWeight.w800)),
          subtitle: Text(
              'Trạng thái này được backend xác nhận sau thanh toán sandbox local.')));
}

class _SandboxQrFallback extends StatelessWidget {
  const _SandboxQrFallback({required this.payload});

  final String payload;

  @override
  Widget build(BuildContext context) {
    final seed = payload.codeUnits
        .fold<int>(0, (value, code) => (value * 31 + code) & 0x7fffffff);
    return Container(
      width: 176,
      height: 176,
      padding: const EdgeInsets.all(12),
      color: Colors.white,
      child: CustomPaint(painter: _SandboxQrPainter(seed)),
    );
  }
}

class _SandboxQrPainter extends CustomPainter {
  const _SandboxQrPainter(this.seed);

  final int seed;

  @override
  void paint(Canvas canvas, Size size) {
    const cells = 21;
    final cell = size.width / cells;
    final paint = Paint()..color = Colors.black;
    bool dark(int row, int column) {
      final value = (seed + row * 37 + column * 17 + row * column * 3) & 1;
      return value == 0;
    }

    void finder(int left, int top) {
      for (var row = 0; row < 7; row++) {
        for (var column = 0; column < 7; column++) {
          final edge = row == 0 || row == 6 || column == 0 || column == 6;
          final center = row >= 2 && row <= 4 && column >= 2 && column <= 4;
          if (edge || center) {
            canvas.drawRect(
                Rect.fromLTWH(
                    (left + column) * cell, (top + row) * cell, cell, cell),
                paint);
          }
        }
      }
    }

    for (var row = 0; row < cells; row++) {
      for (var column = 0; column < cells; column++) {
        final inFinder = (row < 7 && column < 7) ||
            (row < 7 && column >= cells - 7) ||
            (row >= cells - 7 && column < 7);
        if (!inFinder && dark(row, column)) {
          canvas.drawRect(
              Rect.fromLTWH(column * cell, row * cell, cell, cell), paint);
        }
      }
    }
    finder(0, 0);
    finder(cells - 7, 0);
    finder(0, cells - 7);
  }

  @override
  bool shouldRepaint(_SandboxQrPainter oldDelegate) => oldDelegate.seed != seed;
}
