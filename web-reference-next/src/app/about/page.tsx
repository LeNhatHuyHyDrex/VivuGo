import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'Giới thiệu' };

export default function AboutPage() {
  return (
    <article className="section-container prose prose-stone max-w-3xl py-12">
      <h1>Giới thiệu VivuGo</h1>
      <p>
        VivuGo là nền tảng hỗ trợ khám phá Việt Nam, lập lịch trình có nguồn và quản lý chuyến đi
        trong một trải nghiệm thống nhất.
      </p>
      <p>
        Gợi ý tự động luôn đi kèm dữ liệu nền, trạng thái cập nhật và quyền chỉnh sửa của người
        dùng.
      </p>
    </article>
  );
}
