import Link from 'next/link';
import RoomSelector from '@/components/booking/room-selector';

const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000/v1';

type DetailItem = {
  id: string; slug: string; name: string; type: string; description: string;
  location: { addressLine: string; city: string };
  media: { url: string; alt: string }[];
  rating: { avg: number; count: number; provenance: string };
  amenities: string[];
  provenance: { source: { kind: string; freshness: string; fetchedAt: string }; ownership: string; attributionRequired: boolean };
  trust: { verificationStatus: string; isPartner: boolean; discoveryScore: number };
  bookability: string; cta: { canBook: boolean; primaryAction: string; reason?: string };
  reviewSummary: { avg: number; count: number; provenance: string; highlights: string[] };
  policies: { key: string; label: string; value: string }[];
};

const fallback: DetailItem = {
  id: 'accommodation-demo-001', slug: 'son-tra-retreat', name: 'Son Tra Retreat Eco-Lodge', type: 'ACCOMMODATION',
  description: 'Lưu trú sinh thái demo có inventory được quản lý bởi VivuGo.', location: { addressLine: 'Hoàng Sa, Sơn Trà', city: 'Đà Nẵng' },
  media: [{ url: '', alt: 'Khu lưu trú Son Tra Retreat' }], rating: { avg: 4.5, count: 128, provenance: 'VIVUGO_REVIEWS' }, amenities: ['wifi', 'pool', 'breakfast'],
  provenance: { source: { kind: 'VIVUGO', freshness: 'FRESH', fetchedAt: '2026-09-18T00:00:00.000Z' }, ownership: 'VIVUGO_OWNED', attributionRequired: false },
  trust: { verificationStatus: 'VERIFIED', isPartner: true, discoveryScore: 87 }, bookability: 'VIVUGO_BOOKABLE', cta: { canBook: true, primaryAction: 'BOOK' },
  reviewSummary: { avg: 4.5, count: 128, provenance: 'VIVUGO_REVIEWS', highlights: ['Phòng sạch', 'Gần biển', 'Nhân viên thân thiện'] },
  policies: [{ key: 'check_in', label: 'Nhận phòng', value: '14:00' }, { key: 'check_out', label: 'Trả phòng', value: '12:00' }, { key: 'cancellation', label: 'Hủy phòng', value: 'Miễn phí trước 24 giờ' }],
};

async function getDetail(slug: string): Promise<DetailItem | null> {
  try {
    const response = await fetch(`${API_BASE}/catalog/items/${encodeURIComponent(slug)}`, { next: { revalidate: 60 } });
    if (response.ok) return ((await response.json()) as { data: DetailItem }).data;
  } catch { /* Local fallback keeps the page useful while backend is not running. */ }
  return slug === fallback.slug ? fallback : null;
}

