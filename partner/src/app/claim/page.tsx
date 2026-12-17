'use client';

/**
 * VivuGo Partner — Claim a place.
 *
 * Creates the claim through `POST /v1/partner/claims`, uploads private evidence with
 * `POST /v1/partner/claims/:id/evidence` (multipart, real progress via XHR), submits it with
 * `POST /v1/partner/claims/:id/submit` (partner consent timestamp), then reads the resulting
 * status back with `GET /v1/partner/claims/:id`.
 *
 * Evidence bytes are validated again on the server (magic bytes, size, MIME/extension, count);
 * the client-side checks here are only a fast pre-flight so the partner gets instant feedback.
 */

import Link from 'next/link';
import { ChangeEvent, FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ApiError, apiClient, isAuthRequiredError } from '@/lib/api-client';

type Step = 'place' | 'evidence' | 'consent' | 'submitted';
type EvidenceKind = 'BUSINESS_LICENSE' | 'PROPERTY_PROOF' | 'AUTHORIZATION_LETTER' | 'OTHER';
/** `invalid` = failed the client pre-flight; `error` = the server rejected the upload (retryable). */
type FileStatus = 'ready' | 'invalid' | 'uploading' | 'uploaded' | 'error';
type FileState = {
  id: string;
  file: File;
  kind: EvidenceKind;
  status: FileStatus;
  progress: number;
  error?: string;
};

type ClaimStatus = 'DRAFT' | 'SUBMITTED' | 'IN_REVIEW' | 'APPROVED' | 'REJECTED' | 'WITHDRAWN';

type ClaimEvidence = {
  id: string;
  kind: EvidenceKind;
  originalFilename: string;
  mimeType: string;
  sizeBytes: number;
  uploadedAt: string;
};

type PartnerClaim = {
  id: string;
  placeId: string;
  status: ClaimStatus;
  evidence: ClaimEvidence[];
  submittedAt?: string;
  rejectionReason?: string;
  createdAt: string;
  updatedAt: string;
};

const statusLabel: Record<ClaimStatus, string> = {
  DRAFT: 'Bản nháp',
  SUBMITTED: 'Đang chờ review',
  IN_REVIEW: 'Đang được xem xét',
  APPROVED: 'Đã duyệt',
  REJECTED: 'Từ chối',
  WITHDRAWN: 'Đã rút',
};

const KIND_OPTIONS: Array<{ value: EvidenceKind; label: string }> = [
  { value: 'BUSINESS_LICENSE', label: 'Giấy phép kinh doanh' },
  { value: 'PROPERTY_PROOF', label: 'Chứng minh quyền sở hữu' },
  { value: 'AUTHORIZATION_LETTER', label: 'Thư uỷ quyền' },
  { value: 'OTHER', label: 'Khác' },
];

const KIND_LABEL: Record<EvidenceKind, string> = Object.fromEntries(
  KIND_OPTIONS.map((option) => [option.value, option.label])
) as Record<EvidenceKind, string>;

const ACCEPTED_MIME = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];
const MAX_EVIDENCE_BYTES = 10 * 1024 * 1024;

const PROGRESS: Record<Step, number> = { place: 25, evidence: 50, consent: 75, submitted: 100 };

