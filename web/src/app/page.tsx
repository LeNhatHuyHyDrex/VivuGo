import Link from 'next/link';

const highlights = [
  { title: 'Địa điểm đáng đi', desc: 'Gợi ý có nguồn và thời điểm cập nhật rõ ràng.', icon: '⌖', href: '/explore', tone: 'teal' },
  { title: 'AI Planner', desc: 'Tạo lộ trình theo thời gian, ngân sách và nhịp điệu của bạn.', icon: '✦', href: '/ai-planner', tone: 'purple' },
  { title: 'Lưu trú tin cậy', desc: 'Chỉ hiển thị CTA đặt phòng khi inventory đã sẵn sàng.', icon: '⌂', href: '/accommodations', tone: 'sky' },
];

const stays = [
  { name: 'Son Tra Retreat Eco-Lodge', detail: 'Sơn Trà · Đà Nẵng', price: 'Từ 1.200.000đ / đêm', tag: 'Đã xác thực' },
  { name: 'Han River Studio', detail: 'Hải Châu · Đà Nẵng', price: 'Từ 850.000đ / đêm', tag: 'Phổ biến' },
  { name: 'Mộc Nhiên Hideaway', detail: 'Hội An · Quảng Nam', price: 'Từ 980.000đ / đêm', tag: 'Mới cập nhật' },
];

