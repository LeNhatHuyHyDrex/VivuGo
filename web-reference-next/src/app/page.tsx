import Link from 'next/link';

const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL || process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000/v1';
type Item = { id: string; slug: string; name: string; description?: string; location: { city: string; addressLine?: string }; media?: { url: string; alt?: string }[]; rating?: { avg: number; count: number }; cta?: { canBook: boolean } };

async function getItems(type: string, limit: number): Promise<Item[]> {
  try { const response = await fetch(`${API_BASE}/catalog/items?type=${type}&limit=${limit}`, { next: { revalidate: 60 } }); if (!response.ok) return []; return ((await response.json()) as { data?: Item[] }).data ?? []; } catch { return []; }
}

function ImageOrState({ item, className = '' }: { item: Item; className?: string }) {
  const media = item.media?.find((entry) => /^https?:\/\//.test(entry.url));
  return media ? <img src={media.url} alt={media.alt || item.name} className={`h-full w-full object-cover transition duration-500 group-hover:scale-[1.04] ${className}`} loading="lazy" /> : <div className={`home-media-empty ${className}`}><span>Ảnh đang chờ cập nhật</span></div>;
}

export default async function HomePage() {
  const [places, stays] = await Promise.all([getItems('PLACE', 6), getItems('ACCOMMODATION', 3)]);
  return (
    <main className="home-reference">
      <section className="home-welcome">
        <div className="section-container home-welcome-inner">
          <p className="home-overline">VivuGo · Khám phá Việt Nam</p>
          <h1>Khám phá điểm đến<br /><em>tuyệt vời & tận hưởng</em></h1>
          <p className="home-lede">Tìm cảm hứng, lên kế hoạch và lưu lại những nơi bạn muốn đến.</p>
          <form action="/explore" className="home-search" role="search"><span aria-hidden="true">⌕</span><input name="q" placeholder="Bạn muốn khám phá nơi nào?" /><button type="submit">Tìm kiếm</button></form>
          <div className="home-trust-row"><span>✦ Dữ liệu có nguồn</span><span>⌁ Gợi ý theo sở thích</span><span>◉ Hành trình của bạn</span></div>
        </div>
      </section>

      <section className="section-container home-content">
        <div className="home-section-heading"><div><p className="home-overline">Khám phá theo cách của bạn</p><h2>Điểm đến nổi bật</h2></div><Link href="/explore">Xem tất cả <span>→</span></Link></div>
        <div className="home-chips"><Link className="is-active" href="/explore">Tất cả</Link><Link href="/explore?type=PLACE">Thiên nhiên</Link><Link href="/explore?type=RESTAURANT">Ẩm thực</Link><Link href="/explore?type=ACCOMMODATION">Nghỉ dưỡng</Link><Link href="/explore?type=PLACE">Văn hóa & lịch sử</Link></div>
        {places.length === 0 ? <div className="home-empty">Chưa có điểm đến phù hợp từ catalog backend.</div> : <div className="home-place-grid">{places.slice(0, 3).map((item) => <Link key={item.id} href={`/places/${item.slug}`} className="home-place-card group"><div className="home-place-image"><ImageOrState item={item} /><span className="home-card-arrow">↗</span></div><div className="home-place-copy"><div><h3>{item.name}</h3><p>{item.location.city}{item.location.addressLine ? ` · ${item.location.addressLine}` : ''}</p></div>{item.rating && item.rating.count > 0 && <strong>★ {item.rating.avg.toFixed(1)}</strong>}</div></Link>)}</div>}
      </section>

      <section className="section-container home-stays"><div className="home-section-heading"><div><p className="home-overline">Ở lại lâu hơn</p><h2>Lưu trú được xác thực</h2></div><Link href="/accommodations">Xem tất cả <span>→</span></Link></div><div className="home-stay-grid">{stays.map((item) => <Link key={item.id} href={`/accommodations/${item.slug}`} className="home-stay-card group"><div className="home-stay-image"><ImageOrState item={item} /></div><div><h3>{item.name}</h3><p>{item.location.city}</p></div></Link>)}</div></section>
      <section className="section-container home-planner-cta"><div><p className="home-overline">VivuGo AI Planner</p><h2>Thiết kế hành trình<br /><em>của riêng bạn.</em></h2><p>Chọn nơi muốn đi, thời gian và phong cách. AI sẽ giải thích lịch trình dựa trên dữ liệu catalog.</p><Link href="/planner">Bắt đầu lập kế hoạch <span>→</span></Link></div><div className="home-cta-orbit" aria-hidden="true">✦</div></section>
    </main>
  );
}
