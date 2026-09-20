'use client';

import { useState } from 'react';

type Entry = {
  id: string;
  title: string;
  destination: string;
  author: string;
  duration: string;
  itemCount: number;
  likes: number;
  followers: number;
  rating?: number;
  liked: boolean;
  following: boolean;
  featured: boolean;
};

const initialEntries: Entry[] = [
  { id: 'community-1', title: 'Coastal mornings', destination: 'Quy Nhơn', author: 'Minh Anh', duration: '4 ngày · 3 đêm', itemCount: 11, likes: 128, followers: 42, rating: 4.8, liked: false, following: false, featured: true },
  { id: 'community-2', title: 'Đà Nẵng chậm rãi', destination: 'Đà Nẵng · Hội An', author: 'Hải Nam', duration: '3 ngày · 2 đêm', itemCount: 8, likes: 96, followers: 31, rating: 4.6, liked: true, following: false, featured: false },
  { id: 'community-3', title: 'Một ngày ở Huế', destination: 'Huế', author: 'Linh Chi', duration: '1 ngày', itemCount: 6, likes: 74, followers: 18, rating: 4.5, liked: false, following: true, featured: false },
];

function PinIcon() {
  return <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4 fill-none stroke-current stroke-2"><path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z" /><circle cx="12" cy="10" r="2.5" /></svg>;
}
function HeartIcon({ filled }: { filled: boolean }) {
  return <svg aria-hidden="true" viewBox="0 0 24 24" className={`h-5 w-5 ${filled ? 'fill-current' : 'fill-none'} stroke-current stroke-2`}><path d="M20.8 8.7c0 5.5-8.8 10.3-8.8 10.3S3.2 14.2 3.2 8.7A4.7 4.7 0 0 1 12 6.2a4.7 4.7 0 0 1 8.8 2.5Z" /></svg>;
}
function StarIcon() {
  return <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4 fill-current"><path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9L12 3Z" /></svg>;
}