function describeError(caught: unknown, fallback: string): string {
  if (caught instanceof ApiError) {
    if (caught.status === 401) return 'Phiên Partner đã hết hạn. Hãy đăng nhập lại.';
    if (caught.status === 403) return 'Tài khoản chưa có quyền tải evidence cho claim này.';
    if (caught.status === 413) return 'File vượt quá dung lượng cho phép của server.';
    if (caught.status === 404) return 'Không tìm thấy claim hoặc claim không thuộc tài khoản này.';
    if (caught.status === 400 || caught.status === 409 || caught.status === 422)
      return caught.message;
    if (isAuthRequiredError(caught)) return fallback;
    return caught.message || fallback;
  }
  return fallback;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.ceil(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function PartnerClaimPage() {
  const [step, setStep] = useState<Step>('place');
  const [placeId, setPlaceId] = useState('');
  const [claim, setClaim] = useState<PartnerClaim | null>(null);
  const [files, setFiles] = useState<FileState[]>([]);
  const [consent, setConsent] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const fileSequence = useRef(0);

  const uploadedCount = claim?.evidence.length ?? 0;
  const canContinueEvidence = uploadedCount > 0;
  const pendingCount = files.filter(
    (item) => item.status === 'ready' || item.status === 'error'
  ).length;
  const progress = PROGRESS[step];

  const createClaim = useCallback(
    async (event: FormEvent) => {
      event.preventDefault();
      const id = placeId.trim();
      if (!id) {
        setError('Hãy nhập Place ID từ provider. Không thể claim bằng tên tự do.');
        return;
      }
      setBusy(true);
      setError('');
      setNotice('');
      try {
        const response = await apiClient.post<{ data: PartnerClaim }>('/partner/claims', {
          place_id: id,
        });
        setClaim(response.data);
        setFiles([]);
        setConsent(false);
        setNotice('Đã tạo hồ sơ nhận quản lý ở dạng bản nháp. Tiếp tục tải lên giấy tờ chứng minh và xác nhận.');
        setStep('evidence');
      } catch (caught) {
        setError(
          describeError(caught, 'Không thể tạo claim. Place ID phải đã có trong catalog VivuGo.')
        );
      } finally {
        setBusy(false);
      }
    },
    [placeId]
  );

  function addFiles(event: ChangeEvent<HTMLInputElement>) {
    setError('');
    const incoming = Array.from(event.target.files ?? []);
    const accepted: FileState[] = [];
    for (const file of incoming) {
      const validType = ACCEPTED_MIME.includes(file.type);
      const validSize = file.size > 0 && file.size <= MAX_EVIDENCE_BYTES;
      const valid = validType && validSize;
      fileSequence.current += 1;
      accepted.push({
        id: `file-${fileSequence.current}-${file.name}`,
        file,
        kind: 'BUSINESS_LICENSE',
        status: valid ? 'ready' : 'invalid',
        progress: 0,
        error: valid
          ? undefined
          : validType
            ? 'Kích thước tối đa là 10 MB.'
            : 'Chỉ nhận PDF, JPG, PNG hoặc WebP.',
      });
    }
    setFiles((current) => [...current, ...accepted]);
    event.target.value = '';
  }

  const patchFile = useCallback((id: string, patch: Partial<FileState>) => {
    setFiles((current) => current.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  }, []);

  const uploadOne = useCallback(
    async (item: FileState): Promise<boolean> => {
      if (!claim) return false;
      patchFile(item.id, { status: 'uploading', progress: 0, error: undefined });
      const form = new FormData();
      form.append('kind', item.kind);
      form.append('file', item.file, item.file.name);
      try {
        const response = await apiClient.upload<{ data: PartnerClaim }>(
          `/partner/claims/${claim.id}/evidence`,
          form,
          { onProgress: (update) => patchFile(item.id, { progress: update.percent }) }
        );
        setClaim(response.data);
        patchFile(item.id, { status: 'uploaded', progress: 100, error: undefined });
        return true;
      } catch (caught) {
        patchFile(item.id, {
          status: 'error',
          error: describeError(caught, 'Không thể tải evidence lên. Thử lại sau.'),
        });
        return false;
      }
    },
    [claim, patchFile]
  );

  const uploadPending = useCallback(async () => {
    if (!claim || uploading) return;
    const pending = files.filter((item) => item.status === 'ready' || item.status === 'error');
    if (pending.length === 0) return;
    setUploading(true);
    setError('');
    setNotice('');
    let uploaded = 0;
    for (const item of pending) {
      if (await uploadOne(item)) uploaded += 1;
    }
    setUploading(false);
    if (uploaded > 0)
      setNotice(
        `Đã tải lên ${uploaded} file evidence an toàn. Bạn có thể tiếp tục xác nhận và gửi claim.`
      );
    else setError('Không tải lên được evidence nào. Kiểm tra lại file rồi thử lại.');
  }, [claim, files, uploading, uploadOne]);

  const submitClaim = useCallback(
    async (event: FormEvent) => {
      event.preventDefault();
      if (!claim) return;
      if (!canContinueEvidence) {
        setError('Cần tải lên ít nhất một evidence trước khi gửi.');
        return;
      }
      if (!consent) {
        setError('Bạn cần xác nhận quyền đại diện trước khi gửi.');
        return;
      }
      setBusy(true);
      setError('');
      setNotice('');
      try {
        const response = await apiClient.post<{ data: PartnerClaim }>(
          `/partner/claims/${claim.id}/submit`,
          { consent_at: new Date().toISOString() }
        );
        setClaim(response.data);
        setNotice('Claim đã được gửi. VivuGo sẽ kiểm tra evidence và cập nhật trạng thái tại đây.');
        setStep('submitted');
      } catch (caught) {
        setError(
          describeError(
            caught,
            'Không thể gửi hồ sơ. Vui lòng tải lên ít nhất một giấy tờ chứng minh trước khi gửi.'
          )
        );
      } finally {
        setBusy(false);
      }
    },
    [claim, canContinueEvidence, consent]
  );

  const refreshStatus = useCallback(async () => {
    if (!claim) return;
    setBusy(true);
    setError('');
    try {
      const response = await apiClient.get<{ data: PartnerClaim }>(`/partner/claims/${claim.id}`);
      setClaim(response.data);
    } catch (caught) {
      setError(describeError(caught, 'Không thể đọc lại trạng thái claim.'));
    } finally {
      setBusy(false);
    }
  }, [claim]);

  // Surface the backend decision as soon as it changes while on the status step.
  useEffect(() => {
    if (step !== 'submitted') return;
    const timer = setInterval(() => void refreshStatus(), 30000);
    return () => clearInterval(timer);
  }, [step, refreshStatus]);

  const progressSteps = useMemo(
    () => [
      { key: 'place' as Step, label: 'Place ID' },
      { key: 'evidence' as Step, label: 'Evidence' },
      { key: 'consent' as Step, label: 'Xác nhận' },
      { key: 'submitted' as Step, label: 'Review' },
    ],
    []
  );
  const stepIndex = progressSteps.findIndex((entry) => entry.key === step);

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <header>
        <p className="label text-vivugo-teal-700">Xác minh chủ sở hữu</p>
        <h1 className="page-title mt-1">Nhận quản lý một địa điểm</h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-vivugo-neutral-500">
          Địa điểm của bạn đã có sẵn trên VivuGo? Chọn đúng địa điểm, tải lên giấy tờ chứng minh (chỉ quản trị viên xem được) và gửi yêu cầu để đội ngũ VivuGo xác minh.
        </p>
      </header>

      <div className="card p-5">
        <div className="flex items-center justify-between text-xs font-semibold text-vivugo-neutral-500">
          <span>Tiến độ hồ sơ</span>
          <span>{progress}%</span>
        </div>
        <div className="mt-3 h-2 overflow-hidden rounded-full bg-vivugo-neutral-100">
          <div
            className="h-full rounded-full bg-vivugo-teal-700 transition-[width] duration-300"
            style={{ width: `${progress}%` }}
          />
        </div>
        <ol className="mt-4 grid grid-cols-4 gap-2 text-center text-xs">
          {progressSteps.map((entry, index) => (
            <StepLabel key={entry.key} active={step === entry.key} complete={index < stepIndex}>
              {entry.label}
            </StepLabel>
          ))}
        </ol>
        {claim && (
          <p className="mt-3 break-all font-mono text-xs text-vivugo-neutral-500">
            Mã hồ sơ: {claim.id} · {statusLabel[claim.status] ?? claim.status}
          </p>
        )}
      </div>

      {error && (
        <div
          className="rounded-xl border border-vivugo-red-100 bg-vivugo-red-50 p-4 text-sm text-vivugo-red-700"
          role="alert"
        >
          {error}
        </div>
      )}
      {notice && (
        <div
          className="rounded-xl border border-vivugo-mint-100 bg-vivugo-mint-50 p-4 text-sm text-vivugo-mint-700"
          role="status"
        >
          {notice}
        </div>
      )}

      {step === 'place' && (
        <section className="card p-6" aria-labelledby="place-title">
          <h2 id="place-title" className="text-lg font-bold">
            1. Tìm và chọn Place ID
          </h2>
          <p className="mt-2 text-sm text-vivugo-neutral-500">
            Nhập mã Place ID của địa điểm đã có trên VivuGo để tạo yêu cầu nhận quản lý (không hỗ trợ nhập tên tự do).
          </p>
          <form onSubmit={createClaim} className="mt-5 space-y-4">
            <label className="block text-sm font-medium text-vivugo-neutral-700">
              Place ID
              <input
                value={placeId}
                onChange={(event) => setPlaceId(event.target.value)}
                className="input-field mt-2"
                placeholder="Ví dụ: google-place-1"
                aria-describedby="place-help"
              />
            </label>
            <p id="place-help" className="text-xs text-vivugo-neutral-500">
              Place ID phải khớp một Place đã được catalog trước khi claim.
            </p>
            <button className="btn-primary" type="submit" disabled={busy}>
              {busy ? 'Đang tạo hồ sơ…' : 'Tạo hồ sơ claim'}
            </button>
          </form>
        </section>
      )}

      {step === 'evidence' && claim && (
        <section className="card p-6" aria-labelledby="evidence-title">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 id="evidence-title" className="text-lg font-bold">
                2. Tải lên evidence
              </h2>
              <p className="mt-2 text-sm text-vivugo-neutral-500">
                Evidence chỉ dùng cho review, lưu ở private storage và giới hạn 10 MB/file (PDF,
                JPG, PNG, WebP). Server kiểm tra magic bytes, dung lượng và định dạng trước khi lưu.
              </p>
            </div>
            <span className="rounded-full bg-vivugo-mint-50 px-2.5 py-1 text-xs font-semibold text-vivugo-mint-700">
              ✓ Đã tạo hồ sơ
            </span>
          </div>

          <div className="mt-5 rounded-xl bg-vivugo-neutral-50 p-4">
            <p className="break-all font-semibold text-vivugo-neutral-900">Place ID: {claim.placeId}</p>
            <p className="mt-2 text-xs text-vivugo-neutral-500">
              Trạng thái hồ sơ: {statusLabel[claim.status] ?? claim.status} · Đã tải lên {uploadedCount} giấy tờ
            </p>
          </div>

          <label className="mt-5 flex min-h-32 cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-vivugo-neutral-300 bg-white p-5 text-center hover:border-vivugo-teal-500">
            <span className="text-2xl text-vivugo-teal-700">↑</span>
            <span className="mt-2 text-sm font-semibold">Chọn file evidence</span>
            <span className="mt-1 text-xs text-vivugo-neutral-500">
              PDF, JPG, PNG, WebP · tối đa 10 MB
            </span>
            <input
              type="file"
              multiple
              accept="application/pdf,image/jpeg,image/png,image/webp"
              onChange={addFiles}
              disabled={uploading}
              className="sr-only"
            />
          </label>

          {files.length > 0 && (
            <ul className="mt-4 space-y-2" aria-label="Danh sách evidence chờ tải lên">
              {files.map((item) => (
                <li key={item.id} className="rounded-xl border border-vivugo-neutral-200 p-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{item.file.name}</p>
                      <p
                        className={`mt-1 text-xs ${
                          item.status === 'error' || item.status === 'invalid'
                            ? 'text-vivugo-red-700'
                            : item.status === 'uploaded'
                              ? 'text-vivugo-mint-700'
                              : 'text-vivugo-neutral-500'
                        }`}
                      >
                        {item.status === 'uploading'
                          ? `Đang tải lên… ${item.progress}%`
                          : item.status === 'uploaded'
                            ? `${formatBytes(item.file.size)} · Đã tải lên an toàn`
                            : (item.error ?? `${formatBytes(item.file.size)} · Sẵn sàng tải lên`)}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <label className="max-w-full text-xs text-vivugo-neutral-500">
                        <span className="sr-only">Loại evidence cho {item.file.name}</span>
                        <select
                          value={item.kind}
                          onChange={(event) =>
                            patchFile(item.id, { kind: event.target.value as EvidenceKind })
                          }
                          disabled={item.status === 'uploading' || item.status === 'uploaded'}
                          className="max-w-full rounded-lg border border-vivugo-neutral-200 px-2 py-1 text-xs"
                        >
                          {KIND_OPTIONS.map((option) => (
                            <option key={option.value} value={option.value}>
                              {option.label}
                            </option>
                          ))}
                        </select>
                      </label>
                      {item.status === 'error' && (
                        <button
                          type="button"
                          onClick={() => void uploadOne(item)}
                          disabled={uploading}
                          className="text-xs font-semibold text-vivugo-teal-700 hover:underline disabled:opacity-50"
                        >
                          Thử lại
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          setFiles((current) => current.filter((entry) => entry.id !== item.id))
                        }
                        disabled={item.status === 'uploading'}
                        className="text-xs font-semibold text-vivugo-red-700 hover:underline disabled:opacity-50"
                      >
                        Xóa
                      </button>
                    </div>
                  </div>
                  {item.status === 'uploading' && (
                    <div
                      className="mt-2 h-1.5 overflow-hidden rounded-full bg-vivugo-neutral-100"
                      role="progressbar"
                      aria-valuenow={item.progress}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-label={`Tiến độ tải ${item.file.name}`}
                    >
                      <div
                        className="h-full rounded-full bg-vivugo-teal-700 transition-[width] duration-200"
                        style={{ width: `${item.progress}%` }}
                      />
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}

          {files.length > 0 && pendingCount > 0 && (
            <button
              type="button"
              onClick={() => void uploadPending()}
              disabled={uploading}
              className="btn-primary mt-4 disabled:cursor-not-allowed"
            >
              {uploading ? 'Đang tải lên…' : `Tải lên ${pendingCount} file`}
            </button>
          )}

          {uploadedCount > 0 && (
            <div className="mt-6 rounded-xl border border-vivugo-neutral-200 p-4">
              <p className="text-sm font-semibold text-vivugo-neutral-900">
                Evidence đã lưu trên hồ sơ
              </p>
              <ul className="mt-3 space-y-2">
                {claim.evidence.map((item) => (
                  <li key={item.id} className="flex items-center justify-between gap-3 text-sm">
                    <span className="min-w-0 truncate">{item.originalFilename}</span>
                    <span className="shrink-0 text-xs text-vivugo-neutral-500">
                      {KIND_LABEL[item.kind] ?? item.kind} · {formatBytes(item.sizeBytes)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="mt-6 flex flex-wrap gap-3">
            <button type="button" onClick={() => setStep('place')} className="btn-secondary">
              Quay lại
            </button>
            <button
              type="button"
              disabled={!canContinueEvidence || uploading}
              onClick={() => setStep('consent')}
              className="btn-primary disabled:cursor-not-allowed"
            >
              Tiếp tục
            </button>
          </div>
          {!canContinueEvidence && (
            <p className="mt-3 text-xs text-vivugo-neutral-500">
              Cần tải lên ít nhất một evidence trước khi tiếp tục.
            </p>
          )}
        </section>
      )}

      {step === 'consent' && claim && (
        <section className="card p-6" aria-labelledby="consent-title">
          <h2 id="consent-title" className="text-lg font-bold">
            3. Xác nhận quyền đại diện
          </h2>
          <p className="mt-2 text-sm leading-6 text-vivugo-neutral-500">
            Bạn đang gửi claim cho Place ID{' '}
            <strong className="font-mono text-vivugo-neutral-700">{claim.placeId}</strong> với{' '}
            {uploadedCount} evidence đã tải lên. Đội ngũ VivuGo có thể yêu cầu thêm thông tin trước
            khi duyệt.
          </p>
          <label className="mt-6 flex items-start gap-3 rounded-xl bg-vivugo-neutral-50 p-4">
            <input
              type="checkbox"
              checked={consent}
              onChange={(event) => setConsent(event.target.checked)}
              className="mt-1 h-4 w-4 accent-vivugo-teal-700"
            />
            <span className="text-sm leading-6 text-vivugo-neutral-700">
              Tôi xác nhận mình có quyền đại diện hoặc quản lý địa điểm này và đồng ý để VivuGo xử
              lý evidence cho mục đích xác minh.
            </span>
          </label>
          <form onSubmit={submitClaim} className="mt-6 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => setStep('evidence')}
              className="btn-secondary"
              disabled={busy}
            >
              Quay lại
            </button>
            <button type="submit" className="btn-primary" disabled={busy || !canContinueEvidence}>
              {busy ? 'Đang gửi…' : 'Gửi claim để review'}
            </button>
          </form>
        </section>
      )}

      {step === 'submitted' && claim && (
        <section className="card p-6" aria-labelledby="status-title">
          <div className="flex h-14 w-14 items-center justify-center rounded-full bg-vivugo-mint-50 text-2xl text-vivugo-mint-700">
            ✓
          </div>
          <h2 id="status-title" className="mt-5 text-2xl font-bold">
            {statusLabel[claim.status] ?? claim.status}
          </h2>
          <p className="mt-2 max-w-xl text-sm leading-6 text-vivugo-neutral-500">
            Hồ sơ của bạn đang ở trạng thái{' '}
            <strong className="text-vivugo-neutral-700">{statusLabel[claim.status] ?? claim.status}</strong> với {uploadedCount}{' '}
            giấy tờ chứng minh. Bạn sẽ thấy yêu cầu bổ sung hoặc quyết định xét duyệt tại đây.
          </p>
          {claim.rejectionReason && (
            <p className="mt-4 rounded-xl bg-vivugo-red-50 p-4 text-sm text-vivugo-red-700">
              Lý do từ chối: {claim.rejectionReason}
            </p>
          )}
          <div className="mt-6 rounded-xl border border-vivugo-neutral-200 p-4">
            <div className="flex flex-wrap items-center gap-3">
              <span className="h-3 w-3 shrink-0 rounded-full bg-vivugo-teal-700" />
              <span className="text-sm font-semibold">{statusLabel[claim.status] ?? claim.status}</span>
              <span className="ml-auto text-xs text-vivugo-neutral-500">
                {claim.submittedAt
                  ? `Đã gửi ${new Date(claim.submittedAt).toLocaleString('vi-VN')}`
                  : 'Chưa gửi'}
              </span>
            </div>
          </div>
          <div className="mt-6 flex flex-wrap gap-3">
            <button
              type="button"
              className="btn-secondary"
              disabled={busy}
              onClick={() => void refreshStatus()}
            >
              {busy ? 'Đang cập nhật…' : 'Cập nhật trạng thái'}
            </button>
            <Link href="/" className="btn-primary">
              Về trang tổng quan
            </Link>
          </div>
        </section>
      )}
    </div>
  );
}

function StepLabel({
  active,
  complete,
  children,
}: {
  active: boolean;
  complete: boolean;
  children: React.ReactNode;
}) {
  return (
    <li
      className={
        active
          ? 'font-semibold text-vivugo-teal-700'
          : complete
            ? 'text-vivugo-mint-700'
            : 'text-vivugo-neutral-500'
      }
    >
      <span className="block">{complete ? '✓' : active ? '●' : '○'}</span>
      {children}
    </li>
  );
}