export default async function AccommodationDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const item = await getDetail(slug);
  if (!item) return <DetailNotFound />;
  const stale = item.provenance.source.freshness === 'STALE';

  return <div className="min-h-screen bg-vivugo-neutral-50"><main className="section-container py-8 sm:py-12">
    <nav aria-label="Breadcrumb" className="mb-6 text-sm text-vivugo-neutral-500"><Link href="/explore" className="hover:text-vivugo-teal-700">Khám phá</Link><span className="mx-2">/</span><span>{item.name}</span></nav>
    {stale && <div className="mb-6 rounded-xl border border-vivugo-amber-100 bg-vivugo-amber-50 p-4 text-sm text-vivugo-amber-700" role="status"><strong>Dữ liệu cần làm mới.</strong> Hãy kiểm tra lại thông tin trước khi lên đường.</div>}
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_360px]">
      <article>
        <div className="grid gap-3 sm:grid-cols-[1.35fr_0.65fr]"><div className="flex min-h-[280px] items-end rounded-3xl bg-[linear-gradient(135deg,#0B5C46,#7DB8A6)] p-6 sm:min-h-[410px]"><span className="rounded-full bg-white/90 px-3 py-1 text-xs font-semibold text-vivugo-neutral-700">{item.type === 'ACCOMMODATION' ? 'Lưu trú' : item.type}</span></div><div className="hidden gap-3 sm:grid"><div className="rounded-3xl bg-vivugo-sky-500" /><div className="rounded-3xl bg-vivugo-purple-600" /></div></div>
        <header className="mt-7"><div className="flex flex-wrap items-center gap-2"><span className="badge-success">✓ {item.trust.verificationStatus === 'VERIFIED' ? 'Đã xác thực' : item.trust.verificationStatus}</span><span className="text-sm text-vivugo-neutral-500">Nguồn: {item.provenance.source.kind} · {item.provenance.source.freshness}</span></div><h1 className="mt-3 text-3xl font-bold text-vivugo-neutral-900 sm:text-4xl">{item.name}</h1><p className="mt-2 text-vivugo-neutral-500">{item.location.addressLine} · {item.location.city}</p></header>
        <section className="mt-8" aria-labelledby="about-title"><h2 id="about-title" className="text-xl font-bold text-vivugo-neutral-900">Về nơi này</h2><p className="mt-3 max-w-2xl leading-7 text-vivugo-neutral-700">{item.description}</p><div className="mt-5 flex flex-wrap gap-2">{item.amenities.map((amenity) => <span key={amenity} className="rounded-full bg-vivugo-neutral-100 px-3 py-1.5 text-sm text-vivugo-neutral-700">{amenity}</span>)}</div></section>
        <section className="mt-10 border-t border-vivugo-neutral-200 pt-8" aria-labelledby="reviews-title"><div className="flex items-center justify-between gap-3"><h2 id="reviews-title" className="text-xl font-bold text-vivugo-neutral-900">Đánh giá</h2><span className="font-semibold text-vivugo-neutral-900">★ {item.reviewSummary.avg.toFixed(1)} <span className="font-normal text-vivugo-neutral-500">({item.reviewSummary.count})</span></span></div><p className="mt-2 text-sm text-vivugo-neutral-500">Nguồn đánh giá: {item.reviewSummary.provenance}</p><div className="mt-4 flex flex-wrap gap-2">{item.reviewSummary.highlights.map((highlight) => <span key={highlight} className="badge-info">{highlight}</span>)}</div></section>
        <section className="mt-10 border-t border-vivugo-neutral-200 pt-8" aria-labelledby="policies-title"><h2 id="policies-title" className="text-xl font-bold text-vivugo-neutral-900">Thông tin cần biết</h2><dl className="mt-4 grid gap-3 sm:grid-cols-3">{item.policies.map((policy) => <div key={policy.key} className="rounded-xl bg-white p-4"><dt className="text-xs text-vivugo-neutral-500">{policy.label}</dt><dd className="mt-1 text-sm font-semibold text-vivugo-neutral-900">{policy.value}</dd></div>)}</dl></section>
         <RoomSelector accommodationId={item.id} accommodationName={item.name} canBook={item.cta.canBook} />
       </article>
      <aside className="lg:sticky lg:top-24 lg:self-start"><div className="card p-6"><p className="text-sm text-vivugo-neutral-500">Khả năng đặt phòng</p><p className="mt-2 text-lg font-bold text-vivugo-neutral-900">{item.cta.canBook ? 'Có thể đặt trực tiếp' : 'Chỉ xem thông tin'}</p><p className="mt-2 text-sm leading-6 text-vivugo-neutral-500">{item.cta.canBook ? 'Inventory đã được xác nhận bởi VivuGo/đối tác.' : item.cta.reason === 'STALE' ? 'Nguồn dữ liệu đã cũ, chưa thể xác nhận khả năng đặt.' : 'Đây là dữ liệu khám phá, chưa có inventory đặt phòng.'}</p>{item.cta.canBook ? <a href="#room-selector-title" className="btn-primary mt-6 w-full text-center">Chọn phòng và ngày</a> : <Link href="/explore" className="btn-secondary mt-6 w-full">Quay lại khám phá</Link>}<div className="mt-6 border-t border-vivugo-neutral-100 pt-5 text-xs text-vivugo-neutral-500"><p>Điểm phù hợp: <strong className="text-vivugo-neutral-700">{item.trust.discoveryScore}/100</strong></p><p className="mt-2">Cập nhật: {new Date(item.provenance.source.fetchedAt).toLocaleDateString('vi-VN')}</p></div></div></aside>
    </div>
  </main></div>;
}

function DetailNotFound() { return <main className="section-container flex min-h-[60vh] items-center justify-center"><div className="text-center"><p className="text-6xl font-bold text-vivugo-neutral-300">404</p><h1 className="mt-4 text-2xl font-bold">Không tìm thấy địa điểm</h1><p className="mt-2 text-vivugo-neutral-500">Thông tin có thể đã bị gỡ hoặc đường dẫn không đúng.</p><Link href="/explore" className="btn-primary mt-6">Quay lại khám phá</Link></div></main>; }