export default function HomePage() {
  return (
    <div className="bg-vivugo-neutral-50">
      <section className="relative overflow-hidden bg-vivugo-neutral-900 text-white">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_78%_20%,rgba(124,92,180,0.55),transparent_34%),radial-gradient(circle_at_18%_90%,rgba(11,92,70,0.55),transparent_38%)]" aria-hidden="true" />
        <div className="section-container relative grid gap-12 py-16 sm:py-24 lg:grid-cols-[1.1fr_0.9fr] lg:items-center lg:py-28">
          <div className="max-w-2xl">
            <p className="mb-5 text-sm font-semibold text-vivugo-teal-200">Du lịch có căn cứ, đi theo cách của bạn</p>
            <h1 className="text-4xl font-bold leading-tight sm:text-6xl">
              Chuyến đi hay bắt đầu từ một câu hỏi đúng.
            </h1>
            <p className="mt-6 max-w-xl text-lg leading-8 text-white/75">
              VivuGo giúp bạn khám phá địa điểm, tìm lưu trú phù hợp và biến ý tưởng thành một lịch trình có thể thực hiện.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/explore" className="btn-primary bg-vivugo-teal-500 hover:bg-vivugo-teal-400">Khám phá ngay</Link>
              <Link href="/ai-planner" className="btn-secondary border-white/35 text-white hover:bg-white/10">Hỏi AI Planner</Link>
            </div>
            <div className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-sm text-white/60">
              <span>Thông tin có nguồn</span><span>CTA rõ ràng</span><span>Không bịa dữ liệu</span>
            </div>
          </div>

          <div className="relative mx-auto w-full max-w-md">
            <div className="absolute -inset-5 rounded-[2rem] bg-vivugo-purple-500/20 blur-2xl" aria-hidden="true" />
            <div className="relative rounded-3xl border border-white/15 bg-white/10 p-5 shadow-2xl backdrop-blur-md">
              <div className="flex items-center justify-between border-b border-white/10 pb-4">
                <div><p className="text-xs text-white/55">Gợi ý cho cuối tuần</p><p className="mt-1 font-semibold">Đà Nẵng · 3 ngày</p></div>
                <span className="rounded-full bg-vivugo-purple-500/80 px-3 py-1 text-xs">AI Planner</span>
              </div>
              <div className="space-y-3 py-5">
                {['Sơn Trà lúc bình minh', 'Bữa trưa gần biển', 'Một nơi nghỉ thật yên'].map((item, index) => (
                  <div key={item} className="flex items-center gap-3 rounded-2xl bg-white/10 p-3">
                    <span className="flex h-8 w-8 items-center justify-center rounded-full bg-vivugo-teal-500 text-sm font-bold">{index + 1}</span>
                    <div><p className="text-sm font-medium">{item}</p><p className="text-xs text-white/50">Đề xuất có kiểm tra nguồn</p></div>
                  </div>
                ))}
              </div>
              <div className="rounded-2xl bg-white p-3 text-vivugo-neutral-900"><p className="text-xs text-vivugo-neutral-500">Bạn muốn chuyến đi có nhịp độ thế nào?</p><p className="mt-1 font-semibold">Chậm · nhiều thiên nhiên</p></div>
            </div>
          </div>
        </div>
      </section>

      <main>
        <section className="section-container -mt-7 relative z-10">
          <form action="/explore" className="grid gap-3 rounded-2xl border border-vivugo-neutral-200 bg-white p-3 shadow-lg sm:grid-cols-[1fr_auto] sm:p-4" role="search">
            <label className="flex items-center gap-3 rounded-xl bg-vivugo-neutral-50 px-4 py-3">
              <span className="text-xl text-vivugo-neutral-500" aria-hidden="true">⌕</span>
              <span className="sr-only">Bạn muốn đi đâu?</span>
              <input name="q" className="w-full bg-transparent text-vivugo-neutral-900 outline-none placeholder:text-vivugo-neutral-400" placeholder="Bạn muốn khám phá nơi nào?" />
            </label>
            <button className="btn-primary" type="submit">Tìm địa điểm</button>
          </form>
        </section>

        <section className="section-container py-16 sm:py-20" aria-labelledby="highlights-title">
          <div className="mb-8 flex items-end justify-between gap-4"><div><p className="text-sm font-semibold text-vivugo-teal-700">Bắt đầu từ đây</p><h2 id="highlights-title" className="mt-2 text-3xl font-bold text-vivugo-neutral-900">Điều gì đưa bạn đi hôm nay?</h2></div><Link href="/explore" className="hidden text-sm font-semibold text-vivugo-teal-700 hover:underline sm:block">Xem tất cả</Link></div>
          <div className="grid gap-4 md:grid-cols-3">
            {highlights.map((item) => (
              <Link key={item.title} href={item.href} className="card-interactive group p-6">
                <span className={`mb-8 flex h-12 w-12 items-center justify-center rounded-2xl text-2xl ${item.tone === 'purple' ? 'bg-vivugo-purple-50 text-vivugo-purple-500' : item.tone === 'sky' ? 'bg-vivugo-sky-50 text-vivugo-sky-700' : 'bg-vivugo-teal-50 text-vivugo-teal-700'}`}>{item.icon}</span>
                <h3 className="text-lg font-semibold text-vivugo-neutral-900 group-hover:text-vivugo-teal-700">{item.title}</h3><p className="mt-2 text-sm leading-6 text-vivugo-neutral-500">{item.desc}</p><span className="mt-5 inline-block text-sm font-semibold text-vivugo-teal-700">Bắt đầu →</span>
              </Link>
            ))}
          </div>
        </section>

        <section className="bg-white py-16 sm:py-20" aria-labelledby="stays-title">
          <div className="section-container"><div className="mb-8 flex items-end justify-between gap-4"><div><p className="text-sm font-semibold text-vivugo-teal-700">Có thể đặt ngay</p><h2 id="stays-title" className="mt-2 text-3xl font-bold text-vivugo-neutral-900">Nơi nghỉ cho hành trình sắp tới</h2></div><Link href="/accommodations" className="text-sm font-semibold text-vivugo-teal-700 hover:underline">Xem thêm</Link></div>
            <div className="grid gap-5 md:grid-cols-3">{stays.map((stay, index) => <Link key={stay.name} href={`/accommodations/${index + 1}`} className="group overflow-hidden rounded-2xl border border-vivugo-neutral-200 bg-white"><div className={`aspect-[4/3] ${index === 0 ? 'bg-[linear-gradient(135deg,#0B5C46,#7DB8A6)]' : index === 1 ? 'bg-[linear-gradient(135deg,#3B8CC2,#BFE0F3)]' : 'bg-[linear-gradient(135deg,#64479B,#B79FDB)]'} p-4`}><span className="rounded-full bg-white/90 px-3 py-1 text-xs font-semibold text-vivugo-neutral-700">{stay.tag}</span></div><div className="p-5"><h3 className="font-semibold text-vivugo-neutral-900 group-hover:text-vivugo-teal-700">{stay.name}</h3><p className="mt-1 text-sm text-vivugo-neutral-500">{stay.detail}</p><p className="mt-4 text-sm font-semibold text-vivugo-neutral-900">{stay.price}</p></div></Link>)}</div>
          </div>
        </section>

        <section className="section-container py-16 sm:py-20" aria-labelledby="offline-title"><div className="grid gap-8 rounded-3xl bg-vivugo-teal-50 p-8 sm:p-12 lg:grid-cols-[1fr_auto] lg:items-center"><div><p className="text-sm font-semibold text-vivugo-teal-700">Khi kết nối không ổn định</p><h2 id="offline-title" className="mt-2 text-3xl font-bold text-vivugo-neutral-900">Vẫn biết mình đang làm gì tiếp theo.</h2><p className="mt-3 max-w-xl leading-7 text-vivugo-neutral-500">Các trạng thái tải, trống, lỗi và offline đều có hướng xử lý rõ ràng — không để bạn mắc kẹt giữa hành trình.</p></div><Link href="/explore" className="btn-primary w-fit">Xem địa điểm quanh đây</Link></div></section>
      </main>
    </div>
  );
}
