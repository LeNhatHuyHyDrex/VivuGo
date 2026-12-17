'use client';

import { useCallback, useEffect, useState } from 'react';
import { ArrowRight, Baby, Clock, CreditCard, House, PawPrint, Prohibit, Scroll } from '@phosphor-icons/react';
import { describeError, partnerApi, type Policy, type PolicyType } from '@/lib/partner-api';
import { Panel, Skeleton, Spinner } from '@/components/ui';

const TYPES: Array<{ type: PolicyType; label: string; icon: typeof Clock; title: string; template: string }> = [
  { type: 'CANCELLATION', label: 'Huỷ phòng', icon: Prohibit, title: 'Chính sách huỷ phòng', template: 'Huỷ miễn phí trước thời hạn bên dưới. Huỷ sau thời hạn hoặc không đến sẽ tính phí đêm đầu tiên.' },
  { type: 'CHECK_IN_CHECK_OUT', label: 'Nhận / trả phòng', icon: Clock, title: 'Nhận và trả phòng', template: 'Nhận phòng từ 14:00, trả phòng trước 12:00. Vui lòng xuất trình CCCD/hộ chiếu khi nhận phòng.' },
  { type: 'CHILDREN', label: 'Trẻ em', icon: Baby, title: 'Chính sách trẻ em', template: 'Trẻ dưới 6 tuổi ở miễn phí khi dùng giường có sẵn. Trẻ từ 6 tuổi tính như người lớn.' },
  { type: 'PETS', label: 'Thú cưng', icon: PawPrint, title: 'Thú cưng', template: 'Không nhận thú cưng.' },
  { type: 'PAYMENT', label: 'Thanh toán', icon: CreditCard, title: 'Thanh toán', template: 'Thanh toán trực tuyến qua VivuGo khi đặt phòng. Hoá đơn VAT xuất theo yêu cầu.' },
  { type: 'HOUSE_RULES', label: 'Nội quy', icon: House, title: 'Nội quy', template: 'Giữ yên lặng sau 22:00. Không hút thuốc trong phòng. Không tổ chức tiệc khi chưa được đồng ý.' },
  { type: 'OTHER', label: 'Khác', icon: Scroll, title: 'Thông tin khác', template: '' },
];

type Draft = { title: string; description: string; isRefundable: boolean; hours: string };

