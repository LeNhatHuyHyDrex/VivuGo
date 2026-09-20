'use client';

import { useMemo, useState } from 'react';

type ClaimStatus = 'SUBMITTED' | 'IN_REVIEW' | 'APPROVED' | 'REJECTED' | 'REQUESTED_INFO';
type Decision = 'APPROVED' | 'REJECTED' | 'REQUESTED_INFO';

type Claim = {
  id: string;
  placeId: string;
  placeName: string;
  partner: string;
  submittedAt: string;
  status: ClaimStatus;
  trustScore: number;
  locationMatch: 'MATCH' | 'REVIEW';
  evidence: Array<{ name: string; kind: 'LICENSE' | 'OWNERSHIP' | 'PHOTO'; verified: boolean }>;
  events: Array<{ label: string; detail: string; at: string; tone: 'neutral' | 'teal' | 'amber' | 'red' }>;
};

const INITIAL_CLAIMS: Claim[] = [
  {
    id: 'clm_01HZX7VIVUGO',
    placeId: 'google-place-1',
    placeName: 'Son Tra Retreat Eco-Lodge',
    partner: 'Công ty Du lịch Sơn Trà',
    submittedAt: '18/09/2026 · 14:32',
    status: 'SUBMITTED',
    trustScore: 82,
    locationMatch: 'MATCH',
    evidence: [
      { name: 'Giấy phép kinh doanh.pdf', kind: 'LICENSE', verified: true },
      { name: 'Hop-dong-thue-mat-bang.pdf', kind: 'OWNERSHIP', verified: false },
      { name: 'mat-tien-co-so.jpg', kind: 'PHOTO', verified: true },
    ],
    events: [
      { label: 'Claim submitted', detail: 'Partner đã gửi yêu cầu xác minh', at: '14:32', tone: 'teal' },
      { label: 'Evidence uploaded', detail: '3 tệp riêng tư đã được lưu', at: '14:31', tone: 'neutral' },
      { label: 'Draft created', detail: 'Place ID khớp với catalog', at: '14:28', tone: 'neutral' },
    ],
  },
  {
    id: 'clm_01HZX6PARTNER',
    placeId: 'google-place-2',
    placeName: 'Nhà hàng Biển Xanh',
    partner: 'Hộ kinh doanh Biển Xanh',
    submittedAt: '18/09/2026 · 10:18',
    status: 'IN_REVIEW',
    trustScore: 61,
    locationMatch: 'REVIEW',
    evidence: [
      { name: 'business-registration.png', kind: 'LICENSE', verified: false },
      { name: 'signboard.jpg', kind: 'PHOTO', verified: true },
    ],
    events: [
      { label: 'Review started', detail: 'Admin A đang kiểm tra hồ sơ', at: '11:04', tone: 'amber' },
      { label: 'Claim submitted', detail: 'Thiếu bằng chứng quyền vận hành', at: '10:18', tone: 'teal' },
    ],
  },
];

const statusLabel: Record<ClaimStatus, string> = {
  SUBMITTED: 'Chờ xử lý',
  IN_REVIEW: 'Đang xem xét',
  APPROVED: 'Đã duyệt',
  REJECTED: 'Từ chối',
  REQUESTED_INFO: 'Cần bổ sung',
};

const statusClass: Record<ClaimStatus, string> = {
  SUBMITTED: 'bg-vivugo-sky-50 text-vivugo-sky-700',
  IN_REVIEW: 'bg-vivugo-amber-50 text-vivugo-amber-700',
  APPROVED: 'bg-vivugo-mint-50 text-vivugo-mint-700',
  REJECTED: 'bg-vivugo-red-50 text-vivugo-red-700',
  REQUESTED_INFO: 'bg-vivugo-purple-50 text-vivugo-purple-700',
};

