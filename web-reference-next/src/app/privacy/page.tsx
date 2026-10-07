import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'Quyền riêng tư' };

export default function PrivacyPage() {
  return (
    <article className="section-container prose prose-stone max-w-3xl py-12">
      <h1>Quyền riêng tư</h1>
      <p>
        VivuGo chỉ dùng dữ liệu tài khoản và chuyến đi để cung cấp chức năng bạn yêu cầu. Thông tin
        xác thực do Firebase quản lý; frontend không lưu mật khẩu hay khóa bí mật.
      </p>
      <p>Bạn có thể đăng xuất bất cứ lúc nào để kết thúc phiên trên thiết bị hiện tại.</p>
    </article>
  );
}