export default function PoliciesTab({ listingId, onChanged, onNext }: { listingId: string; onChanged: () => Promise<void>; onNext: () => void }) {
  const [policies, setPolicies] = useState<Policy[] | null>(null);
  const [loadError, setLoadError] = useState('');
  const [active, setActive] = useState<PolicyType>('CANCELLATION');
  const [draft, setDraft] = useState<Draft>({ title: '', description: '', isRefundable: true, hours: '24' });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const load = useCallback(async () => {
    setLoadError('');
    try {
      setPolicies(await partnerApi.policies(listingId));
    } catch (caught) {
      setPolicies([]);
      setLoadError(describeError(caught, 'Không tải được chính sách.'));
    }
  }, [listingId]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!policies) return;
    const meta = TYPES.find((t) => t.type === active)!;
    const existing = policies.find((p) => p.type === active);
    setDraft({
      title: existing?.title ?? meta.title,
      description: existing?.description ?? meta.template,
      isRefundable: existing?.isRefundable ?? true,
      hours: String(existing?.freeCancelUntilHours ?? 24),
    });
  }, [active, policies]);

  useEffect(() => {
    setMsg(null);
  }, [active]);

  async function save() {
    if (!draft.title.trim() || !draft.description.trim()) {
      setMsg({ ok: false, text: 'Cần có tiêu đề và nội dung.' });
      return;
    }
    setBusy(true);
    try {
      await partnerApi.savePolicy(listingId, {
        type: active,
        title: draft.title.trim(),
        description: draft.description.trim(),
        ...(active === 'CANCELLATION' ? { is_refundable: draft.isRefundable, free_cancel_until_hours: draft.isRefundable ? Number(draft.hours) || 0 : undefined } : {}),
      });
      setMsg({ ok: true, text: 'Đã lưu chính sách.' });
      await load();
      await onChanged();
    } catch (caught) {
      setMsg({ ok: false, text: describeError(caught, 'Không lưu được chính sách.') });
    } finally {
      setBusy(false);
    }
  }

  const has = (t: PolicyType) => policies?.some((p) => p.type === t);
  const cancelHourOptions = Array.from(new Set([24, 48, 72, 168, ...(Number.isFinite(Number(draft.hours)) && Number(draft.hours) >= 0 ? [Number(draft.hours)] : [])])).sort((a, b) => a - b);

  return (
    <Panel title="Chính sách" subtitle="Khách thấy các chính sách này trước khi đặt phòng." actions={<button type="button" className="btn-primary" onClick={onNext}>Xong — về Tổng quan <ArrowRight size={16} /></button>}>
      {loadError ? (
        <div role="alert" className="alert alert-error items-center justify-between">
          <span>{loadError}</span>
          <button type="button" className="btn-secondary btn-sm shrink-0" onClick={() => void load()}>Thử lại</button>
        </div>
      ) : policies === null ? (
        <Skeleton className="h-72" />
      ) : (
        <div className="grid gap-6 lg:grid-cols-[260px_minmax(0,1fr)]">
          <ul className="space-y-1.5">
            {TYPES.map((t) => {
              const Icon = t.icon;
              return (
                <li key={t.type}>
                  <button
                    type="button"
                    onClick={() => setActive(t.type)}
                    className={`flex w-full items-center gap-3 rounded-2xl px-4 py-3 text-left text-sm font-bold transition ${active === t.type ? 'bg-vivugo-teal-50 text-vivugo-teal-800 ring-1 ring-vivugo-teal-200' : 'text-vivugo-neutral-600 hover:bg-vivugo-neutral-50'}`}
                  >
                    <Icon size={18} />
                    <span className="flex-1">{t.label}</span>
                    {has(t.type) && <span className="badge badge-green">Đã có</span>}
                  </button>
                </li>
              );
            })}
          </ul>
          <div className="space-y-4">
            <label className="block">
              <span className="field-label">Tiêu đề</span>
              <input className="input-field" value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} maxLength={160} />
            </label>
            {active === 'CANCELLATION' && (
              <div className="grid gap-4 rounded-2xl border border-vivugo-neutral-200 bg-vivugo-neutral-50 p-4 sm:grid-cols-2">
                <label className="flex items-center gap-3 text-sm font-bold text-vivugo-neutral-800">
                  <input type="checkbox" className="h-4 w-4 accent-[#00A8A2]" checked={draft.isRefundable} onChange={(e) => setDraft({ ...draft, isRefundable: e.target.checked })} />
                  Cho phép huỷ miễn phí
                </label>
                {draft.isRefundable && (
                  <label className="block">
                    <span className="label">Miễn phí nếu huỷ trước (giờ)</span>
                    <select className="input-field mt-1 bg-white" value={draft.hours} onChange={(e) => setDraft({ ...draft, hours: e.target.value })}>
                      {cancelHourOptions.map((h) => <option key={h} value={h}>{h === 0 ? 'Trước giờ nhận phòng' : h % 24 === 0 ? `${h} giờ (${h / 24} ngày) trước nhận phòng` : `${h} giờ trước nhận phòng`}</option>)}
                    </select>
                  </label>
                )}
              </div>
            )}
            <label className="block">
              <span className="field-label">Nội dung</span>
              <textarea className="input-field min-h-[160px]" value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} maxLength={4000} />
            </label>
            {msg && <p role={msg.ok ? 'status' : 'alert'} className={`alert ${msg.ok ? 'alert-ok' : 'alert-error'}`}>{msg.text}</p>}
            <div className="flex justify-end">
              <button type="button" className="btn-primary" disabled={busy} onClick={() => void save()}>{busy && <Spinner />} Lưu chính sách</button>
            </div>
          </div>
        </div>
      )}
    </Panel>
  );
}
