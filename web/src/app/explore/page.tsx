import Link from 'next/link';

type ExploreItem = {
  id: string;
  name: string;
  type: 'Địa điểm' | 'Lưu trú' | 'Nhà hàng';
  city: string;
  score: number;
  source: string;
  freshness: 'Mới cập nhật' | 'Cần làm mới';
  bookable: boolean;
  tone: string;
  lat: number;
  lng: number;
};

const ITEMS: ExploreItem[] = [
  { id: 'place-son-tra-001', name: 'Bán đảo Sơn Trà', type: 'Địa điểm', city: 'Đà Nẵng', score: 91, source: 'Google Places', freshness: 'Mới cập nhật', bookable: false, tone: 'bg-vivugo-teal-700', lat: 16.1216, lng: 108.2822 },
  { id: 'accommodation-demo-001', name: 'Son Tra Retreat Eco-Lodge', type: 'Lưu trú', city: 'Đà Nẵng', score: 87, source: 'VivuGo + đối tác', freshness: 'Mới cập nhật', bookable: true, tone: 'bg-vivugo-sky-600', lat: 16.1102, lng: 108.2631 },
  { id: 'restaurant-demo-001', name: 'Nhà hàng Biển Xanh', type: 'Nhà hàng', city: 'Đà Nẵng', score: 69, source: 'Google Places', freshness: 'Cần làm mới', bookable: false, tone: 'bg-vivugo-purple-600', lat: 16.0678, lng: 108.2444 },
];

const validTypes = new Set(['all', 'PLACE', 'ACCOMMODATION', 'RESTAURANT']);

function getItems(searchParams: { q?: string; type?: string; bookable?: string; selected?: string }) {
  const q = searchParams.q?.trim().toLocaleLowerCase('vi-VN') ?? '';
  const type = validTypes.has(searchParams.type ?? '') ? searchParams.type : 'all';
  return ITEMS.filter((item) => {
    const matchesQuery = !q || `${item.name} ${item.city} ${item.type}`.toLocaleLowerCase('vi-VN').includes(q);
    const matchesType = type === 'all' || (type === 'PLACE' && item.type === 'Địa điểm') || (type === 'ACCOMMODATION' && item.type === 'Lưu trú') || (type === 'RESTAURANT' && item.type === 'Nhà hàng');
    const matchesBookable = searchParams.bookable !== 'true' || item.bookable;
    return matchesQuery && matchesType && matchesBookable;
  }).sort((a, b) => b.score - a.score);
}

