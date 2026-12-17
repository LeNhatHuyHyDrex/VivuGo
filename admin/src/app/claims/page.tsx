'use client';

/**
 * VivuGo Admin — Ownership claims (AC-CLAIMS-REVIEW).
 *
 * Queue: `GET /v1/admin/claims`; decisions: `POST /v1/admin/claims/:id/{approve,reject,request-info}`.
 * Nothing is auto-decided from a trust score: every decision needs an explicit confirmation and a
 * reason for reject / request-info, and the backend writes the audit event.
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowClockwise, CheckCircle, ClockCountdown, FileText, MapPinArea, Question, Warning, XCircle } from '@phosphor-icons/react';
import { ApiError, apiClient, isAuthRequiredError } from '@/lib/api-client';
import { EmptyState, PageHeader, Skeleton, StatCard, timeAgo } from '@/components/ui/admin-ui';

type ClaimStatus = 'DRAFT' | 'SUBMITTED' | 'IN_REVIEW' | 'APPROVED' | 'REJECTED' | 'WITHDRAWN';
type Decision = 'APPROVED' | 'REJECTED' | 'REQUESTED_INFO';

type AdminClaim = {
  id: string;
  partnerUserId: string;
  placeId: string;
  status: ClaimStatus;
  evidence: Array<{ id: string; kind: string; originalFilename: string; mimeType: string; sizeBytes: number; uploadedAt: string }>;
  consentAt?: string;
  submittedAt?: string;
  reviewedAt?: string;
  rejectionReason?: string;
  createdAt: string;
  updatedAt: string;
};

const STATUS: Record<ClaimStatus, { text: string; badge: string }> = {
  DRAFT: { text: 'Bản nháp', badge: 'badge-slate' },
  SUBMITTED: { text: 'Chờ xử lý', badge: 'badge-sky' },
  IN_REVIEW: { text: 'Đang xem xét', badge: 'badge-amber' },
  APPROVED: { text: 'Đã duyệt', badge: 'badge-green' },
  REJECTED: { text: 'Từ chối', badge: 'badge-red' },
  WITHDRAWN: { text: 'Đã rút', badge: 'badge-slate' },
};
const ROUTE: Record<Decision, string> = { APPROVED: 'approve', REJECTED: 'reject', REQUESTED_INFO: 'request-info' };
const OPEN = new Set<ClaimStatus>(['SUBMITTED', 'IN_REVIEW']);
const KIND: Record<string, string> = { BUSINESS_LICENSE: 'Giấy phép kinh doanh', PROPERTY_PROOF: 'Giấy tờ sở hữu/thuê', AUTHORIZATION_LETTER: 'Giấy uỷ quyền', OTHER: 'Khác' };

function describe(caught: unknown, fallback: string) {
  if (caught instanceof ApiError) {
    if (isAuthRequiredError(caught)) return 'Tài khoản chưa có quyền duyệt hồ sơ nhận quản lý.';
    return caught.message || fallback;
  }
  return fallback;
}

export default function ClaimsReviewPage() {
  const [claims, setClaims] = useState<AdminClaim[] | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [selectedId, setSelectedId] = useState('');
  const [filter, setFilter] = useState<'OPEN' | 'ALL' | ClaimStatus>('OPEN');
  const [decision, setDecision] = useState<Decision | null>(null);
  const [reason, setReason] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(async () => {
    setError('');
    try {
      const res = await apiClient.get<{ data: AdminClaim[] }>('/admin/claims');
      setClaims(res.data);
      setSelectedId((cur) => (res.data.some((c) => c.id === cur) ? cur : (res.data.find((c) => OPEN.has(c.status))?.id ?? res.data[0]?.id ?? '')));
    } catch (caught) {
      setClaims([]);
      setError(describe(caught, 'Không tải được hàng đợi hồ sơ.'));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const all = claims ?? [];
  const visible = useMemo(() => all.filter((c) => (filter === 'ALL' ? true : filter === 'OPEN' ? OPEN.has(c.status) : c.status === filter)), [all, filter]);
  const selected = all.find((c) => c.id === selectedId) ?? null;
  const needsReason = decision === 'REJECTED' || decision === 'REQUESTED_INFO';
  const canSubmit = Boolean(decision && selected && confirmed && (!needsReason || reason.trim().length >= 10));

  async function apply() {
    if (!decision || !selected || !canSubmit) return;
    setSubmitting(true);
    setError('');
    try {
      const res = await apiClient.post<{ data: AdminClaim }>(`/admin/claims/${selected.id}/${ROUTE[decision]}`, { reason: reason.trim() });
      setClaims((cur) => (cur ?? []).map((c) => (c.id === res.data.id ? res.data : c)));
      setNotice(decision === 'APPROVED' ? 'Đã duyệt hồ sơ. Đối tác được ghi nhận là chủ địa điểm.' : decision === 'REJECTED' ? 'Đã từ chối hồ sơ, đối tác sẽ thấy lý do.' : 'Đã yêu cầu đối tác bổ sung thông tin.');
      setDecision(null);
    } catch (caught) {
      setError(describe(caught, 'Không ghi nhận được quyết định.'));
    } finally {
      setSubmitting(false);
    }
  }

  const timeline = selected
    ? [
        { label: 'Tạo hồ sơ', at: selected.createdAt },
        selected.consentAt ? { label: 'Đối tác cam kết quyền đại diện', at: selected.consentAt } : null,
        selected.submittedAt ? { label: 'Đối tác gửi hồ sơ', at: selected.submittedAt } : null,
        selected.reviewedAt ? { label: 'Quản trị viên ra quyết định', at: selected.reviewedAt } : null,
      ].filter((e): e is { label: string; at: string } => e !== null)
    : [];

  return (
    <div className="space-y-6">
      <PageHeader title="Hồ sơ nhận quản lý địa điểm" subtitle="Đối tác chứng minh mình là chủ một địa điểm đã có trên VivuGo. Mọi quyết định đều được lưu nhật ký." actions={<button type="button" className="btn-secondary" onClick={() => void load()}><ArrowClockwise size={16} /> Tải lại</button>} />

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Cần xử lý" value={claims ? all.filter((c) => OPEN.has(c.status)).length : '—'} icon={<ClockCountdown size={18} weight="fill" />} tone="amber" onClick={() => setFilter('OPEN')} active={filter === 'OPEN'} />
        <StatCard label="Đã duyệt" value={claims ? all.filter((c) => c.status === 'APPROVED').length : '—'} icon={<CheckCircle size={18} weight="fill" />} tone="green" onClick={() => setFilter('APPROVED')} active={filter === 'APPROVED'} />
        <StatCard label="Từ chối" value={claims ? all.filter((c) => c.status === 'REJECTED').length : '—'} icon={<XCircle size={18} weight="fill" />} tone="red" onClick={() => setFilter('REJECTED')} active={filter === 'REJECTED'} />
      </div>

      <div className="seg">
        {(['OPEN', 'ALL', 'SUBMITTED', 'IN_REVIEW', 'APPROVED', 'REJECTED', 'WITHDRAWN'] as const).map((f) => (
          <button key={f} type="button" className="seg-item" aria-pressed={filter === f} onClick={() => setFilter(f)}>{f === 'OPEN' ? 'Cần xử lý' : f === 'ALL' ? 'Tất cả' : STATUS[f].text}</button>
        ))}
      </div>

      {notice && <div className="alert alert-ok" role="status">{notice}</div>}
      {error && !decision && <div className="alert alert-error" role="alert">{error}</div>}

      {claims === null ? (
        <Skeleton className="h-80" />
      ) : visible.length === 0 ? (
        <EmptyState icon={<MapPinArea size={26} weight="duotone" />} title="Không có hồ sơ nào" text="Khi đối tác gửi yêu cầu nhận quản lý một địa điểm từ cổng đối tác, hồ sơ sẽ xuất hiện ở đây." />
      ) : (
        <div className="grid gap-6 xl:grid-cols-[360px_minmax(0,1fr)]">
          <section className="card divide-y divide-vivugo-neutral-100" aria-label="Hàng đợi">
            {visible.map((c) => (
              <button key={c.id} type="button" onClick={() => { setSelectedId(c.id); setNotice(''); }} className={`flex w-full items-start gap-3 p-4 text-left transition hover:bg-vivugo-neutral-50 ${c.id === selectedId ? 'bg-vivugo-purple-50/60' : ''}`}>
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-vivugo-purple-50 text-vivugo-purple-600"><MapPinArea size={18} /></span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-mono text-xs font-bold text-vivugo-neutral-800">{c.placeId}</p>
                  <p className="mt-0.5 text-xs text-vivugo-neutral-500">{c.evidence.length} tài liệu · {timeAgo(c.submittedAt ?? c.createdAt)}</p>
                </div>
                <span className={`badge ${STATUS[c.status].badge}`}>{STATUS[c.status].text}</span>
              </button>
            ))}
          </section>

          {selected && (
            <section className="space-y-6">
              <div className="card p-6">
                <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                  <div className="min-w-0">
                    <span className={`badge badge-dot ${STATUS[selected.status].badge}`}>{STATUS[selected.status].text}</span>
                    <h2 className="mt-2 break-all text-xl font-extrabold text-vivugo-neutral-900">Địa điểm <span className="font-mono text-base">{selected.placeId}</span></h2>
                    <p className="mt-1 break-all text-xs text-vivugo-neutral-500">Tài khoản đối tác <span className="font-mono">{selected.partnerUserId}</span></p>
                  </div>
                  {OPEN.has(selected.status) && (
                    <div className="flex flex-wrap gap-2">
                      <button type="button" className="btn-secondary" onClick={() => { setDecision('REQUESTED_INFO'); setReason(''); setConfirmed(false); }}><Question size={16} /> Yêu cầu bổ sung</button>
                      <button type="button" className="btn-danger" onClick={() => { setDecision('REJECTED'); setReason(''); setConfirmed(false); }}>Từ chối</button>
                      <button type="button" className="btn-violet" onClick={() => { setDecision('APPROVED'); setReason(''); setConfirmed(false); }}>Duyệt</button>
                    </div>
                  )}
                </div>
                {selected.rejectionReason && <p className="alert alert-error mt-4">Lý do đã ghi: {selected.rejectionReason}</p>}
              </div>

              <div className="card p-6">
                <p className="label mb-3">Tài liệu chứng minh (riêng tư) · {selected.evidence.length}</p>
                {selected.evidence.length === 0 ? (
                  <p className="alert alert-warn"><Warning size={18} className="shrink-0" /> Đối tác chưa tải tài liệu nào.</p>
                ) : (
                  <ul className="grid gap-3 sm:grid-cols-2">
                    {selected.evidence.map((f) => (
                      <li key={f.id} className="flex items-center gap-3 rounded-2xl border border-vivugo-neutral-200 p-3">
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-vivugo-sky-50 text-vivugo-sky-600"><FileText size={18} /></span>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-bold text-vivugo-neutral-800">{f.originalFilename || f.id}</p>
                          <p className="text-xs text-vivugo-neutral-500">{KIND[f.kind] ?? f.kind} · {Math.max(1, Math.round(f.sizeBytes / 1024))} KB</p>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="card p-6">
                <p className="label mb-4">Dòng thời gian</p>
                <ol className="relative space-y-4 border-l-2 border-vivugo-neutral-100 pl-5">
                  {timeline.map((e) => (
                    <li key={`${e.label}-${e.at}`} className="relative">
                      <span className="absolute -left-[27px] top-1 h-3 w-3 rounded-full border-2 border-vivugo-neutral-0 bg-vivugo-purple-500 ring-2 ring-vivugo-purple-100" />
                      <p className="text-sm font-bold text-vivugo-neutral-800">{e.label}</p>
                      <p className="text-xs text-vivugo-neutral-400">{new Date(e.at).toLocaleString('vi-VN')}</p>
                    </li>
                  ))}
                </ol>
              </div>
            </section>
          )}
        </div>
      )}

      {decision && selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-lg rounded-3xl bg-white p-6 shadow-2xl animate-fade-up">
            <h2 className="text-lg font-extrabold text-vivugo-neutral-900">{decision === 'APPROVED' ? 'Duyệt hồ sơ này?' : decision === 'REJECTED' ? 'Từ chối hồ sơ này?' : 'Yêu cầu đối tác bổ sung'}</h2>
            <label className="mt-5 block">
              <span className="field-label">{needsReason ? 'Lý do (bắt buộc, đối tác sẽ thấy)' : 'Ghi chú (tuỳ chọn)'}</span>
              <textarea className="input-field min-h-[110px]" value={reason} onChange={(e) => setReason(e.target.value)} placeholder={needsReason ? 'Ít nhất 10 ký tự, nói rõ đối tác cần làm gì…' : 'Đã đối chiếu giấy phép và ảnh tại địa điểm…'} />
            </label>
            {needsReason && reason.trim().length > 0 && reason.trim().length < 10 && <p className="mt-1 text-xs text-vivugo-red-600">Cần ít nhất 10 ký tự.</p>}
            {error && <p className="alert alert-error mt-3">{error}</p>}
            <label className="mt-4 flex items-start gap-3 text-sm text-vivugo-neutral-700">
              <input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} className="mt-0.5 h-4 w-4 accent-[#0F9D94]" />
              Tôi đã đối chiếu địa điểm và tài liệu; quyết định được lưu nhật ký.
            </label>
            <div className="mt-6 flex justify-end gap-3">
              <button type="button" className="btn-secondary" disabled={submitting} onClick={() => setDecision(null)}>Huỷ</button>
              <button type="button" disabled={!canSubmit || submitting} onClick={() => void apply()} className={decision === 'REJECTED' ? 'btn-danger' : 'btn-violet'}>{submitting ? 'Đang ghi nhận…' : 'Xác nhận'}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
