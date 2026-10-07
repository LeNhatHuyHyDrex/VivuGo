import Link from 'next/link';

export const dynamic = 'force-dynamic';

const API_BASE =
  process.env.NEXT_PUBLIC_API_BASE_URL || process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000/v1';

type AccommodationType =
  | 'HOTEL'
  | 'HOMESTAY'
  | 'VILLA'
  | 'RESORT'
  | 'HOSTEL'
  | 'APARTMENT'
  | 'GUESTHOUSE';

type Accommodation = {
  id: string;
  slug: string;
  name: string;
  accommodationType?: AccommodationType;
  description: string;
  location: { city: string; addressLine: string };
  media: { url: string; alt: string }[];
  rating: { avg: number; count: number };
  amenities: string[];
  provenance: { source: { kind: string; freshness: 'FRESH' | 'STALE' | 'UNKNOWN' } };
  trust: { verificationStatus: string; discoveryScore: number };
  cta: { canBook: boolean };
};

type Response = { data: Accommodation[]; meta: { count: number } };

const categories: Array<{ key: AccommodationType | 'ALL'; label: string; description: string }> = [
  { key: 'ALL', label: 'Tất cả nơi ở', description: 'Chọn theo phong cách chuyến đi' },
  { key: 'HOTEL', label: 'Khách sạn', description: 'Dịch vụ đầy đủ, vị trí thuận tiện' },
  { key: 'GUESTHOUSE', label: 'Nhà nghỉ', description: 'Gọn gàng, dễ đặt, vừa túi tiền' },
  { key: 'HOMESTAY', label: 'Homestay', description: 'Ở như người địa phương' },
  { key: 'VILLA', label: 'Villa', description: 'Không gian riêng cho nhóm bạn' },
  { key: 'RESORT', label: 'Resort', description: 'Nghỉ dưỡng trọn vẹn' },
  { key: 'HOSTEL', label: 'Hostel', description: 'Linh hoạt cho người thích khám phá' },
  { key: 'APARTMENT', label: 'Căn hộ', description: 'Tiện nghi như ở nhà' },
];

const typeLabels = Object.fromEntries(categories.map(({ key, label }) => [key, label])) as Record<AccommodationType, string>;

async function getAccommodations(searchParams: { q?: string; type?: string; city?: string }) {
  const query = new URLSearchParams({ type: 'ACCOMMODATION', limit: '50' });
  if (searchParams.city?.trim()) query.set('city', searchParams.city.trim());
  const response = await fetch(`${API_BASE}/catalog/items?${query}`, { cache: 'no-store' });
  if (!response.ok) throw new Error(`Accommodation catalog request failed with ${response.status}`);
  const result = (await response.json()) as Response;
  const needle = searchParams.q?.trim().toLocaleLowerCase('vi-VN') ?? '';
  const type = searchParams.type?.toUpperCase();
  return result.data.filter((item) => {
    const matchesText = !needle || `${item.name} ${item.location.city} ${item.description}`.toLocaleLowerCase('vi-VN').includes(needle);
    const matchesType = !type || type === 'ALL' || item.accommodationType === type;
    return matchesText && matchesType;
  });
}

