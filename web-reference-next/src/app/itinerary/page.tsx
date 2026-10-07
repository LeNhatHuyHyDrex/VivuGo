'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import RouteRibbon, { type RouteStop } from '@/components/route-ribbon';
import { ApiError, apiClient, isAuthRequiredError } from '@/lib/api-client';

type PlanItem = {
  entityId: string;
  title: string;
  type: string;
  date: string;
  startTime: string;
  endTime: string;
  source: { source: string; freshness: string };
};
type Plan = {
  request: {
    destination: string;
    startDate: string;
    endDate: string;
    travelers: number;
    budgetMinor: number;
  };
  days: Array<{ date: string; items: PlanItem[] }>;
  warnings: string[];
};
export default function ItineraryPage() {
  const [plan, setPlan] = useState<Plan | null>(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const [authRequired, setAuthRequired] = useState(false);

  useEffect(() => {
    const raw = window.sessionStorage.getItem('vivugo-latest-plan');
    if (!raw) return;
    try {
      setPlan(JSON.parse(raw) as Plan);
    } catch {
      window.sessionStorage.removeItem('vivugo-latest-plan');
    }
  }, []);

  const itemCount = useMemo(
    () => plan?.days.reduce((count, day) => count + day.items.length, 0) ?? 0,
    [plan]
  );

  const routeStops = useMemo<RouteStop[]>(
    () => plan?.days.flatMap((day) => day.items.map((item) => ({ id: item.entityId, name: item.title, detail: item.type, time: item.startTime }))) ?? [],
    [plan]
  );

  function removeItem(dayIndex: number, itemIndex: number) {
    if (!plan) return;
    const next = structuredClone(plan);
    next.days[dayIndex].items.splice(itemIndex, 1);
    setPlan(next);
    window.sessionStorage.setItem('vivugo-latest-plan', JSON.stringify(next));
    setMessage('Đã xoá điểm khỏi bản nháp lịch trình.');
  }

  async function saveTrip() {
    if (!plan || saved || saving) return;
    setMessage('');
    setError('');
    setAuthRequired(false);
    setSaving(true);
    try {
      await apiClient.post('/trips', {
        title: `Chuyến đi ${plan.request.destination}`,
        destination: plan.request.destination,
        items: plan.days.flatMap((day) =>
          day.items.map((item) => ({
            id: item.entityId,
            entityId: item.entityId,
            kind: item.type === 'RESTAURANT' ? 'RESTAURANT' : 'PLACE',
            title: item.title,
            date: item.date,
            startTime: item.startTime,
            endTime: item.endTime,
            source: 'AI_GENERATED',
          }))
        ),
      });
      setSaved(true);
      setMessage('Đã lưu chuyến đi vào tài khoản của bạn.');
    } catch (caught) {
      if (isAuthRequiredError(caught)) {
        setAuthRequired(true);
        setError('Bạn cần đăng nhập trước khi lưu chuyến đi.');
      } else {
        setError(
          caught instanceof ApiError
            ? caught.message
            : 'Không thể lưu chuyến đi. Hãy kiểm tra backend.'
        );
      }
    } finally {
      setSaving(false);
    }
  }

  if (!plan)
    return (
      <main className="section-container max-w-3xl py-16">
        <div className="card p-8 text-center">
          <h1 className="text-2xl font-bold">Chưa có lịch trình</h1>
          <p className="mt-2 text-vivugo-neutral-500">Hãy tạo một kế hoạch từ dữ liệu catalog trước.</p>
          <Link href="/planner" className="btn-primary mt-6">Mở AI Planner</Link>
        </div>
      </main>
    );

  return (
    <main className="itinerary-page min-h-screen bg-[#f4f8f7]">
      <header className="itinerary-hero">
        <div className="section-container flex flex-col gap-5 py-12 sm:flex-row sm:items-end sm:justify-between">
          <div><p className="planner-overline">VivuGo · itinerary</p><h1>{plan.request.destination}</h1><p>{plan.request.startDate} → {plan.request.endDate} · {itemCount} điểm · nguồn backend</p></div>
          <div className="flex gap-3"><Link href="/planner" className="itinerary-hero-button">Tạo lại</Link><button type="button" onClick={saveTrip} disabled={saved || saving} className="itinerary-save-button disabled:opacity-50">{saved ? 'Đã lưu' : saving ? 'Đang lưu…' : 'Lưu chuyến đi'}</button></div>
        </div>
      </header>
      <div className="section-container itinerary-shell">
        <section className="itinerary-main">
          {plan.warnings.map((warning) => <div key={warning} className="mb-5 rounded-xl border border-vivugo-amber-200 bg-vivugo-amber-50 p-4 text-sm text-vivugo-amber-800">{warning}</div>)}
          <div className="itinerary-route-card"><div className="mb-4 flex items-center justify-between"><div><p className="planner-overline text-[#139f91]">Route overview</p><h2>Hành trình của bạn</h2></div><span>{plan.days.length} ngày</span></div><RouteRibbon stops={routeStops} variant="compact" /></div>
          <div className="itinerary-day-tabs" role="tablist">{plan.days.map((day, index) => <a key={day.date} href={`#day-${index + 1}`} className={index === 0 ? 'is-active' : ''}>Ngày {index + 1}<small>{day.date}</small></a>)}</div>
          <div className="space-y-5">
            {plan.days.map((day, dayIndex) => <article id={`day-${dayIndex + 1}`} key={day.date} className="itinerary-day-card"><div className="itinerary-day-heading"><span>0{dayIndex + 1}</span><div><p>Ngày {dayIndex + 1}</p><h2>{day.date}</h2></div><small>{day.items.length} điểm dừng</small></div><div className="itinerary-items">{day.items.map((item, itemIndex) => <div key={`${item.entityId}-${itemIndex}`} className="itinerary-stop"><span className="itinerary-stop-number">{itemIndex + 1}</span><div className="min-w-0 flex-1"><h3>{item.title}</h3><p>{item.startTime} — {item.endTime} · {item.type}</p><small>Nguồn: {item.source.source} · {item.source.freshness}</small></div><button type="button" onClick={() => removeItem(dayIndex, itemIndex)} aria-label={`Xoá ${item.title}`}>Xoá</button></div>)}{day.items.length === 0 && <p className="rounded-xl border border-dashed border-vivugo-neutral-300 p-5 text-sm text-vivugo-neutral-500">Ngày này chưa có điểm.</p>}</div></article>)}
          </div>
        </section>
        <aside className="itinerary-map-column">
          <div className="itinerary-map-card"><div className="itinerary-map-grid" aria-hidden="true"><span className="itinerary-route-dot dot-one">1</span><span className="itinerary-route-dot dot-two">2</span><span className="itinerary-route-dot dot-three">3</span><i className="itinerary-route-line" /></div><div className="itinerary-map-copy"><p className="planner-overline">Bản đồ hành trình</p><h2>Đi cùng một tuyến đường</h2><p>Các điểm dừng trong lịch trình được lấy từ catalog backend. Bản đồ nền sẽ hiển thị khi provider bản đồ được cấu hình.</p></div></div>
          <div className="itinerary-constraints"><h2>Thông tin chuyến đi</h2><ul><li><b>✓</b>{plan.request.travelers} người</li><li><b>✓</b>{new Intl.NumberFormat('vi-VN').format(plan.request.budgetMinor)} ₫ ngân sách</li><li><b>✓</b>Dữ liệu có provenance</li><li><b>✓</b>Có thể chỉnh sửa cục bộ</li></ul></div>
          {message && <div className="card p-5"><p role="status" className="text-sm text-vivugo-mint-700">{message}</p><Link href="/trips" className="mt-3 inline-block text-sm font-semibold text-vivugo-teal-700 hover:underline">Xem chuyến đi của tôi</Link></div>}
          {error && <div className="card p-5"><p role="alert" className="text-sm text-vivugo-red-700">{error}</p>{authRequired && <Link href="/auth/login" className="mt-3 inline-block text-sm font-semibold text-vivugo-teal-700 hover:underline">Đăng nhập</Link>}</div>}
        </aside>
      </div>
    </main>
  );
}
