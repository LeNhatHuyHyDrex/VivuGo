'use client';

import { ChangeEvent, FormEvent, useMemo, useState } from 'react';

type Step = 'place' | 'evidence' | 'consent' | 'submitted';
type FileState = { file: File; status: 'ready' | 'uploading' | 'uploaded' | 'error'; error?: string };

const PLACE = { id: 'google-place-1', name: 'Son Tra Retreat Eco-Lodge', address: 'Hoàng Sa, Sơn Trà, Đà Nẵng', type: 'Lưu trú' };

export default function PartnerClaimPage() {
  const [step, setStep] = useState<Step>('place');
  const [placeId, setPlaceId] = useState('');
  const [selectedPlace, setSelectedPlace] = useState<typeof PLACE | null>(null);
  const [files, setFiles] = useState<FileState[]>([]);
  const [consent, setConsent] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const canContinueEvidence = files.some((item) => item.status === 'ready' || item.status === 'uploaded');
  const progress = useMemo(() => ({ place: 25, evidence: 50, consent: 75, submitted: 100 }[step]), [step]);

  function findPlace(event: FormEvent) {
    event.preventDefault();
    setError('');
    if (placeId.trim() !== PLACE.id) {
      setError('Hãy nhập đúng Place ID từ kết quả tìm kiếm. Không thể claim bằng tên tự do.');
      return;
    }
    setSelectedPlace(PLACE);
    setStep('evidence');
  }

  function addFiles(event: ChangeEvent<HTMLInputElement>) {
    setError('');
    const incoming = Array.from(event.target.files ?? []);
    const accepted: FileState[] = [];
    for (const file of incoming) {
      const validType = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'].includes(file.type);
      const validSize = file.size > 0 && file.size <= 10 * 1024 * 1024;
      if (!validType || !validSize) {
        accepted.push({ file, status: 'error', error: !validType ? 'Chỉ nhận PDF, JPG, PNG hoặc WebP.' : 'Kích thước tối đa là 10 MB.' });
      } else accepted.push({ file, status: 'ready' });
    }
    setFiles((current) => [...current, ...accepted]);
    event.target.value = '';
  }

  function submitClaim(event: FormEvent) {
    event.preventDefault();
    setError('');
    if (!selectedPlace || !canContinueEvidence) return setError('Cần thêm ít nhất một evidence hợp lệ.');
    if (!consent) return setError('Bạn cần xác nhận quyền đại diện trước khi gửi.');
    setNotice('Claim đã được gửi. VivuGo sẽ kiểm tra evidence và cập nhật trạng thái tại đây.');
    setStep('submitted');
  }

  return <div className="mx-auto max-w-3xl space-y-6">
    <header><p className="text-sm font-semibold text-vivugo-teal-700">Partner verification</p><h1 className="mt-2 text-3xl font-bold text-vivugo-neutral-900">Claim một địa điểm</h1><p className="mt-2 max-w-2xl text-sm leading-6 text-vivugo-neutral-500">Chọn đúng Place ID, tải evidence riêng tư và gửi yêu cầu để đội ngũ VivuGo review.</p></header>
    <div className="card p-5"><div className="flex items-center justify-between text-xs font-semibold text-vivugo-neutral-500"><span>Tiến độ hồ sơ</span><span>{progress}%</span></div><div className="mt-3 h-2 overflow-hidden rounded-full bg-vivugo-neutral-100"><div className="h-full rounded-full bg-vivugo-teal-700 transition-[width] duration-300" style={{ width: `${progress}%` }} /></div><ol className="mt-4 grid grid-cols-4 gap-2 text-center text-xs"><StepLabel active={step === 'place'} complete={step !== 'place'}>Place ID</StepLabel><StepLabel active={step === 'evidence'} complete={['consent', 'submitted'].includes(step)}>Evidence</StepLabel><StepLabel active={step === 'consent'} complete={step === 'submitted'}>Xác nhận</StepLabel><StepLabel active={step === 'submitted'} complete={false}>Review</StepLabel></ol></div>
    {error && <div className="rounded-xl border border-vivugo-red-100 bg-vivugo-red-50 p-4 text-sm text-vivugo-red-700" role="alert">{error}</div>}
    {notice && <div className="rounded-xl border border-vivugo-mint-100 bg-vivugo-mint-50 p-4 text-sm text-vivugo-mint-700" role="status">{notice}</div>}

    {step === 'place' && <section className="card p-6" aria-labelledby="place-title"><h2 id="place-title" className="text-lg font-bold">1. Tìm và chọn Place ID</h2><p className="mt-2 text-sm text-vivugo-neutral-500">Sử dụng Place ID từ provider. Không nhập tên địa điểm để tránh claim nhầm.</p><form onSubmit={findPlace} className="mt-5 space-y-4"><label className="block text-sm font-medium text-vivugo-neutral-700">Place ID<input value={placeId} onChange={(event) => setPlaceId(event.target.value)} className="input-field mt-2" placeholder="Ví dụ: google-place-1" aria-describedby="place-help" /></label><p id="place-help" className="text-xs text-vivugo-neutral-500">Demo ID hợp lệ: `google-place-1`</p><button className="btn-primary" type="submit">Kiểm tra địa điểm</button></form></section>}

    {step === 'evidence' && selectedPlace && <section className="card p-6" aria-labelledby="evidence-title"><div className="flex flex-wrap items-start justify-between gap-3"><div><h2 id="evidence-title" className="text-lg font-bold">2. Tải evidence</h2><p className="mt-2 text-sm text-vivugo-neutral-500">Evidence chỉ dùng cho review, lưu ở private storage và giới hạn 10 MB/file.</p></div><span className="badge-success">✓ Đã chọn Place ID</span></div><div className="mt-5 rounded-xl bg-vivugo-neutral-50 p-4"><p className="font-semibold text-vivugo-neutral-900">{selectedPlace.name}</p><p className="mt-1 text-sm text-vivugo-neutral-500">{selectedPlace.address} · {selectedPlace.type}</p><p className="mt-2 text-xs text-vivugo-neutral-500">Provider Place ID: {selectedPlace.id}</p></div><label className="mt-5 flex min-h-32 cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-vivugo-neutral-300 bg-white p-5 text-center hover:border-vivugo-teal-500"><span className="text-2xl text-vivugo-teal-700">↑</span><span className="mt-2 text-sm font-semibold">Chọn file evidence</span><span className="mt-1 text-xs text-vivugo-neutral-500">PDF, JPG, PNG, WebP · tối đa 10 MB</span><input type="file" multiple accept="application/pdf,image/jpeg,image/png,image/webp" onChange={addFiles} className="sr-only" /></label>{files.length > 0 && <ul className="mt-4 space-y-2" aria-label="Danh sách evidence">{files.map((item, index) => <li key={`${item.file.name}-${index}`} className="flex items-center justify-between gap-3 rounded-xl border border-vivugo-neutral-200 p-3"><div className="min-w-0"><p className="truncate text-sm font-medium">{item.file.name}</p><p className={`text-xs ${item.status === 'error' ? 'text-vivugo-red-500' : 'text-vivugo-neutral-500'}`}>{item.error ?? `${Math.ceil(item.file.size / 1024)} KB · ${item.status === 'ready' ? 'Sẵn sàng gửi' : item.status}`}</p></div><button type="button" onClick={() => setFiles((current) => current.filter((_, fileIndex) => fileIndex !== index))} className="btn-ghost px-2 py-1 text-xs text-vivugo-red-700">Xóa</button></li>)}</ul>}<div className="mt-6 flex flex-wrap gap-3"><button type="button" onClick={() => setStep('place')} className="btn-secondary">Quay lại</button><button type="button" disabled={!canContinueEvidence} onClick={() => setStep('consent')} className="btn-primary disabled:cursor-not-allowed">Tiếp tục</button></div></section>}

    {step === 'consent' && selectedPlace && <section className="card p-6" aria-labelledby="consent-title"><h2 id="consent-title" className="text-lg font-bold">3. Xác nhận quyền đại diện</h2><p className="mt-2 text-sm leading-6 text-vivugo-neutral-500">Bạn đang gửi claim cho <strong className="text-vivugo-neutral-700">{selectedPlace.name}</strong>. Đội ngũ VivuGo có thể yêu cầu thêm thông tin trước khi duyệt.</p><label className="mt-6 flex items-start gap-3 rounded-xl bg-vivugo-neutral-50 p-4"><input type="checkbox" checked={consent} onChange={(event) => setConsent(event.target.checked)} className="mt-1 h-4 w-4 accent-vivugo-teal-700" /><span className="text-sm leading-6 text-vivugo-neutral-700">Tôi xác nhận mình có quyền đại diện hoặc quản lý địa điểm này và đồng ý để VivuGo xử lý evidence cho mục đích xác minh.</span></label><form onSubmit={submitClaim} className="mt-6 flex flex-wrap gap-3"><button type="button" onClick={() => setStep('evidence')} className="btn-secondary">Quay lại</button><button type="submit" className="btn-primary">Gửi claim để review</button></form></section>}

    {step === 'submitted' && <section className="card p-6" aria-labelledby="status-title"><div className="flex h-14 w-14 items-center justify-center rounded-full bg-vivugo-mint-50 text-2xl text-vivugo-mint-700">✓</div><h2 id="status-title" className="mt-5 text-2xl font-bold">Đang chờ review</h2><p className="mt-2 max-w-xl text-sm leading-6 text-vivugo-neutral-500">Claim của bạn đã được gửi với trạng thái <strong className="text-vivugo-neutral-700">SUBMITTED</strong>. Bạn sẽ thấy yêu cầu bổ sung hoặc quyết định review tại portal.</p><div className="mt-6 rounded-xl border border-vivugo-neutral-200 p-4"><div className="flex items-center gap-3"><span className="h-3 w-3 rounded-full bg-vivugo-teal-700" /><span className="text-sm font-semibold">SUBMITTED</span><span className="ml-auto text-xs text-vivugo-neutral-500">Đã gửi</span></div><div className="ml-1.5 mt-2 h-8 border-l border-dashed border-vivugo-neutral-300" /><div className="flex items-center gap-3 text-vivugo-neutral-400"><span className="h-3 w-3 rounded-full border-2 border-current" /><span className="text-sm">IN_REVIEW / APPROVED</span><span className="ml-auto text-xs">Đang chờ</span></div></div><a href="/partner" className="btn-secondary mt-6">Về Partner Portal</a></section>}
  </div>;
}

function StepLabel({ active, complete, children }: { active: boolean; complete: boolean; children: React.ReactNode }) { return <li className={active ? 'font-semibold text-vivugo-teal-700' : complete ? 'text-vivugo-mint-700' : 'text-vivugo-neutral-400'}><span className="block">{complete ? '✓' : active ? '●' : '○'}</span>{children}</li>; }