function Icon({ name }: { name: 'check' | 'alert' | 'document' | 'location' | 'shield' }) {
  const paths = {
    check: 'M5 12.5 9.2 17 19 7',
    alert: 'M12 8v4m0 4h.01M10.3 3.7 2.4 17.4a1.5 1.5 0 0 0 1.3 2.2h16.6a1.5 1.5 0 0 0 1.3-2.2L13.7 3.7a2 2 0 0 0-3.4 0Z',
    document: 'M7 3.5h7l3 3V20.5H7zM14 3.5v4h3M9.5 12h5M9.5 15.5h5',
    location: 'M12 21s6-5.4 6-11a6 6 0 1 0-12 0c0 5.6 6 11 6 11Zm0-8.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z',
    shield: 'M12 3 19 6v5c0 4.6-3 8.2-7 10-4-1.8-7-5.4-7-10V6zM9 12l2 2 4-4',
  };
  return <svg aria-hidden="true" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}><path strokeLinecap="round" strokeLinejoin="round" d={paths[name]} /></svg>;
}

export default function ClaimsReviewPage() {
  const [claims, setClaims] = useState(INITIAL_CLAIMS);
  const [selectedId, setSelectedId] = useState(INITIAL_CLAIMS[0].id);
  const [filter, setFilter] = useState<'ALL' | ClaimStatus>('ALL');
  const [decision, setDecision] = useState<Decision | null>(null);
  const [reason, setReason] = useState('');
  const [confirmation, setConfirmation] = useState(false);
  const [notice, setNotice] = useState('');

  const visibleClaims = useMemo(
    () => claims.filter((claim) => filter === 'ALL' || claim.status === filter),
    [claims, filter],
  );
  const selected = claims.find((claim) => claim.id === selectedId) ?? claims[0];
  const needsReason = decision === 'REJECTED' || decision === 'REQUESTED_INFO';

  function openDecision(next: Decision) {
    setDecision(next);
    setReason('');
    setConfirmation(false);
    setNotice('');
  }

  function applyDecision() {
    if (!decision || !selected || !confirmation || (needsReason && reason.trim().length < 10)) return;
    const nextStatus: ClaimStatus = decision;
    const eventLabel = decision === 'APPROVED' ? 'Claim approved' : decision === 'REJECTED' ? 'Claim rejected' : 'More information requested';
    setClaims((current) => current.map((claim) => claim.id === selected.id ? {
      ...claim,
      status: nextStatus,
      events: [{ label: eventLabel, detail: reason.trim() || 'Evidence đạt checklist thủ công', at: 'vừa xong', tone: decision === 'APPROVED' ? 'teal' : 'amber' }, ...claim.events],
    } : claim));
    setNotice(`Đã ghi nhận quyết định: ${statusLabel[nextStatus]}. Audit event đã được tạo.`);
    setDecision(null);
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-vivugo-purple-600">AC-CLAIMS-REVIEW</p>
          <h1 className="mt-2 text-2xl font-bold text-vivugo-neutral-900">Xem xét claim địa điểm</h1>
          <p className="mt-1 max-w-2xl text-sm text-vivugo-neutral-500">Đối chiếu Place, bằng chứng và tín hiệu vị trí trước khi quyết định. Trust score chỉ là tín hiệu hỗ trợ, không tự động phê duyệt.</p>
        </div>
        <div className="rounded-xl border border-vivugo-purple-200 bg-vivugo-purple-50 px-4 py-3 text-sm text-vivugo-purple-800">
          <div className="flex items-center gap-2 font-semibold"><Icon name="shield" /> Quyền: claim.review</div>
          <p className="mt-1 text-xs">Mọi quyết định đều cần confirmation và lưu audit.</p>
        </div>
      </header>

      {notice && <div role="status" className="rounded-lg border border-vivugo-mint-200 bg-vivugo-mint-50 px-4 py-3 text-sm text-vivugo-mint-700">{notice}</div>}

      <div className="grid gap-6 xl:grid-cols-[340px_minmax(0,1fr)]">
        <section className="card overflow-hidden" aria-label="Claim queue">
          <div className="border-b border-vivugo-neutral-200 p-4">
            <div className="flex items-center justify-between"><h2 className="font-semibold text-vivugo-neutral-900">Hàng đợi review</h2><span className="rounded-full bg-vivugo-neutral-100 px-2.5 py-1 text-xs font-semibold text-vivugo-neutral-600">{visibleClaims.length} hồ sơ</span></div>
            <label className="sr-only" htmlFor="claim-filter">Lọc trạng thái</label>
            <select id="claim-filter" value={filter} onChange={(event) => setFilter(event.target.value as typeof filter)} className="input-field mt-3">
              <option value="ALL">Tất cả trạng thái</option>
              {Object.entries(statusLabel).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </div>
          <div className="divide-y divide-vivugo-neutral-200">
            {visibleClaims.map((claim) => <button key={claim.id} type="button" onClick={() => { setSelectedId(claim.id); setNotice(''); }} className={`w-full p-4 text-left transition-colors hover:bg-vivugo-neutral-50 ${claim.id === selected?.id ? 'border-l-4 border-vivugo-teal-700 bg-vivugo-teal-50' : 'border-l-4 border-transparent'}`}>
              <div className="flex items-start justify-between gap-3"><span className="font-semibold text-vivugo-neutral-900">{claim.placeName}</span><span className={`shrink-0 rounded-full px-2 py-1 text-[11px] font-semibold ${statusClass[claim.status]}`}>{statusLabel[claim.status]}</span></div>
              <p className="mt-1 text-xs text-vivugo-neutral-500">{claim.partner}</p>
              <div className="mt-3 flex items-center justify-between text-xs text-vivugo-neutral-500"><span>{claim.submittedAt}</span><span className="font-semibold text-vivugo-neutral-700">Trust {claim.trustScore}</span></div>
            </button>)}
          </div>
        </section>

        {selected && <section className="space-y-6" aria-label="Claim detail">
          <div className="card p-5 sm:p-6">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between"><div><div className="flex flex-wrap items-center gap-2"><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${statusClass[selected.status]}`}>{statusLabel[selected.status]}</span><span className="font-mono text-xs text-vivugo-neutral-400">{selected.id}</span></div><h2 className="mt-3 text-xl font-bold text-vivugo-neutral-900">{selected.placeName}</h2><p className="mt-1 text-sm text-vivugo-neutral-500">{selected.partner} · Place ID <span className="font-mono">{selected.placeId}</span></p></div><div className="flex gap-2"><button type="button" onClick={() => openDecision('REQUESTED_INFO')} className="btn-secondary text-sm">Yêu cầu bổ sung</button><button type="button" onClick={() => openDecision('REJECTED')} className="btn-danger text-sm">Từ chối</button><button type="button" onClick={() => openDecision('APPROVED')} className="btn-primary text-sm">Duyệt claim</button></div></div>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <div className="card p-5"><div className="flex items-center justify-between"><h3 className="font-semibold text-vivugo-neutral-900">Đối chiếu tín hiệu</h3><span className="text-xs text-vivugo-neutral-400">Assistive only</span></div><div className="mt-4 grid grid-cols-2 gap-3"><div className="rounded-lg bg-vivugo-neutral-50 p-3"><p className="text-xs text-vivugo-neutral-500">Trust score</p><p className="mt-1 text-2xl font-bold text-vivugo-purple-600">{selected.trustScore}<span className="text-sm font-normal text-vivugo-neutral-400">/100</span></p></div><div className="rounded-lg bg-vivugo-neutral-50 p-3"><p className="text-xs text-vivugo-neutral-500">GPS / Place</p><p className={`mt-1 font-semibold ${selected.locationMatch === 'MATCH' ? 'text-vivugo-mint-700' : 'text-vivugo-amber-700'}`}>{selected.locationMatch === 'MATCH' ? 'Khớp vị trí' : 'Cần kiểm tra'}</p></div></div><div className="mt-4 space-y-3 text-sm"><div className="flex gap-3"><Icon name="location" /><div><p className="font-medium text-vivugo-neutral-800">Tọa độ catalog</p><p className="text-xs text-vivugo-neutral-500">16.0544, 108.2022 · bán kính tín hiệu 42m</p></div></div><div className="flex gap-3"><Icon name="alert" /><div><p className="font-medium text-vivugo-neutral-800">EXIF ảnh</p><p className="text-xs text-vivugo-neutral-500">Chưa dùng để tự động quyết định; cần kiểm tra thủ công.</p></div></div></div></div>

            <div className="card p-5"><div className="flex items-center justify-between"><h3 className="font-semibold text-vivugo-neutral-900">Evidence riêng tư</h3><span className="text-xs text-vivugo-neutral-400">{selected.evidence.length} tệp</span></div><div className="mt-4 space-y-3">{selected.evidence.map((file) => <div key={file.name} className="flex items-center gap-3 rounded-lg border border-vivugo-neutral-200 p-3"><div className="rounded-lg bg-vivugo-sky-50 p-2 text-vivugo-sky-700"><Icon name="document" /></div><div className="min-w-0 flex-1"><p className="truncate text-sm font-medium text-vivugo-neutral-800">{file.name}</p><p className="mt-0.5 text-xs text-vivugo-neutral-500">{file.kind} · SHA-256 đã lưu</p></div>{file.verified ? <span className="text-vivugo-mint-700" title="Đã kiểm tra"><Icon name="check" /></span> : <span className="text-vivugo-amber-700" title="Cần kiểm tra"><Icon name="alert" /></span>}</div>)}</div></div>
          </div>

          <div className="card p-5"><h3 className="font-semibold text-vivugo-neutral-900">Audit timeline</h3><div className="mt-5 space-y-5">{selected.events.map((event, index) => <div key={`${event.label}-${event.at}`} className="relative flex gap-3"><div className={`relative z-10 mt-0.5 h-3 w-3 shrink-0 rounded-full ${event.tone === 'teal' ? 'bg-vivugo-teal-600' : event.tone === 'amber' ? 'bg-vivugo-amber-500' : event.tone === 'red' ? 'bg-vivugo-red-500' : 'bg-vivugo-neutral-300'}`} />{index < selected.events.length - 1 && <div className="absolute left-[5px] top-3 h-full w-px bg-vivugo-neutral-200" />}<div className="-mt-1 flex-1"><div className="flex justify-between gap-4"><p className="text-sm font-semibold text-vivugo-neutral-800">{event.label}</p><time className="text-xs text-vivugo-neutral-400">{event.at}</time></div><p className="mt-1 text-xs text-vivugo-neutral-500">{event.detail}</p></div></div>)}</div></div>
        </section>}
      </div>

      {decision && selected && <div className="fixed inset-0 z-50 flex items-center justify-center bg-vivugo-neutral-900/50 p-4" role="dialog" aria-modal="true" aria-labelledby="decision-title"><div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl"><h2 id="decision-title" className="text-lg font-bold text-vivugo-neutral-900">{decision === 'APPROVED' ? 'Xác nhận duyệt claim' : decision === 'REJECTED' ? 'Xác nhận từ chối claim' : 'Yêu cầu partner bổ sung thông tin'}</h2><p className="mt-2 text-sm text-vivugo-neutral-500">Quyết định cho <strong>{selected.placeName}</strong> sẽ được ghi vào audit timeline và không thể âm thầm thay đổi.</p><label className="mt-5 block text-sm font-medium text-vivugo-neutral-800" htmlFor="decision-reason">{needsReason ? 'Lý do bắt buộc' : 'Ghi chú review (tuỳ chọn)'}</label><textarea id="decision-reason" value={reason} onChange={(event) => setReason(event.target.value)} rows={4} className="input-field mt-2 resize-none" placeholder={needsReason ? 'Nhập ít nhất 10 ký tự để partner hiểu cần làm gì...' : 'Tóm tắt checklist đã đối chiếu...'} /><label className="mt-4 flex items-start gap-3 text-sm text-vivugo-neutral-700"><input type="checkbox" checked={confirmation} onChange={(event) => setConfirmation(event.target.checked)} className="mt-0.5 h-4 w-4 accent-vivugo-teal-700" />Tôi đã đối chiếu Place ID, bằng chứng và tín hiệu vị trí; trust score không phải là quyết định tự động.</label>{needsReason && reason.trim().length > 0 && reason.trim().length < 10 && <p className="mt-2 text-xs text-vivugo-red-700">Lý do cần ít nhất 10 ký tự.</p>}<div className="mt-6 flex justify-end gap-3"><button type="button" onClick={() => setDecision(null)} className="btn-secondary">Huỷ</button><button type="button" disabled={!confirmation || (needsReason && reason.trim().length < 10)} onClick={applyDecision} className={decision === 'REJECTED' ? 'btn-danger' : 'btn-primary'}>Ghi nhận quyết định</button></div></div></div>}
    </div>
  );
}
