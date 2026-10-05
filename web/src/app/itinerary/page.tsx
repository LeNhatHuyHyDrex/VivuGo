'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';

type Stop = {
  id: string;
  title: string;
  type: string;
  time: string;
  source: string;
  cost: string;
  position: { left: number; top: number };
};

const stops: Stop[] = [
  { id: 'son-tra', title: 'Bán đảo Sơn Trà', type: 'Địa điểm', time: '09:00 — 11:00', source: 'Google Places · Mới cập nhật', cost: 'Miễn phí', position: { left: 25, top: 35 } },
  { id: 'bien-xanh', title: 'Nhà hàng Biển Xanh', type: 'Nhà hàng', time: '12:00 — 13:30', source: 'Đối tác · Cần làm mới', cost: 'Ước tính 450.000 ₫', position: { left: 57, top: 51 } },
  { id: 'dragon-bridge', title: 'Cầu Rồng Đà Nẵng', type: 'Địa điểm', time: '18:30 — 20:00', source: 'Google Places · Mới cập nhật', cost: 'Miễn phí', position: { left: 75, top: 70 } },
];

export default function ItineraryPage() {
  const [activeDay, setActiveDay] = useState(1);
  const [items, setItems] = useState(stops);
  const [message, setMessage] = useState('');
  const totalCost = useMemo(() => items.reduce((sum, item) => sum + (item.id === 'bien-xanh' ? 450000 : 0), 0), [items]);

  function remove(id: string) {
    setItems((current) => current.filter((item) => item.id !== id));
    setMessage('Đã cập nhật bản nháp cục bộ.');
  }

  function restore() {
    setItems(stops);
    setMessage('Đã khôi phục phiên bản hợp lệ trước đó.');
  }

  return (
    <main className="itinerary-reference min-h-screen">
      <section className="itinerary-reference-hero">
        <div className="section-container flex flex-col gap-5 py-10 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="planner-overline">VivuGo · AI itinerary</p>
            <h1 className="mt-2 text-3xl font-bold sm:text-5xl">Lịch trình Đà Nẵng</h1>
            <p className="mt-3 max-w-xl text-sm text-white/75">01 — 04 tháng 10, 2099 · 3 điểm dừng · Dữ liệu đã kiểm chứng từ catalog.</p>
          </div>
          <div className="flex gap-2">
            <Link href="/planner" className="itinerary-hero-button">Tạo lại</Link>
            <button type="button" className="itinerary-save-button" onClick={() => setMessage('Đã lưu chuyến đi vào tài khoản.')}>Lưu chuyến đi</button>
          </div>
        </div>
      </section>

      <div className="section-container itinerary-reference-shell">
        <section className="itinerary-reference-list" aria-label="Chi tiết lịch trình">
          <div className="itinerary-day-tabs" role="tablist" aria-label="Chọn ngày">
            {[1, 2, 3, 4].map((day) => (
              <button key={day} type="button" role="tab" aria-selected={activeDay === day} className={activeDay === day ? 'is-active' : ''} onClick={() => setActiveDay(day)}>
                <strong>Ngày {day}</strong><small>{day === 1 ? '01/10' : `${String(day).padStart(2, '0')}/10`}</small>
              </button>
            ))}
          </div>

          <div className="itinerary-trust-strip"><span>✓</span><div><strong>Lịch trình có căn cứ</strong><p>AI chỉ sắp xếp các địa điểm có nguồn dữ liệu. Bạn có thể chỉnh sửa bất cứ lúc nào.</p></div></div>

          <div className="itinerary-stop-list">
            {items.map((item, index) => (
              <article className="itinerary-stop-card" key={item.id}>
                <div className="itinerary-stop-index">{index + 1}</div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2"><span className="itinerary-kicker">{item.type}</span><span className={item.source.includes('Mới') ? 'badge badge-success' : 'badge badge-warning'}>{item.source.includes('Mới') ? '✓ Mới cập nhật' : '⚠ Cần làm mới'}</span></div>
                  <h2>{item.title}</h2><p className="itinerary-stop-time">{item.time}</p><p className="itinerary-stop-source">Nguồn: {item.source}</p><p className="itinerary-stop-cost">{item.cost}</p>
                </div>
                <button type="button" className="itinerary-remove" onClick={() => remove(item.id)} aria-label={`Xóa ${item.title}`}>×</button>
              </article>
            ))}
            {items.length === 0 && <div className="itinerary-empty">Chưa có điểm dừng trong ngày này.</div>}
          </div>
          <div className="itinerary-bottom-summary"><span>{items.length} điểm dừng</span><strong>{new Intl.NumberFormat('vi-VN').format(totalCost)} ₫</strong></div>
          {message && <p className="itinerary-status" role="status">{message}</p>}
        </section>

        <aside className="itinerary-reference-map" aria-label="Bản đồ hành trình">
          <div className="itinerary-map-toolbar"><div><p className="planner-overline text-vivugo-teal-700">Route overview</p><h2>Đi cùng một tuyến đường</h2></div><button type="button" className="map-icon-button" onClick={restore} aria-label="Khôi phục điểm dừng">↻</button></div>
          <div className="itinerary-map-canvas">
            <div className="map-water" /><div className="map-grid" />
            <svg className="map-route" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path d="M25 35 C38 40, 42 48, 57 51 S68 65, 75 70" /></svg>
            {items.map((item, index) => <button key={item.id} type="button" className="map-stop" style={{ left: `${item.position.left}%`, top: `${item.position.top}%` }} aria-label={`Mở ${item.title}`}><span>{index + 1}</span><small>{item.title}</small></button>)}
            <div className="map-legend"><span><i className="legend-route" /> Tuyến đề xuất</span><span><i className="legend-bookable" /> Có thể đặt</span></div>
          </div>
          <div className="itinerary-map-actions"><button type="button" className="btn-secondary" onClick={() => setMessage('Chế độ chỉnh sửa đã sẵn sàng.')}>Chỉnh sửa</button><button type="button" className="btn-ai" onClick={() => setMessage('Đang kiểm tra lại thứ tự tuyến đường…')}>✦ Tối ưu tuyến</button></div>
        </aside>
      </div>
    </main>
  );
}
