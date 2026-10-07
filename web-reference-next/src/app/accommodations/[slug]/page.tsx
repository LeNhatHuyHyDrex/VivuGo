import Link from 'next/link';
import AccommodationReviews from '@/components/reviews/accommodation-reviews';
import WeatherPanel from '@/components/weather/weather-panel';
import RoomSelector from '@/components/booking/room-selector';

const API_BASE =
  process.env.NEXT_PUBLIC_API_BASE_URL || process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000/v1';

type DetailItem = {
  id: string;
  slug: string;
  name: string;
  type: string;
  description: string;
  location: { addressLine: string; city: string; lat: number; lng: number };
  media: { url: string; alt: string }[];
  rating: { avg: number; count: number; provenance: string };
  amenities: string[];
  provenance: {
    source: { kind: string; freshness: string; fetchedAt: string };
    ownership: string;
    attributionRequired: boolean;
  };
  trust: { verificationStatus: string; isPartner: boolean; discoveryScore: number };
  bookability: string;
  cta: { canBook: boolean; primaryAction: string; reason?: string };
  reviewSummary: { avg: number; count: number; provenance: string; highlights: string[] };
  policies: { key: string; label: string; value: string }[];
};

async function getDetail(slug: string): Promise<DetailItem | null> {
  const response = await fetch(`${API_BASE}/catalog/items/${encodeURIComponent(slug)}`, {
    next: { revalidate: 60 },
  });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error('Catalog unavailable');
  return ((await response.json()) as { data: DetailItem }).data;
}

