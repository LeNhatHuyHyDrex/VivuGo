import 'package:intl/intl.dart';

final _vnd = NumberFormat.decimalPattern('vi_VN');

/// `1250000` -> `1.250.000đ`. VND has no minor unit: never divide by 100.
String formatVnd(num? amount, {String fallback = 'Liên hệ'}) {
  if (amount == null || !amount.isFinite) return fallback;
  return '${_vnd.format(amount.round())}đ';
}

/// `1250000` -> `1,3tr`, `350000` -> `350k` for tight chips.
String formatVndCompact(num? amount, {String fallback = '—'}) {
  if (amount == null || !amount.isFinite) return fallback;
  if (amount >= 1000000) {
    final m = amount / 1000000;
    return '${m.toStringAsFixed(m >= 10 ? 0 : 1).replaceAll('.', ',')}tr';
  }
  if (amount >= 1000) return '${(amount / 1000).round()}k';
  return '${amount.round()}đ';
}

String formatDate(DateTime? date, {String pattern = 'dd/MM/yyyy'}) =>
    date == null ? '' : DateFormat(pattern, 'vi_VN').format(date);

String formatDateTime(DateTime? date) =>
    formatDate(date, pattern: 'HH:mm, dd/MM/yyyy');

/// "Thứ 2, 14/10"
String formatWeekday(DateTime date) {
  const names = ['Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7', 'CN'];
  return '${names[date.weekday - 1]}, ${DateFormat('dd/MM').format(date)}';
}

/// "vừa xong", "5 phút trước", "3 ngày trước", then a date.
String timeAgo(DateTime? date) {
  if (date == null) return '';
  final diff = DateTime.now().difference(date);
  if (diff.inMinutes < 1) return 'vừa xong';
  if (diff.inHours < 1) return '${diff.inMinutes} phút trước';
  if (diff.inDays < 1) return '${diff.inHours} giờ trước';
  if (diff.inDays < 7) return '${diff.inDays} ngày trước';
  return formatDate(date);
}

String formatRating(num? rating) =>
    rating == null ? '—' : rating.toStringAsFixed(1).replaceAll('.', ',');

/// ISO date (yyyy-MM-dd) for API query params.
String isoDate(DateTime date) => DateFormat('yyyy-MM-dd').format(date);
