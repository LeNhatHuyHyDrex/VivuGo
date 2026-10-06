'use client';

/**
 * VivuGo Admin — Claim review (AC-CLAIMS-REVIEW).
 *
 * Reads the admin claim queue from `GET /v1/admin/claims` and writes decisions through
 * `POST /v1/admin/claims/:id/{approve,reject,request-info}`. Trust score / GPS match are NOT
 * invented client-side: the backend claim payload is the only source of truth, and every decision
 * still requires an explicit confirmation plus a reason for reject / request-info.
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import { ApiError, apiClient, isAuthRequiredError } from '@/lib/api-client';

type ClaimStatus = 'DRAFT' | 'SUBMITTED' | 'IN_REVIEW' | 'APPROVED' | 'REJECTED' | 'WITHDRAWN';
type Decision = 'APPROVED' | 'REJECTED' | 'REQUESTED_INFO';

type ClaimEvidence = {
  id: string;
  kind: string;
  originalFilename: string;
  mimeType: string;
  sizeBytes: number;
  sha256: string;
  uploadedAt: string;
};

type AdminClaim = {
  id: string;
  partnerUserId: string;
  placeId: string;
  status: ClaimStatus;
  evidence: ClaimEvidence[];
  consentAt?: string;
  submittedAt?: string;
  reviewedAt?: string;
  rejectionReason?: string;
  createdAt: string;
  updatedAt: string;
};

const ENDPOINT = '/admin/claims';

const statusLabel: Record<ClaimStatus, string> = {
  DRAFT: 'Bản nháp',
  SUBMITTED: 'Chờ xử lý',
  IN_REVIEW: 'Đang xem xét',
  APPROVED: 'Đã duyệt',
  REJECTED: 'Từ chối',
  WITHDRAWN: 'Đã rút',
};

const statusClass: Record<ClaimStatus, string> = {
  DRAFT: 'bg-vivugo-neutral-100 text-vivugo-neutral-600',
  SUBMITTED: 'bg-vivugo-sky-50 text-vivugo-sky-700',
  IN_REVIEW: 'bg-vivugo-amber-50 text-vivugo-amber-700',
  APPROVED: 'bg-vivugo-mint-50 text-vivugo-mint-700',
  REJECTED: 'bg-vivugo-red-50 text-vivugo-red-700',
  WITHDRAWN: 'bg-vivugo-neutral-100 text-vivugo-neutral-500',
};

const DECISION_ROUTE: Record<Decision, string> = {
  APPROVED: 'approve',
  REJECTED: 'reject',
  REQUESTED_INFO: 'request-info',
};

function describeError(caught: unknown, fallback: string): string {
  if (caught instanceof ApiError) {
    if (caught.status === 401) return 'Phiên Admin đã hết hạn. Hãy đăng nhập lại.';
    if (caught.status === 403) return 'Tài khoản Admin chưa có quyền claim.review.';
    if (caught.status === 409 || caught.status === 422) return caught.message;
    if (isAuthRequiredError(caught)) return fallback;
    return caught.message || fallback;
  }
  return fallback;
}

function formatBytes(bytes: number): string {
  if (bytes <= 0) return '0 KB';
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function Icon({ name }: { name: 'alert' | 'document' | 'shield' }) {
  const paths = {
    alert:
      'M12 8v4m0 4h.01M10.3 3.7 2.4 17.4a1.5 1.5 0 0 0 1.3 2.2h16.6a1.5 1.5 0 0 0 1.3-2.2L13.7 3.7a2 2 0 0 0-3.4 0Z',
    document: 'M7 3.5h7l3 3V20.5H7zM14 3.5v4h3M9.5 12h5M9.5 15.5h5',
    shield: 'M12 3 19 6v5c0 4.6-3 8.2-7 10-4-1.8-7-5.4-7-10V6zM9 12l2 2 4-4',
  };
  return (
    <svg
      aria-hidden="true"
      className="h-5 w-5"
      fill="none"
      viewBox="0 0 24 24"
      stroke="currentColor"
      strokeWidth={1.8}
    >
      <path strokeLinecap="round" strokeLinejoin="round" d={paths[name]} />
    </svg>
  );
}

export default function ClaimsReviewPage() {
  const [claims, setClaims] = useState<AdminClaim[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [selectedId, setSelectedId] = useState('');
  const [filter, setFilter] = useState<'ALL' | ClaimStatus>('ALL');

  const [decision, setDecision] = useState<Decision | null>(null);
  const [reason, setReason] = useState('');
  const [confirmation, setConfirmation] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await apiClient.get<{ data: AdminClaim[] }>(ENDPOINT);
      setClaims(response.data);
      setSelectedId((current) =>
        response.data.some((claim) => claim.id === current) ? current : (response.data[0]?.id ?? '')
      );
    } catch (caught) {
      setClaims([]);
      setSelectedId('');
      setError(describeError(caught, 'Không tải được hàng đợi claim từ backend.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const visibleClaims = useMemo(
    () => claims.filter((claim) => filter === 'ALL' || claim.status === filter),
    [claims, filter]
  );
  const selected = claims.find((claim) => claim.id === selectedId) ?? null;
  const needsReason = decision === 'REJECTED' || decision === 'REQUESTED_INFO';
  const canSubmit = Boolean(
    decision && selected && confirmation && (!needsReason || reason.trim().length >= 10)
  );

  function openDecision(next: Decision) {
    setDecision(next);
    setReason('');
    setConfirmation(false);
    setNotice('');
  }

  async function applyDecision() {
    if (!decision || !selected || !canSubmit) return;
    setSubmitting(true);
    setError('');
    setNotice('');
    try {
      const response = await apiClient.post<{ data: AdminClaim }>(
        `${ENDPOINT}/${selected.id}/${DECISION_ROUTE[decision]}`,
        { reason: reason.trim() }
      );
      setClaims((current) =>
        current.map((claim) => (claim.id === response.data.id ? response.data : claim))
      );
      setNotice(
        `Đã ghi nhận quyết định cho ${response.data.id}. Audit event đã được tạo ở backend.`
      );
      setDecision(null);
    } catch (caught) {
      setError(
        describeError(
          caught,
          'Không thể ghi nhận quyết định. Kiểm tra endpoint review của backend.'
        )
      );
    } finally {
      setSubmitting(false);
    }
  }

  const timeline = selected
    ? [
        { label: 'Tạo hồ sơ', at: selected.createdAt },
        selected.submittedAt ? { label: 'Partner gửi claim', at: selected.submittedAt } : null,
        selected.consentAt
          ? { label: 'Partner xác nhận quyền đại diện', at: selected.consentAt }
          : null,
        selected.reviewedAt ? { label: 'Admin ra quyết định', at: selected.reviewedAt } : null,
      ].filter((entry): entry is { label: string; at: string } => entry !== null)
    : [];

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-vivugo-purple-600">
            AC-CLAIMS-REVIEW
          </p>
          <h1 className="mt-2 text-2xl font-bold text-vivugo-neutral-900">
            Xem xét claim địa điểm
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-vivugo-neutral-500">
            Hồ sơ và bằng chứng đọc từ backend. Mọi quyết định đều cần confirmation, lý do khi từ
            chối/yêu cầu bổ sung và được lưu audit.
          </p>
        </div>
        <div className="rounded-xl border border-vivugo-purple-200 bg-vivugo-purple-50 px-4 py-3 text-sm text-vivugo-purple-800">
          <div className="flex items-center gap-2 font-semibold">
            <Icon name="shield" /> Quyền: claim.approve.global
          </div>
          <p className="mt-1 text-xs">Không có quyết định tự động từ trust score.</p>
        </div>
      </header>

      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          className="btn-secondary text-sm"
          disabled={loading}
          onClick={() => void load()}
        >
          {loading ? 'Đang tải…' : 'Tải lại hàng đợi'}
        </button>
      </div>

      {notice && (
        <div
          role="status"
          className="rounded-lg border border-vivugo-mint-200 bg-vivugo-mint-50 px-4 py-3 text-sm text-vivugo-mint-700"
        >
          {notice}
        </div>
      )}
      {error && (
        <div
          role="alert"
          className="rounded-lg border border-vivugo-red-100 bg-vivugo-red-50 px-4 py-3 text-sm text-vivugo-red-700"
        >
          <p>{error}</p>
          <button type="button" className="btn-secondary mt-3 text-sm" onClick={() => void load()}>
            Thử lại
          </button>
        </div>
      )}

      {loading && claims.length === 0 ? (
        <p role="status" className="text-sm text-vivugo-neutral-500">
          Đang tải hàng đợi claim…
        </p>
      ) : !error && claims.length === 0 ? (
        <section className="card p-8 text-center" role="status">
          <h2 className="text-xl font-semibold text-vivugo-neutral-900">Chưa có claim nào</h2>
          <p className="mt-2 text-sm text-vivugo-neutral-500">
            Hàng đợi trống. Claim mới từ partner sẽ xuất hiện tại đây.
          </p>
        </section>
      ) : claims.length > 0 ? (
        <div className="grid gap-6 xl:grid-cols-[340px_minmax(0,1fr)]">
          <section className="card overflow-hidden" aria-label="Claim queue">
            <div className="border-b border-vivugo-neutral-200 p-4">
              <div className="flex items-center justify-between">
                <h2 className="font-semibold text-vivugo-neutral-900">Hàng đợi review</h2>
                <span className="rounded-full bg-vivugo-neutral-100 px-2.5 py-1 text-xs font-semibold text-vivugo-neutral-600">
                  {visibleClaims.length} hồ sơ
                </span>
              </div>
              <label className="sr-only" htmlFor="claim-filter">
                Lọc trạng thái
              </label>
              <select
                id="claim-filter"
                value={filter}
                onChange={(event) => setFilter(event.target.value as typeof filter)}
                className="input-field mt-3"
              >
                <option value="ALL">Tất cả trạng thái</option>
                {Object.entries(statusLabel).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
            <div className="divide-y divide-vivugo-neutral-200">
              {visibleClaims.length === 0 ? (
                <p className="p-4 text-sm text-vivugo-neutral-500">
                  Không có hồ sơ nào khớp bộ lọc.
                </p>
              ) : (
                visibleClaims.map((claim) => (
                  <button
                    key={claim.id}
                    type="button"
                    onClick={() => {
                      setSelectedId(claim.id);
                      setNotice('');
                    }}
                    className={`w-full p-4 text-left transition-colors hover:bg-vivugo-neutral-50 ${
                      claim.id === selected?.id
                        ? 'border-l-4 border-vivugo-teal-700 bg-vivugo-teal-50'
                        : 'border-l-4 border-transparent'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <span className="font-mono text-xs text-vivugo-neutral-700">
                        {claim.placeId}
                      </span>
                      <span
                        className={`shrink-0 rounded-full px-2 py-1 text-[11px] font-semibold ${statusClass[claim.status]}`}
                      >
                        {statusLabel[claim.status]}
                      </span>
                    </div>
                    <p className="mt-1 font-mono text-[11px] text-vivugo-neutral-400">{claim.id}</p>
                    <div className="mt-3 flex items-center justify-between text-xs text-vivugo-neutral-500">
                      <span>{new Date(claim.createdAt).toLocaleString('vi-VN')}</span>
                      <span className="font-semibold text-vivugo-neutral-700">
                        {claim.evidence.length} evidence
                      </span>
                    </div>
                  </button>
                ))
              )}
            </div>
          </section>

          {selected && (
            <section className="space-y-6" aria-label="Claim detail">
              <div className="card p-5 sm:p-6">
                <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`rounded-full px-2.5 py-1 text-xs font-semibold ${statusClass[selected.status]}`}
                      >
                        {statusLabel[selected.status]}
                      </span>
                      <span className="font-mono text-xs text-vivugo-neutral-400">
                        {selected.id}
                      </span>
                    </div>
                    <h2 className="mt-3 text-xl font-bold text-vivugo-neutral-900">
                      Place ID <span className="font-mono">{selected.placeId}</span>
                    </h2>
                    <p className="mt-1 text-sm text-vivugo-neutral-500">
                      Partner user <span className="font-mono">{selected.partnerUserId}</span>
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => openDecision('REQUESTED_INFO')}
                      className="btn-secondary text-sm"
                      disabled={!['SUBMITTED', 'IN_REVIEW'].includes(selected.status)}
                    >
                      Yêu cầu bổ sung
                    </button>
                    <button
                      type="button"
                      onClick={() => openDecision('REJECTED')}
                      className="btn-danger text-sm"
                      disabled={!['SUBMITTED', 'IN_REVIEW'].includes(selected.status)}
                    >
                      Từ chối
                    </button>
                    <button
                      type="button"
                      onClick={() => openDecision('APPROVED')}
                      className="btn-primary text-sm"
                      disabled={!['SUBMITTED', 'IN_REVIEW'].includes(selected.status)}
                    >
                      Duyệt claim
                    </button>
                  </div>
                </div>
                {selected.rejectionReason && (
                  <p className="mt-4 rounded-lg bg-vivugo-red-50 p-3 text-sm text-vivugo-red-700">
                    Lý do đã ghi: {selected.rejectionReason}
                  </p>
                )}
              </div>

              <div className="card p-5">
                <div className="flex items-center justify-between">
                  <h3 className="font-semibold text-vivugo-neutral-900">Evidence riêng tư</h3>
                  <span className="text-xs text-vivugo-neutral-400">
                    {selected.evidence.length} tệp
                  </span>
                </div>
                {selected.evidence.length === 0 ? (
                  <p className="mt-4 flex items-center gap-2 rounded-lg bg-vivugo-amber-50 p-3 text-sm text-vivugo-amber-700">
                    <Icon name="alert" /> Partner chưa tải evidence nào lên hồ sơ này.
                  </p>
                ) : (
                  <div className="mt-4 space-y-3">
                    {selected.evidence.map((file) => (
                      <div
                        key={file.id}
                        className="flex items-center gap-3 rounded-lg border border-vivugo-neutral-200 p-3"
                      >
                        <div className="rounded-lg bg-vivugo-sky-50 p-2 text-vivugo-sky-700">
                          <Icon name="document" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium text-vivugo-neutral-800">
                            {file.originalFilename || file.id}
                          </p>
                          <p className="mt-0.5 text-xs text-vivugo-neutral-500">
                            {file.kind} · {formatBytes(file.sizeBytes)} · SHA-256 đã lưu
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="card p-5">
                <h3 className="font-semibold text-vivugo-neutral-900">Audit timeline</h3>
                <div className="mt-5 space-y-5">
                  {timeline.map((event) => (
                    <div key={`${event.label}-${event.at}`} className="flex gap-3">
                      <div className="mt-0.5 h-3 w-3 shrink-0 rounded-full bg-vivugo-teal-600" />
                      <div className="-mt-1 flex-1">
                        <div className="flex justify-between gap-4">
                          <p className="text-sm font-semibold text-vivugo-neutral-800">
                            {event.label}
                          </p>
                          <time className="text-xs text-vivugo-neutral-400">
                            {new Date(event.at).toLocaleString('vi-VN')}
                          </time>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </section>
          )}
        </div>
      ) : null}

      {decision && selected && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-vivugo-neutral-900/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="decision-title"
        >
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl">
            <h2 id="decision-title" className="text-lg font-bold text-vivugo-neutral-900">
              {decision === 'APPROVED'
                ? 'Xác nhận duyệt claim'
                : decision === 'REJECTED'
                  ? 'Xác nhận từ chối claim'
                  : 'Yêu cầu partner bổ sung thông tin'}
            </h2>
            <p className="mt-2 text-sm text-vivugo-neutral-500">
              Quyết định cho <strong className="font-mono">{selected.placeId}</strong> sẽ được ghi
              vào audit timeline và không thể âm thầm thay đổi.
            </p>
            <label
              className="mt-5 block text-sm font-medium text-vivugo-neutral-800"
              htmlFor="decision-reason"
            >
              {needsReason ? 'Lý do bắt buộc' : 'Ghi chú review (tuỳ chọn)'}
            </label>
            <textarea
              id="decision-reason"
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              rows={4}
              className="input-field mt-2 resize-none"
              placeholder={
                needsReason
                  ? 'Nhập ít nhất 10 ký tự để partner hiểu cần làm gì...'
                  : 'Tóm tắt checklist đã đối chiếu...'
              }
            />
            <label className="mt-4 flex items-start gap-3 text-sm text-vivugo-neutral-700">
              <input
                type="checkbox"
                checked={confirmation}
                onChange={(event) => setConfirmation(event.target.checked)}
                className="mt-0.5 h-4 w-4 accent-vivugo-teal-700"
              />
              Tôi đã đối chiếu Place ID và bằng chứng; quyết định này sẽ được lưu audit.
            </label>
            {needsReason && reason.trim().length > 0 && reason.trim().length < 10 && (
              <p className="mt-2 text-xs text-vivugo-red-700">Lý do cần ít nhất 10 ký tự.</p>
            )}
            <div className="mt-6 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setDecision(null)}
                className="btn-secondary"
                disabled={submitting}
              >
                Huỷ
              </button>
              <button
                type="button"
                disabled={!canSubmit || submitting}
                onClick={() => void applyDecision()}
                className={decision === 'REJECTED' ? 'btn-danger' : 'btn-primary'}
              >
                {submitting ? 'Đang ghi nhận…' : 'Ghi nhận quyết định'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