export default async function AccommodationDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const item = await getDetail(slug);
  if (!item) return <DetailNotFound />;
  const stale = item.provenance.source.freshness === 'STALE';
  const usableMedia = item.media.filter((media) => /^https?:\/\//.test(media.url));
  const freshnessLabel = stale ? 'Cần kiểm tra lại' : 'Thông tin mới nhất';
  const bookabilityLabel = item.cta.canBook
    ? 'Đặt trực tiếp trên VivuGo'
    : item.cta.reason === 'STALE'
      ? 'Chưa thể xác nhận đặt phòng'
      : 'Trang khám phá';

  return (
    <div className="min-h-screen bg-vivugo-neutral-50">
      <main className="section-container py-8 sm:py-12">
        <nav aria-label="Breadcrumb" className="mb-6 flex flex-wrap items-center gap-2 text-sm text-vivugo-neutral-500">
          <Link href="/explore" className="rounded-md px-1 py-1 hover:text-vivugo-teal-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-vivugo-teal-700">
            Khám phá
          </Link>
          <span aria-hidden="true">/</span>
          <span className="max-w-[min(70vw,32rem)] truncate text-vivugo-neutral-700">{item.name}</span>
        </nav>
        {stale && (
          <div
            className="mb-6 rounded-xl border border-vivugo-amber-100 bg-vivugo-amber-50 p-4 text-sm text-vivugo-amber-700"
            role="status"
          >
            <strong>Dữ liệu cần làm mới.</strong> Hãy kiểm tra lại thông tin trước khi lên đường.
          </div>
        )}
        <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_360px]">
          <article>
            <div className="grid gap-3 sm:grid-cols-[1.35fr_0.65fr]">
              <div className="relative flex min-h-[280px] items-end overflow-hidden rounded-[1.75rem] bg-[linear-gradient(135deg,#0B5C46,#1F5678_60%,#7C5CB4)] p-5 shadow-vivugo-sm sm:min-h-[410px] sm:p-7">
                {usableMedia[0] ? (
                  <img src={usableMedia[0].url} alt={usableMedia[0].alt || item.name} className="absolute inset-0 h-full w-full object-cover" />
                ) : (
                  <div className="absolute inset-0 flex items-center justify-center px-8 text-center text-white/90">
                    <div>
                      <p className="text-sm font-semibold uppercase tracking-[0.16em]">Ảnh đang chờ cập nhật</p>
                      <p className="mt-2 text-sm text-white/75">Đối tác chưa công khai hình ảnh cho nơi lưu trú này.</p>
                    </div>
                  </div>
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-black/65 via-black/10 to-transparent" />
                <div className="relative flex w-full items-end justify-between gap-3">
                  <span className="rounded-full bg-white/90 px-3 py-1.5 text-xs font-semibold text-vivugo-neutral-700">
                    {item.type === 'ACCOMMODATION' ? 'Lưu trú' : item.type}
                  </span>
                  {usableMedia.length > 0 && <span className="rounded-full bg-black/45 px-3 py-1.5 text-xs font-semibold text-white">{usableMedia.length} ảnh</span>}
                </div>
              </div>
              <div className="hidden gap-3 sm:grid sm:grid-rows-2">
                {usableMedia.slice(1, 3).map((media) => <img key={media.url} src={media.url} alt={media.alt || item.name} className="h-full min-h-0 w-full rounded-[1.25rem] object-cover" loading="lazy" />)}
                {usableMedia.length < 2 && <div className="flex items-center justify-center rounded-[1.25rem] bg-vivugo-sky-50 p-5 text-center text-sm text-vivugo-sky-700">Ảnh phụ sẽ xuất hiện khi được duyệt.</div>}
                {usableMedia.length < 3 && <div className="flex items-center justify-center rounded-[1.25rem] bg-vivugo-purple-50 p-5 text-center text-sm text-vivugo-purple-700">Gallery dùng media đã được công khai.</div>}
              </div>
            </div>
            <header className="mt-7">
              <div className="flex flex-wrap items-center gap-2">
                <span className="badge-success">
                  {item.trust.verificationStatus === 'VERIFIED' ? 'Đã xác thực' : item.trust.verificationStatus}
                </span>
                <span className={`rounded-full px-3 py-1 text-xs font-semibold ${stale ? 'bg-vivugo-amber-50 text-vivugo-amber-700' : 'bg-vivugo-sky-50 text-vivugo-sky-700'}`}>
                  {freshnessLabel}
                </span>
                <span className="text-sm text-vivugo-neutral-500">
                  Nguồn: {item.provenance.source.kind}
                </span>
              </div>
              <h1 className="mt-3 text-3xl font-bold text-vivugo-neutral-900 sm:text-4xl">
                {item.name}
              </h1>
              <p className="mt-2 text-vivugo-neutral-500">
                {item.location.addressLine} · {item.location.city}
              </p>
            </header>
            <section className="mt-8 rounded-2xl border border-vivugo-neutral-200 bg-white p-5 sm:p-6" aria-labelledby="about-title">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.14em] text-vivugo-teal-700">{bookabilityLabel}</p>
                  <h2 id="about-title" className="mt-2 text-xl font-bold text-vivugo-neutral-900">
                    Về nơi này
                  </h2>
                </div>
                <div className="rounded-xl bg-vivugo-neutral-50 px-3 py-2 text-right">
                  <p className="text-xs text-vivugo-neutral-500">Đánh giá</p>
                  <p className="mt-1 font-semibold text-vivugo-neutral-900">{item.reviewSummary.avg.toFixed(1)} <span className="text-vivugo-amber-700">★</span></p>
                </div>
              </div>
              <p className="mt-3 max-w-2xl leading-7 text-vivugo-neutral-700">{item.description}</p>
              <div className="mt-5 flex flex-wrap gap-2">
                {item.amenities.map((amenity) => (
                  <span
                    key={amenity}
                    className="rounded-full bg-vivugo-neutral-100 px-3 py-1.5 text-sm text-vivugo-neutral-700"
                  >
                    {amenity}
                  </span>
                ))}
              </div>
            </section>
            <RoomSelector accommodationId={item.id} accommodationName={item.name} canBook={item.cta.canBook} />
            <section
              className="mt-10 border-t border-vivugo-neutral-200 pt-8"
              aria-labelledby="weather-title"
            >
              <h2 id="weather-title" className="text-xl font-bold text-vivugo-neutral-900">
                Thời tiết tại điểm đến
              </h2>
              <WeatherPanel lat={item.location.lat} lng={item.location.lng} />
            </section>
            <section
              className="mt-10 border-t border-vivugo-neutral-200 pt-8"
              aria-labelledby="reviews-title"
            >
              <div className="flex items-center justify-between gap-3">
                <h2 id="reviews-title" className="text-xl font-bold text-vivugo-neutral-900">
                  Đánh giá
                </h2>
                <span className="font-semibold text-vivugo-neutral-900">
                  ★ {item.reviewSummary.avg.toFixed(1)}{' '}
                  <span className="font-normal text-vivugo-neutral-500">
                    ({item.reviewSummary.count})
                  </span>
                </span>
              </div>
              <p className="mt-2 text-sm text-vivugo-neutral-500">
                Nguồn đánh giá: {item.reviewSummary.provenance}
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                {item.reviewSummary.highlights.map((highlight) => (
                  <span key={highlight} className="badge-info">
                    {highlight}
                  </span>
                ))}
              </div>
              {/* Live, moderation-published reviews for this accommodation (API_CONTRACT §2.2). */}
              <AccommodationReviews accommodationId={item.id} />
            </section>
            <section
              className="mt-10 border-t border-vivugo-neutral-200 pt-8"
              aria-labelledby="policies-title"
            >
              <h2 id="policies-title" className="text-xl font-bold text-vivugo-neutral-900">
                Thông tin cần biết
              </h2>
              <dl className="mt-4 grid gap-3 sm:grid-cols-3">
                {item.policies.map((policy) => (
                  <div key={policy.key} className="rounded-xl bg-white p-4">
                    <dt className="text-xs text-vivugo-neutral-500">{policy.label}</dt>
                    <dd className="mt-1 text-sm font-semibold text-vivugo-neutral-900">
                      {policy.value}
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          </article>
          <aside className="lg:sticky lg:top-24 lg:self-start">
            <div className="card border-vivugo-teal-100 p-5 shadow-vivugo-md sm:p-6">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.14em] text-vivugo-teal-700">{item.cta.canBook ? 'Booking' : 'Discovery'}</p>
                  <p className="mt-2 text-lg font-bold text-vivugo-neutral-900">
                    {item.cta.canBook ? 'Có thể đặt trực tiếp' : 'Chỉ xem thông tin'}
                  </p>
                </div>
                <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${item.cta.canBook ? 'bg-vivugo-mint-50 text-vivugo-mint-700' : 'bg-vivugo-neutral-100 text-vivugo-neutral-600'}`}>
                  {item.cta.canBook ? 'Có inventory' : 'Chưa mở booking'}
                </span>
              </div>
              <p className="mt-2 text-sm leading-6 text-vivugo-neutral-500">
                {item.cta.canBook
                  ? 'Inventory đã được xác nhận bởi VivuGo/đối tác.'
                  : item.cta.reason === 'STALE'
                    ? 'Nguồn dữ liệu đã cũ, chưa thể xác nhận khả năng đặt.'
                    : 'Đây là dữ liệu khám phá, chưa có inventory đặt phòng.'}
              </p>
              {item.cta.canBook ? (
                <a href="#room-selector-title" className="btn-primary mt-6 w-full">
                  Xem loại phòng và chọn ngày
                </a>
              ) : (
                <Link href="/explore" className="btn-secondary mt-6 w-full">
                  Quay lại khám phá
                </Link>
              )}
              <div className="mt-6 border-t border-vivugo-neutral-100 pt-5 text-xs text-vivugo-neutral-500">
                <p>
                  Điểm phù hợp:{' '}
                  <strong className="text-vivugo-neutral-700">
                    {item.trust.discoveryScore}/100
                  </strong>
                </p>
                <p className="mt-2">
                  Cập nhật: {new Date(item.provenance.source.fetchedAt).toLocaleDateString('vi-VN')}
                </p>
              </div>
            </div>
          </aside>
        </div>
      </main>
    </div>
  );
}

function DetailNotFound() {
  return (
    <main className="section-container flex min-h-[60vh] items-center justify-center">
      <div className="text-center">
        <p className="text-6xl font-bold text-vivugo-neutral-300">404</p>
        <h1 className="mt-4 text-2xl font-bold">Không tìm thấy địa điểm</h1>
        <p className="mt-2 text-vivugo-neutral-500">
          Thông tin có thể đã bị gỡ hoặc đường dẫn không đúng.
        </p>
        <Link href="/explore" className="btn-primary mt-6">
          Quay lại khám phá
        </Link>
      </div>
    </main>
  );
}
