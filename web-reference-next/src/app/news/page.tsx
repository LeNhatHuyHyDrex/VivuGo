import Link from 'next/link';

/**
 * Editorial news surface. There is currently no news endpoint in the public API,
 * so this route deliberately communicates the unavailable state instead of
 * inventing articles or publication dates.
 */
export default function NewsPage() {
  return (
    <main className="reference-news-page min-h-[calc(100vh-5rem)] bg-[#f2f8f8]">
      <section className="reference-news-hero">
        <div className="section-container py-20 sm:py-28">
          <p className="text-sm font-bold uppercase tracking-[.18em] text-[#54e7d2]">VivuGo · Journal</p>
          <h1 className="mt-4 max-w-3xl text-4xl font-black uppercase leading-[.98] text-white sm:text-6xl">
            Câu chuyện<br />từ những chuyến đi
          </h1>
          <p className="mt-6 max-w-xl text-base leading-7 text-white/75 sm:text-lg">
            Những gợi ý, câu chuyện và cập nhật du lịch được tuyển chọn từ dữ liệu đã kiểm chứng.
          </p>
        </div>
      </section>

      <section className="section-container py-12 sm:py-16" aria-labelledby="news-empty-title">
        <div className="mx-auto max-w-2xl rounded-[2rem] border border-[#cfe8e5] bg-white p-8 text-center shadow-[0_18px_50px_rgba(16,65,73,.08)] sm:p-12">
          <div className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-[#dff5f1] text-2xl text-[#139f91]" aria-hidden="true">✦</div>
          <p className="mt-6 text-sm font-bold uppercase tracking-[.14em] text-[#16a996]">Đang chuẩn bị nội dung</p>
          <h2 id="news-empty-title" className="mt-3 text-2xl font-black text-[#143442] sm:text-3xl">
            Chưa có bài viết được xuất bản
          </h2>
          <p className="mt-4 leading-7 text-slate-600">
            VivuGo chưa có nguồn bài viết tin tức khả dụng ở thời điểm này. Khi dữ liệu được quản trị viên xuất bản, nội dung sẽ xuất hiện tại đây.
          </p>
          <Link href="/explore" className="btn-primary mt-7 inline-flex rounded-full bg-[#20c7b3] px-6 py-3">
            Tiếp tục khám phá →
          </Link>
        </div>
      </section>
    </main>
  );
}
