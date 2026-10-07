'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';

const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL || process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000/v1';
const destinations = ['Đà Nẵng', 'Huế', 'Hội An'];
const preferences = ['Thiên nhiên', 'Ẩm thực', 'Biển', 'Di sản', 'Nghỉ dưỡng'];
const steps = ['Điểm đến & thời gian', 'Ngân sách & người đi', 'Phong cách hành trình'];

export default function PlannerPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [step, setStep] = useState(0);
  const [destination, setDestination] = useState('Đà Nẵng');
  const [selectedEntityIds, setSelectedEntityIds] = useState<string[]>([]);
  const [startDate, setStartDate] = useState('2099-10-01');
  const [endDate, setEndDate] = useState('2099-10-03');
  const [travelers, setTravelers] = useState(2);
  const [budget, setBudget] = useState(5000000);
  const [selected, setSelected] = useState<string[]>(['Thiên nhiên']);
  const [message, setMessage] = useState('');
  const [generating, setGenerating] = useState(false);

  useEffect(() => {
    const selectedQuery = searchParams.get('selected');
    if (selectedQuery) setSelectedEntityIds(selectedQuery.split(',').map((value) => value.trim()).filter(Boolean));
    const saved = window.localStorage.getItem('vivugo-planner-draft');
    if (!saved) return;
    try {
      const draft = JSON.parse(saved) as Record<string, unknown>;
      setDestination(String(draft.destination ?? 'Đà Nẵng'));
      setStartDate(String(draft.startDate ?? '2099-10-01'));
      setEndDate(String(draft.endDate ?? '2099-10-03'));
      setTravelers(Number(draft.travelers ?? 2));
      setBudget(Number(draft.budget ?? 5000000));
      setSelected(Array.isArray(draft.selected) ? draft.selected.map(String) : ['Thiên nhiên']);
    } catch { window.localStorage.removeItem('vivugo-planner-draft'); }
  }, [searchParams]);

  const valid = Boolean(destination.trim()) && endDate > startDate && travelers >= 1 && travelers <= 20 && budget >= 0;
  const days = useMemo(() => Math.max(1, Math.round((new Date(endDate).getTime() - new Date(startDate).getTime()) / 86400000)), [startDate, endDate]);

  function saveDraft() {
    window.localStorage.setItem('vivugo-planner-draft', JSON.stringify({ destination, startDate, endDate, travelers, budget, selected }));
    setMessage('Đã lưu bản nháp trên thiết bị.');
  }

  async function generate() {
    if (!valid || generating) return;
    saveDraft();
    setGenerating(true);
    setMessage('Đang lấy dữ liệu catalog và kiểm tra ràng buộc...');
    try {
      const response = await fetch(`${API_BASE}/ai/planner/generate`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ destination, startDate, endDate, travelers, budgetMinor: budget, currency: 'VND', preferences: selected, transport: 'MOTORBIKE', ...(selectedEntityIds.length > 0 ? { entityIds: selectedEntityIds } : {}) }),
      });
      if (!response.ok) throw new Error('planner request failed');
      const result = (await response.json()) as { data: unknown };
      window.sessionStorage.setItem('vivugo-latest-plan', JSON.stringify(result.data));
      router.push('/itinerary');
    } catch { setMessage('Không thể tạo lịch trình. Hãy kiểm tra backend và thử lại.'); }
    finally { setGenerating(false); }
  }

  function next() { if (step === 0 && (!destination || endDate <= startDate)) return; setStep((current) => Math.min(2, current + 1)); }
  function back() { setStep((current) => Math.max(0, current - 1)); }

  return (
    <main className="planner-page min-h-screen bg-[#f4f8f7] pb-16">
      <section className="planner-hero">
        <div className="section-container planner-hero-inner">
          <div className="max-w-3xl">
            <p className="planner-overline">VivuGo · AI travel planner</p>
            <h1>Thiết kế chuyến đi<br /><em>theo cách của bạn.</em></h1>
            <p className="planner-intro">Chọn vài điều bạn quan tâm. VivuGo sẽ tạo lịch trình dựa trên dữ liệu catalog có nguồn, để bạn luôn biết điều gì đã được kiểm chứng.</p>
          </div>
          <div className="planner-orbit" aria-hidden="true"><span>✦</span><i /></div>
        </div>
      </section>

      <div className="section-container planner-layout">
        <aside className="planner-steps" aria-label="Tiến trình lập kế hoạch">
          <p className="planner-overline text-[#139f91]">Tạo hành trình</p>
          <ol>{steps.map((label, index) => <li key={label} className={index === step ? 'is-active' : index < step ? 'is-done' : ''}><button type="button" onClick={() => index <= step && setStep(index)} disabled={index > step}><span>{index < step ? '✓' : `0${index + 1}`}</span>{label}</button></li>)}</ol>
          <div className="planner-trust-note"><span>✦</span><div><strong>AI có căn cứ</strong><p>Chỉ dùng dữ liệu VivuGo và hiển thị cảnh báo khi thông tin chưa đủ.</p></div></div>
        </aside>

        <section className="planner-card" aria-labelledby="planner-step-title">
          <div className="planner-card-top"><span>Bước {step + 1} / 3</span><span>{Math.round(((step + 1) / 3) * 100)}%</span></div>
          <div className="planner-progress"><span style={{ width: `${((step + 1) / 3) * 100}%` }} /></div>
          {selectedEntityIds.length > 0 && <div className="planner-selection">✓ Đã mang theo {selectedEntityIds.length} địa điểm từ Explore. Planner sẽ ưu tiên lựa chọn này nếu phù hợp với điểm đến.</div>}

          {step === 0 && <div className="planner-step-content"><p className="planner-kicker">Bắt đầu từ nơi bạn muốn đến</p><h2 id="planner-step-title">Bạn muốn đi đâu?</h2><p className="planner-muted">Chọn điểm đến và khoảng thời gian. Bạn có thể thay đổi mọi thứ sau đó.</p><div className="planner-destination-grid">{destinations.map((value) => <button key={value} type="button" onClick={() => setDestination(value)} className={destination === value ? 'planner-choice is-selected' : 'planner-choice'}><span className="planner-choice-icon">{value === 'Đà Nẵng' ? '◒' : value === 'Huế' ? '⌂' : '◌'}</span><strong>{value}</strong><small>Điểm đến trong catalog</small>{destination === value && <b>✓</b>}</button>)}</div><div className="planner-form-grid"><label>Ngày bắt đầu<input type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} /></label><label>Ngày kết thúc<input type="date" value={endDate} onChange={(event) => setEndDate(event.target.value)} /></label></div>{endDate <= startDate && <p className="planner-error">Ngày kết thúc phải sau ngày bắt đầu.</p>}</div>}

          {step === 1 && <div className="planner-step-content"><p className="planner-kicker">Để VivuGo cân đối lịch trình</p><h2 id="planner-step-title">Chuyến đi của bạn có bao nhiêu người?</h2><p className="planner-muted">Thông tin này chỉ dùng để điều chỉnh gợi ý và ngân sách, không tự động đặt dịch vụ.</p><div className="planner-number-field"><label>Số người</label><div><button type="button" onClick={() => setTravelers(Math.max(1, travelers - 1))} aria-label="Giảm số người">−</button><strong>{travelers}</strong><button type="button" onClick={() => setTravelers(Math.min(20, travelers + 1))} aria-label="Tăng số người">+</button></div><small>Tối đa 20 người / kế hoạch</small></div><label className="planner-budget">Ngân sách dự kiến <span>{new Intl.NumberFormat('vi-VN').format(budget)} ₫</span><input type="range" min="0" max="50000000" step="500000" value={budget} onChange={(event) => setBudget(Number(event.target.value))} /><span className="planner-range-labels"><small>Không giới hạn</small><small>50 triệu ₫</small></span></label><div className="planner-summary-line"><span>{destination}</span><span>{days} ngày · {travelers} người</span></div></div>}

          {step === 2 && <div className="planner-step-content"><p className="planner-kicker">Một chút cảm hứng cho AI</p><h2 id="planner-step-title">Bạn thích trải nghiệm nào?</h2><p className="planner-muted">Chọn một hoặc nhiều phong cách. AI sẽ giải thích cách các lựa chọn ảnh hưởng đến lịch trình.</p><div className="planner-preference-grid">{preferences.map((value) => <button key={value} type="button" onClick={() => setSelected((items) => items.includes(value) ? items.filter((item) => item !== value) : [...items, value])} className={selected.includes(value) ? 'planner-preference is-selected' : 'planner-preference'}><span>{value === 'Thiên nhiên' ? '⌁' : value === 'Ẩm thực' ? '♨' : value === 'Biển' ? '∿' : value === 'Di sản' ? '⌂' : '✧'}</span><strong>{value}</strong>{selected.includes(value) && <b>✓</b>}</button>)}</div><div className="planner-ai-explain"><span>✦</span><div><strong>Gợi ý từ VivuGo AI</strong><p>{selected.length ? `Bạn đang ưu tiên ${selected.join(', ').toLowerCase()}. Lịch trình sẽ cân nhắc các điểm có tín hiệu phù hợp từ catalog.` : 'Chọn phong cách để nhận giải thích phù hợp.'}</p></div></div></div>}

          <div className="planner-actions"><button type="button" onClick={saveDraft} className="planner-save">Lưu bản nháp</button><div className="flex gap-3">{step > 0 && <button type="button" onClick={back} className="btn-secondary">Quay lại</button>}{step < 2 ? <button type="button" onClick={next} className="btn-primary rounded-full px-6">Tiếp tục →</button> : <button type="button" disabled={!valid || generating} onClick={generate} className="btn-primary rounded-full px-6 disabled:opacity-40">{generating ? 'Đang tạo…' : 'Tạo lịch trình ✦'}</button>}</div></div>
          {message && <p role="status" className="mt-4 text-sm text-[#139f91]">{message}</p>}
        </section>
      </div>
    </main>
  );
}
