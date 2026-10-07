import Link from 'next/link';
import WeatherPanel from '@/components/weather/weather-panel';

// Sơn Trà peninsula coordinates — the grounded demo place (catalog slug `ban-dao-son-tra`).
const SON_TRA = { lat: 16.1216, lng: 108.2822 };

export default async function PlaceDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (slug !== 'ban-dao-son-tra') {
    return (
      <main className="section-container flex min-h-[60vh] items-center justify-center">
        <div className="text-center">
          <p className="text-6xl font-bold text-vivugo-neutral-300">404</p>
          <h1 className="mt-4 text-2xl font-bold">Không tìm thấy địa điểm</h1>
          <Link href="/explore" className="btn-primary mt-6">
            Quay lại khám phá
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="section-container py-8 sm:py-12">
      <nav className="mb-6 text-sm text-vivugo-neutral-500">
        <Link href="/explore" className="hover:text-vivugo-teal-700">
          Khám phá
        </Link>
        <span className="mx-2">/</span>
        <span>Bán đảo Sơn Trà</span>
      </nav>
      <div className="grid gap-8 lg:grid-cols-[1fr_360px]">
        <article>
          <div className="flex min-h-[340px] items-end rounded-3xl bg-[linear-gradient(135deg,#0B5C46,#7DB8A6)] p-6">
            <span className="rounded-full bg-white/90 px-3 py-1 text-xs font-semibold">
              Địa điểm
            </span>
          </div>
          <div className="mt-7">
            <div className="badge-info">Nguồn: GOOGLE_PLACES · FRESH</div>
            <h1 className="mt-3 text-4xl font-bold">Bán đảo Sơn Trà</h1>
            <p className="mt-2 text-vivugo-neutral-500">Sơn Trà · Đà Nẵng</p>
            <p className="mt-7 max-w-2xl leading-7 text-vivugo-neutral-700">
              Điểm khám phá thiên nhiên với tầm nhìn ra vịnh Đà Nẵng. Dữ liệu này phục vụ khám phá,
              không phải inventory đặt phòng.
            </p>

            <section className="mt-10 border-t border-vivugo-neutral-200 pt-8">
              <h2 className="text-xl font-bold">Thời tiết hôm nay</h2>
              <WeatherPanel lat={SON_TRA.lat} lng={SON_TRA.lng} />
            </section>

            <section className="mt-10 border-t border-vivugo-neutral-200 pt-8">
              <h2 className="text-xl font-bold">Gợi ý trước khi đi</h2>
              <ul className="mt-4 space-y-3 text-vivugo-neutral-700">
                <li>• Kiểm tra thời tiết và điều kiện đường trước khi xuất phát.</li>
                <li>• Đi sớm để tránh thời điểm đông khách.</li>
                <li>• Tôn trọng khu bảo tồn và không để lại rác.</li>
              </ul>
            </section>
          </div>
        </article>
        <aside className="lg:sticky lg:top-24 lg:self-start">
          <div className="card p-6">
            <p className="text-sm text-vivugo-neutral-500">Khả năng hành động</p>
            <p className="mt-2 text-lg font-bold">Chỉ khám phá</p>
            <p className="mt-2 text-sm leading-6 text-vivugo-neutral-500">
              VivuGo chưa cung cấp inventory đặt phòng cho địa điểm này.
            </p>
            <Link href="/planner?place=ban-dao-son-tra" className="btn-primary mt-6 w-full">
              Thêm vào AI Planner
            </Link>
            <Link href="/explore" className="btn-secondary mt-3 w-full">
              Xem địa điểm khác
            </Link>
          </div>
        </aside>
      </div>
    </main>
  );
}