function hasUsableImage(item: Accommodation) {
  return Boolean(item.media[0]?.url && /^https?:\/\//.test(item.media[0].url));
}

function ImageSurface({ item, compact = false }: { item: Accommodation; compact?: boolean }) {
  const image = item.media[0];
  if (hasUsableImage(item) && image) {
    return (
      <img
        src={image.url}
        alt={image.alt || item.name}
        className={`h-full w-full object-cover transition duration-500 group-hover:scale-[1.03] ${compact ? 'aspect-[4/3]' : 'aspect-[16/10]'}`}
        loading="lazy"
      />
    );
  }
  return (
    <div className={`relative h-full overflow-hidden bg-[linear-gradient(135deg,#0B5C46_0%,#1F5678_56%,#7C5CB4_100%)] ${compact ? 'aspect-[4/3]' : 'aspect-[16/10]'}`}>
      <div className="absolute -right-10 -top-10 h-44 w-44 rounded-full border border-white/20" />
      <div className="absolute -bottom-20 -left-12 h-52 w-52 rounded-full border border-white/15" />
      <div className="absolute inset-x-5 bottom-5 max-w-[16rem] text-white">
        <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-white/65">VivuGo catalog</p>
        <p className="mt-1 text-sm font-medium leading-5">Ảnh đang chờ đối tác cập nhật</p>
      </div>
    </div>
  );
}

export default async function AccommodationsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; type?: string; city?: string }>;
}) {
  const params = await searchParams;
  let items: Accommodation[] = [];
  let error = '';
  try {
    items = await getAccommodations(params);
  } catch {
    error = 'Không thể tải danh sách nơi ở. Hãy kiểm tra backend local đang chạy.';
  }
  const selectedType = params.type?.toUpperCase() || 'ALL';

  return (
    <div className="min-h-screen bg-vivugo-neutral-50">
      <section className="relative overflow-hidden bg-vivugo-neutral-900 text-white">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_78%_15%,rgba(59,140,194,0.42),transparent_33%),radial-gradient(circle_at_15%_90%,rgba(11,92,70,0.62),transparent_40%)]" aria-hidden="true" />
        <div className="section-container relative grid gap-10 py-14 sm:py-20 lg:grid-cols-[1.08fr_0.92fr] lg:items-end lg:py-24">
          <div>
            <div className="flex flex-wrap items-center gap-3 text-sm text-white/70">
              <span className="rounded-full border border-white/20 bg-white/10 px-3 py-1">Booking Việt Nam</span>
              <span>Dữ liệu từ catalog backend</span>
            </div>
            <h1 className="mt-6 max-w-3xl text-4xl font-semibold leading-[1.08] tracking-[-0.03em] sm:text-6xl">
              Một nơi để nghỉ. Một cách để nhớ về chuyến đi.
            </h1>
            <p className="mt-6 max-w-xl text-base leading-7 text-white/70 sm:text-lg">
              Tìm khách sạn, homestay, villa và nhiều kiểu lưu trú khác — với trạng thái dữ liệu, nguồn và khả năng đặt được hiển thị rõ ràng.
            </p>
          </div>
          <div className="relative min-h-[210px] overflow-hidden rounded-[2rem] border border-white/15 bg-white/10 p-6 backdrop-blur-sm">
            <div className="absolute inset-0 opacity-60" aria-hidden="true">
              <div className="absolute left-8 top-10 h-28 w-28 rounded-full border border-white/20" />
              <div className="absolute bottom-4 right-8 h-40 w-40 rounded-full border border-white/15" />
              <svg viewBox="0 0 420 240" className="h-full w-full" fill="none">
                <path d="M12 172C91 97 144 205 219 119C276 53 306 131 408 45" stroke="rgba(255,255,255,.32)" strokeWidth="2" strokeDasharray="5 9" />
                <circle cx="220" cy="119" r="7" fill="#E9DFF6" />
                <circle cx="306" cy="131" r="7" fill="#A8D1C4" />
              </svg>
            </div>
            <div className="relative flex h-full flex-col justify-between">
              <div className="flex items-start justify-between gap-4">
                <p className="text-sm font-medium">Ở theo nhịp của bạn</p>
                <span className="rounded-full bg-white/15 px-3 py-1 text-xs text-white/75">{items.length} lựa chọn</span>
              </div>
              <div>
                <p className="text-2xl font-semibold tracking-[-0.02em]">Từ biển đến phố núi</p>
                <p className="mt-2 max-w-xs text-sm leading-6 text-white/60">Lọc theo loại nơi ở, thành phố và trạng thái có thể đặt.</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <main className="section-container py-8 sm:py-12">
        <form action="/accommodations" className="relative z-10 grid gap-3 rounded-[1.35rem] border border-vivugo-neutral-200 bg-white p-3 shadow-[0_18px_50px_rgba(28,30,28,0.10)] md:grid-cols-[1fr_210px_auto]" role="search">
          <label className="flex items-center rounded-xl bg-vivugo-neutral-50 px-4 py-3.5">
            <span className="mr-3 text-vivugo-teal-700" aria-hidden="true">⌕</span>
            <span className="sr-only">Tìm nơi ở</span>
            <input name="q" defaultValue={params.q} className="w-full bg-transparent text-vivugo-neutral-900 outline-none placeholder:text-vivugo-neutral-400" placeholder="Tên nơi ở, thành phố hoặc khu vực" />
          </label>
          <label className="rounded-xl border border-vivugo-neutral-200 px-4 py-3.5 text-sm">
            <span className="sr-only">Loại nơi ở</span>
            <select name="type" defaultValue={selectedType} className="w-full bg-transparent outline-none">
              {categories.map((category) => <option key={category.key} value={category.key}>{category.label}</option>)}
            </select>
          </label>
          <button type="submit" className="btn-primary min-h-12 px-6">Tìm nơi ở</button>
        </form>

        <section className="mt-14" aria-labelledby="stay-categories-title">
          <div className="flex items-end justify-between gap-4">
            <div>
              <p className="text-sm font-semibold text-vivugo-teal-700">Chọn kiểu lưu trú</p>
              <h2 id="stay-categories-title" className="mt-2 text-3xl font-semibold tracking-[-0.025em] text-vivugo-neutral-900">Mỗi chuyến đi, một cách ở</h2>
            </div>
            <Link href="/explore?type=ACCOMMODATION" className="hidden text-sm font-semibold text-vivugo-teal-700 hover:underline sm:block">Xem trên bản đồ</Link>
          </div>
          <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {categories.slice(1).map((category, index) => (
              <Link key={category.key} href={`/accommodations?type=${category.key}`} className={`group rounded-2xl border p-5 transition duration-200 hover:-translate-y-0.5 hover:border-vivugo-teal-300 hover:shadow-md ${selectedType === category.key ? 'border-vivugo-teal-500 bg-vivugo-teal-50' : 'border-vivugo-neutral-200 bg-white'}`}>
                <span className={`flex h-10 w-10 items-center justify-center rounded-xl text-xs font-bold transition group-hover:text-white ${index % 3 === 0 ? 'bg-vivugo-teal-50 text-vivugo-teal-700 group-hover:bg-vivugo-teal-700' : index % 3 === 1 ? 'bg-vivugo-sky-50 text-vivugo-sky-700 group-hover:bg-vivugo-sky-700' : 'bg-vivugo-purple-50 text-vivugo-purple-700 group-hover:bg-vivugo-purple-700'}`} aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>
                <span className="mt-5 block text-base font-semibold text-vivugo-neutral-900">{category.label}</span>
                <span className="mt-1 block text-sm leading-5 text-vivugo-neutral-500">{category.description}</span>
                <span className="mt-4 inline-flex items-center gap-2 text-xs font-semibold text-vivugo-teal-700">Khám phá <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-4 w-4" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d="M4 10h11m-4-4 4 4-4 4" /></svg></span>
              </Link>
            ))}
          </div>
        </section>

        {error && <div role="alert" className="mt-10 rounded-xl border border-vivugo-red-100 bg-vivugo-red-50 p-4 text-sm text-vivugo-red-700">{error}</div>}
        <section className="mt-16" aria-labelledby="stay-results-title">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-sm font-semibold text-vivugo-teal-700">Kết quả từ hệ thống</p>
              <h2 id="stay-results-title" className="mt-2 text-3xl font-semibold tracking-[-0.025em] text-vivugo-neutral-900">{items.length} nơi ở phù hợp</h2>
            </div>
            <div className="flex items-center gap-4 text-sm">
              <span className="text-vivugo-neutral-500">{selectedType !== 'ALL' ? typeLabels[selectedType as AccommodationType] : 'Tất cả loại'}</span>
              <Link href="/accommodations" className="font-semibold text-vivugo-teal-700 hover:underline">Đặt lại bộ lọc</Link>
            </div>
          </div>
          {items.length === 0 && !error ? (
            <div className="mt-6 rounded-2xl border border-dashed border-vivugo-neutral-300 bg-white p-10 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-vivugo-sky-50 text-lg font-bold text-vivugo-sky-700" aria-hidden="true">?</div>
              <h3 className="mt-4 font-semibold text-vivugo-neutral-900">Chưa có nơi ở phù hợp trong catalog hiện tại</h3>
              <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-vivugo-neutral-500">Thử tìm Đà Nẵng, bỏ bộ lọc loại nơi ở, hoặc vào Partner để thêm listing thật. VivuGo không tự chèn inventory giả để lấp đầy trang.</p>
              <Link href="/accommodations" className="btn-secondary mt-5">Xem toàn bộ catalog</Link>
            </div>
          ) : (
            <div className="mt-6 grid gap-6 md:grid-cols-2 xl:grid-cols-3">
              {items.map((item) => (
                <article key={item.id} className="group overflow-hidden rounded-[1.35rem] border border-vivugo-neutral-200 bg-white shadow-sm transition duration-300 hover:-translate-y-1 hover:border-vivugo-teal-200 hover:shadow-[0_18px_45px_rgba(28,30,28,0.12)]">
                  <Link href={`/accommodations/${item.slug}`} className="relative block overflow-hidden">
                    <ImageSurface item={item} />
                    <div className="absolute inset-x-4 top-4 flex items-start justify-between gap-3">
                      <span className="rounded-full bg-white/90 px-3 py-1 text-xs font-semibold text-vivugo-neutral-700 shadow-sm">{item.accommodationType ? typeLabels[item.accommodationType] : 'Lưu trú'}</span>
                      <span className="rounded-full bg-vivugo-neutral-900/70 px-3 py-1 text-xs font-semibold text-white">{item.cta.canBook ? 'Có thể đặt' : 'Khám phá'}</span>
                    </div>
                  </Link>
                  <div className="p-5">
                    <div className="flex items-start justify-between gap-3"><h3 className="text-lg font-semibold leading-6 text-vivugo-neutral-900 group-hover:text-vivugo-teal-700">{item.name}</h3><span className="shrink-0 text-sm font-semibold text-vivugo-neutral-900">★ {item.rating.avg.toFixed(1)}</span></div>
                    <p className="mt-2 text-sm text-vivugo-neutral-500">{item.location.city} · {item.location.addressLine}</p>
                    <p className="mt-3 line-clamp-2 text-sm leading-6 text-vivugo-neutral-600">{item.description}</p>
                    <div className="mt-5 flex items-center justify-between gap-3 border-t border-vivugo-neutral-100 pt-4"><span className="text-xs text-vivugo-neutral-500">{item.provenance.source.freshness === 'FRESH' ? 'Dữ liệu mới' : 'Cần kiểm tra lại'}</span><span className="text-sm font-semibold text-vivugo-teal-700">{item.cta.canBook ? 'Chọn phòng' : 'Xem chi tiết'} <span aria-hidden="true">→</span></span></div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
