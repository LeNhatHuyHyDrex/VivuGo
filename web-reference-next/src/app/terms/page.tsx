import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'Điều khoản' };

export default function TermsPage() {
  return (
    <article className="section-container prose prose-stone max-w-3xl py-12">
      <h1>Điều khoản sử dụng</h1>
      <p>
        Thông tin địa điểm, thời tiết và lịch trình mang tính hỗ trợ. Bạn nên kiểm tra lại giờ mở
        cửa, điều kiện thời tiết và chính sách của nhà cung cấp trước chuyến đi.
      </p>
      <p>Booking chỉ được xác nhận khi backend ghi nhận đúng trạng thái thanh toán.</p>
    </article>
  );
}