export default async function ExplorePage({ searchParams }: { searchParams: Promise<{ q?: string; type?: string; bookable?: string; selected?: string }> }) {
  const params = await searchParams;
  const items = getItems(params);
  const query = new URLSearchParams();
  if (params.q) query.set('q', params.q);
  if (params.type) query.set('type', params.type);
  if (params.bookable) query.set('bookable', params.bookable);
  const resetHref = `/explore${params.selected ? `?selected=${params.selected}` : ''}`;

  return (
    <div className="min-h-screen bg-vivugo-neutral-50">
      <section className="border-b border-vivugo-neutral-200 bg-white">
        <div className="section-container py-10 sm:py-14">
          <p className="text-sm font-semibold text-vivugo-teal-700">Khám phá có căn cứ</p>
          <h1 className="mt-2 text-3xl font-bold text-vivugo-neutral-900 sm:text-5xl">Tìm nơi hợp với hành trình.</h1>
          <p className="mt-4 max-w-2xl text-vivugo-neutral-500">Lọc theo nhu cầu. Mỗi kết quả đều nói rõ nguồn, độ mới và khả năng đặt phòng.</p>
        </div>
      </section>

      <main className="section-container py-8">
        <form action="/explore" className="grid gap-3 rounded-2xl border border-vivugo-neutral-200 bg-white p-3 shadow-sm md:grid-cols-[1fr_auto_auto]">
          <label className="flex items-center gap-3 rounded-xl bg-vivugo-neutral-50 px-4 py-3"><span aria-hidden="true">⌕</span><span className="sr-only">Tìm kiếm</span><input name="q" defaultValue={params.q} className="w-full bg-transparent outline-none" placeholder="Đà Nẵng, Sơn Trà, nhà hàng..." /></label>
          <select name="type" defaultValue={params.type ?? 'all'} className="rounded-xl border border-vivugo-neutral-200 bg-white px-4 py-3 text-sm text-vivugo-neutral-700"><option value="all">Tất cả loại</option><option value="PLACE">Địa điểm</option><option value="ACCOMMODATION">Lưu trú</option><option value="RESTAURANT">Nhà hàng</option></select>
          <button className="btn-primary" type="submit">Lọc kết quả</button>
          {params.bookable === 'true' && <input type="hidden" name="bookable" value="true" />}
        </form>

        <div className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(340px,0.85fr)]">
          <section aria-labelledby="results-title">
            <div className="mb-4 flex items-center justify-between"><div><h2 id="results-title" className="text-xl font-bold text-vivugo-neutral-900">{items.length} kết quả</h2><p className="mt-1 text-sm text-vivugo-neutral-500">Sắp xếp theo tín hiệu phù hợp và độ mới của dữ liệu.</p></div><Link href={resetHref} className="text-sm font-semibold text-vivugo-teal-700 hover:underline">Đặt lại</Link></div>
            {items.length === 0 ? <div className="card p-8 text-center"><div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-vivugo-neutral-100 text-2xl">⌕</div><h3 className="mt-4 font-semibold">Không tìm thấy kết quả phù hợp</h3><p className="mt-2 text-sm text-vivugo-neutral-500">Thử từ khóa rộng hơn hoặc bỏ bớt bộ lọc.</p><Link href="/explore" className="btn-secondary mt-5">Xóa bộ lọc</Link></div> : <div className="space-y-3">{items.map((item) => <ResultCard key={item.id} item={item} selected={params.selected === item.id} query={query} />)}</div>}
          </section>

          <aside className="lg:sticky lg:top-24 lg:self-start" aria-label="Bản đồ khám phá">
            <div className="relative min-h-[420px] overflow-hidden rounded-3xl border border-vivugo-neutral-200 bg-vivugo-teal-50 p-5 shadow-sm">
              <div className="absolute inset-0 opacity-30" aria-hidden="true"><svg width="100%" height="100%"><defs><pattern id="map-grid" width="42" height="42" patternUnits="userSpaceOnUse"><path d="M 42 0 L 0 0 0 42" fill="none" stroke="#529E88" strokeWidth="1" /></pattern></defs><rect width="100%" height="100%" fill="url(#map-grid)" /></svg></div>
              <div className="relative flex items-center justify-between"><div><p className="text-sm font-semibold text-vivugo-teal-800">Khu vực Đà Nẵng</p><p className="mt-1 text-xs text-vivugo-teal-700/70">Bản đồ tương tác sẽ dùng provider tuân thủ ở Phiên 19.</p></div><span className="rounded-full bg-white/80 px-3 py-1 text-xs text-vivugo-teal-800">{items.length} ghim</span></div>
              {items.map((item, index) => <Link key={item.id} href={`/explore?${query.toString()}&selected=${item.id}`} className={`absolute ${['left-[26%] top-[30%]', 'right-[23%] top-[46%]', 'left-[47%] bottom-[20%]'][index]} group`} aria-label={`Chọn ${item.name}`}><span className={`flex h-11 w-11 items-center justify-center rounded-full border-4 border-white ${item.tone} text-white shadow-lg transition-transform group-hover:scale-110`}>{item.bookable ? '⌂' : '•'}</span><span className="absolute left-1/2 top-full mt-1 hidden -translate-x-1/2 whitespace-nowrap rounded-md bg-vivugo-neutral-900 px-2 py-1 text-xs text-white group-hover:block">{item.name}</span></Link>)}
              {items.length === 0 && <div className="absolute inset-0 flex items-center justify-center"><p className="rounded-xl bg-white/90 px-4 py-3 text-sm text-vivugo-neutral-500">Không có ghim phù hợp.</p></div>}
            </div>
          </aside>
        </div>
      </main>
    </div>
  );
}

function ResultCard({ item, selected, query }: { item: ExploreItem; selected: boolean; query: URLSearchParams }) {
  const href = `/explore?${query.toString()}&selected=${item.id}`;
  return <article className={`card overflow-hidden transition-shadow ${selected ? 'ring-2 ring-vivugo-teal-500 shadow-lg' : ''}`}><div className="flex"><div className={`hidden w-32 shrink-0 sm:block ${item.tone} p-4`}><div className="flex h-full items-end"><span className="rounded-full bg-white/90 px-2 py-1 text-xs font-semibold text-vivugo-neutral-700">{item.type}</span></div></div><div className="min-w-0 flex-1 p-5"><div className="flex items-start justify-between gap-3"><div><h3 className="font-semibold text-vivugo-neutral-900">{item.name}</h3><p className="mt-1 text-sm text-vivugo-neutral-500">{item.city} · Điểm phù hợp {item.score}/100</p></div><span className="rounded-full bg-vivugo-mint-50 px-2.5 py-1 text-xs font-medium text-vivugo-mint-700">{item.freshness}</span></div><div className="mt-4 flex flex-wrap gap-2 text-xs text-vivugo-neutral-500"><span>Nguồn: {item.source}</span><span>·</span><span>{item.bookable ? 'Có thể đặt phòng' : 'Chỉ khám phá'}</span></div><div className="mt-5 flex items-center justify-between gap-3"><Link href={href} className="text-sm font-semibold text-vivugo-teal-700 hover:underline">Xem trên bản đồ</Link>{item.bookable ? <Link href={`/accommodations/${item.id}`} className="btn-primary px-4 py-2 text-sm">Đặt phòng</Link> : <span className="text-sm text-vivugo-neutral-400">Chưa có CTA đặt phòng</span>}</div></div></div></article>;
}