export default function CommunityPage() {
  const [entries, setEntries] = useState(initialEntries);
  const [notice, setNotice] = useState('');
  const [reporting, setReporting] = useState<string | null>(null);
  const [reportReason, setReportReason] = useState('');

  function toggle(id: string, field: 'liked' | 'following') {
    setEntries((current) => current.map((entry) => {
      if (entry.id !== id) return entry;
      const active = !entry[field];
      return { ...entry, [field]: active, ...(field === 'liked' ? { likes: entry.likes + (active ? 1 : -1) } : { followers: entry.followers + (active ? 1 : -1) }) };
    }));
    const label = field === 'liked' ? ' lượt thích' : ' người theo dõi';
    setNotice(`${field === 'liked' ? 'Đã cập nhật lượt thích' : 'Đã cập nhật theo dõi'}${label ? '.' : ''}`);
  }

  function submitReport() {
    if (!reporting || reportReason.trim().length < 10) {
      setNotice('Vui lòng nhập ít nhất 10 ký tự để báo cáo có thể được xử lý.');
      return;
    }
    setNotice('Báo cáo đã được ghi nhận. Cảm ơn bạn đã giúp cộng đồng an toàn hơn.');
    setReporting(null);
    setReportReason('');
  }

  return (
    <main className="section-container py-10 sm:py-14">
      <header className="relative overflow-hidden rounded-2xl bg-vivugo-teal-700 px-6 py-9 text-white shadow-vivugo-md sm:px-10 sm:py-12">
        <div className="relative z-10 max-w-2xl">
          <p className="text-sm font-semibold tracking-[0.18em] text-vivugo-teal-100">VIVUGO COMMUNITY</p>
          <h1 className="mt-3 text-3xl font-bold tracking-tight sm:text-5xl">Đi đâu cũng có người đi trước.</h1>
          <p className="mt-4 max-w-xl text-base leading-7 text-vivugo-teal-100 sm:text-lg">Khám phá những lịch trình đã được cộng đồng chia sẻ, rồi biến hành trình phù hợp thành chuyến đi của riêng bạn.</p>
          <div className="mt-7 flex flex-wrap gap-3"><a href="/planner" className="rounded-lg bg-white px-5 py-3 text-sm font-semibold text-vivugo-teal-700 transition hover:bg-vivugo-teal-50">Tạo chuyến đi của tôi</a><a href="#feed" className="rounded-lg border border-vivugo-teal-300 px-5 py-3 text-sm font-semibold text-white transition hover:bg-vivugo-teal-600">Xem hành trình</a></div>
        </div>
        <div aria-hidden="true" className="absolute -right-16 -top-20 h-64 w-64 rounded-full border-[32px] border-vivugo-teal-500/40" />
        <div aria-hidden="true" className="absolute -bottom-24 right-24 h-44 w-44 rounded-full bg-vivugo-purple-500/40" />
      </header>

      <section id="feed" className="mt-10" aria-labelledby="feed-title">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between"><div><p className="text-sm font-semibold text-vivugo-purple-600">ĐÃ ĐƯỢC DUYỆT</p><h2 id="feed-title" className="mt-1 text-2xl font-bold text-vivugo-neutral-900">Hành trình đáng lưu</h2></div><p className="text-sm text-vivugo-neutral-500">Chia sẻ công khai sẽ qua bước kiểm duyệt trước khi xuất hiện.</p></div>
        {notice && <p className="mt-4 rounded-lg bg-vivugo-teal-50 p-3 text-sm text-vivugo-teal-800" role="status">{notice}</p>}
        <div className="mt-6 grid gap-5 lg:grid-cols-3">{entries.map((entry) => <article key={entry.id} className="card flex flex-col p-5"><div className={`flex h-36 items-end rounded-xl p-4 ${entry.featured ? 'bg-vivugo-purple-100' : 'bg-vivugo-sky-100'}`}><div><span className="badge badge-info bg-white/80"><PinIcon />{entry.destination}</span><h3 className="mt-2 text-xl font-bold text-vivugo-neutral-900">{entry.title}</h3></div></div><div className="mt-4 flex items-center justify-between text-sm"><div><p className="font-semibold text-vivugo-neutral-900">{entry.author}</p><p className="text-vivugo-neutral-500">{entry.duration} · {entry.itemCount} điểm</p></div><div className="flex items-center gap-1 text-vivugo-gold-700"><StarIcon /><span className="font-semibold">{entry.rating ?? 'Mới'}</span></div></div><div className="mt-5 flex items-center gap-2 border-t border-vivugo-neutral-200 pt-4"><button type="button" aria-pressed={entry.liked} onClick={() => toggle(entry.id, 'liked')} className={`flex min-h-11 flex-1 items-center justify-center gap-2 rounded-lg px-3 text-sm font-semibold transition ${entry.liked ? 'bg-vivugo-red-50 text-vivugo-red-700' : 'bg-vivugo-neutral-100 text-vivugo-neutral-700 hover:bg-vivugo-red-50 hover:text-vivugo-red-700'}`}><HeartIcon filled={entry.liked} />{entry.likes}</button><button type="button" aria-pressed={entry.following} onClick={() => toggle(entry.id, 'following')} className={`min-h-11 flex-1 rounded-lg px-3 text-sm font-semibold transition ${entry.following ? 'bg-vivugo-teal-50 text-vivugo-teal-700' : 'bg-vivugo-neutral-100 text-vivugo-neutral-700 hover:bg-vivugo-teal-50 hover:text-vivugo-teal-700'}`}>{entry.following ? 'Đang theo dõi' : 'Theo dõi'} <span className="font-normal">· {entry.followers}</span></button></div><div className="mt-2 flex items-center justify-between"><button type="button" className="btn-ghost px-2 text-sm" onClick={() => setNotice(`Mở chi tiết “${entry.title}”.`)}>Xem chi tiết</button><button type="button" className="btn-ghost px-2 text-sm text-vivugo-neutral-500" onClick={() => setReporting(entry.id)}>Báo cáo</button></div></article>)}</div>
      </section>

      {reporting && <div className="fixed inset-0 z-20 flex items-center justify-center bg-vivugo-neutral-900/40 p-4" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setReporting(null); }}><section role="dialog" aria-modal="true" aria-labelledby="report-title" className="w-full max-w-md rounded-2xl bg-white p-6 shadow-vivugo-lg"><div className="flex items-start justify-between gap-4"><div><p className="text-sm font-semibold text-vivugo-red-700">AN TOÀN CỘNG ĐỒNG</p><h2 id="report-title" className="mt-1 text-xl font-bold text-vivugo-neutral-900">Báo cáo nội dung</h2></div><button type="button" className="btn-ghost px-2" aria-label="Đóng hộp thoại" onClick={() => setReporting(null)}>Đóng</button></div><label htmlFor="report-reason" className="mt-5 block text-sm font-semibold text-vivugo-neutral-700">Lý do báo cáo</label><textarea id="report-reason" value={reportReason} onChange={(event) => setReportReason(event.target.value)} className="input-field mt-2 min-h-28 resize-y" placeholder="Mô tả điều cần được kiểm tra (ít nhất 10 ký tự)" /><p className="mt-2 text-xs text-vivugo-neutral-500">{reportReason.trim().length}/10 ký tự tối thiểu</p><div className="mt-5 flex justify-end gap-3"><button type="button" className="btn-secondary" onClick={() => setReporting(null)}>Hủy</button><button type="button" className="btn-danger" onClick={submitReport}>Gửi báo cáo</button></div></section></div>}
    </main>
  );
}
