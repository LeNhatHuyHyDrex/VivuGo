'use client';

import { useEffect, useState } from 'react';
import { ArrowSquareOut, CheckCircle, Circle, PaperPlaneTilt, Pause, Play, ShieldCheck, WarningCircle } from '@phosphor-icons/react';
import { describeError, partnerApi, WEB_URL, type Listing, type Readiness, type ReadinessKey, type ReviewEvent } from '@/lib/partner-api';
import { Panel, Skeleton, Spinner, timeAgo } from '@/components/ui';

const RULES: Array<{ key: ReadinessKey; label: string; tab?: string; hint: string }> = [
  { key: 'PROFILE', label: 'Hồ sơ cơ sở', tab: 'info', hint: 'Tên, mô tả, thành phố, địa chỉ' },
  { key: 'MEDIA', label: 'Ảnh thật của cơ sở', tab: 'photos', hint: 'Ít nhất 1 ảnh, nên có 5+ ảnh' },
  { key: 'ROOM', label: 'Loại phòng', tab: 'rooms', hint: 'Ít nhất 1 loại phòng' },
  { key: 'PRICE', label: 'Giá theo ngày', tab: 'rooms', hint: 'Giá cho các ngày sắp tới' },
  { key: 'FUTURE_INVENTORY', label: 'Phòng trống', tab: 'rooms', hint: 'Mở bán số phòng cho ngày sắp tới' },
  { key: 'POLICY', label: 'Chính sách', tab: 'policies', hint: 'Ít nhất 1 chính sách (nên có huỷ phòng)' },
  { key: 'VERIFIED_PARTNER', label: 'Quản trị viên duyệt', hint: 'Làm sau khi bạn gửi duyệt' },
];

const EVENT_LABEL: Record<string, { label: string; tone: string }> = {
  SUBMITTED: { label: 'Đã gửi duyệt', tone: 'badge-sky' },
  APPROVED: { label: 'Được duyệt', tone: 'badge-green' },
  REJECTED: { label: 'Bị từ chối', tone: 'badge-red' },
  SUSPENDED: { label: 'Bị tạm ngưng', tone: 'badge-amber' },
};

export default function OverviewTab({ listing, readiness, onGo, onChanged }: { listing: Listing; readiness: Readiness; onGo: (tab: string) => void; onChanged: () => Promise<void> }) {
  const [events, setEvents] = useState<ReviewEvent[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');

  useEffect(() => {
    let alive = true;
    partnerApi
      .reviewEvents(listing.id)
      .then((rows) => alive && setEvents(rows))
      .catch(() => alive && setEvents([]));
    return () => {
      alive = false;
    };
  }, [listing.id, listing.status]);

  const failed = new Set(readiness.failedRules.map((r) => r.key));
  const blocking = readiness.failedRules.filter((r) => r.key !== 'VERIFIED_PARTNER');
  const done = RULES.filter((r) => !failed.has(r.key)).length;
  const lastReject = (events ?? []).find((e) => e.action === 'REJECTED' || e.action === 'SUSPENDED');

  async function run(action: () => Promise<unknown>, success: string) {
    setBusy(true);
    setError('');
    setOk('');
    try {
      await action();
      setOk(success);
      await onChanged();
    } catch (caught) {
      setError(describeError(caught, 'Thao tác chưa thành công.'));
    } finally {
      setBusy(false);
    }
  }

  const canSubmit = listing.status === 'DRAFT' || listing.status === 'REJECTED' || (listing.status === 'SUSPENDED' && listing.verificationStatus !== 'VERIFIED');
  const canResume = listing.status === 'APPROVED' || (listing.status === 'SUSPENDED' && listing.verificationStatus === 'VERIFIED');

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
      <div className="space-y-6">
        <section className="card overflow-hidden">
          <div className={`p-6 sm:p-7 ${listing.status === 'ACTIVE' ? 'bg-gradient-to-br from-vivugo-mint-50 to-white' : listing.status === 'REJECTED' ? 'bg-gradient-to-br from-vivugo-red-50 to-white' : listing.status === 'PENDING_REVIEW' ? 'bg-gradient-to-br from-vivugo-amber-50 to-white' : 'bg-gradient-to-br from-vivugo-teal-50 to-white'}`}>
            {listing.status === 'ACTIVE' && (
              <>
                <p className="flex items-center gap-2 text-lg font-extrabold text-vivugo-mint-700"><ShieldCheck size={22} weight="fill" /> Đang mở bán trên VivuGo</p>
                <p className="mt-1 text-sm text-vivugo-neutral-600">Khách có thể tìm và đặt phòng. Giữ lịch giá và phòng trống luôn cập nhật để không bị đặt trùng.</p>
                <div className="mt-5 flex flex-wrap gap-3">
                  <a className="btn-secondary" href={`${WEB_URL}/stays`} target="_blank" rel="noreferrer"><ArrowSquareOut size={16} /> Xem trên VivuGo</a>
                  <button type="button" className="btn-secondary" disabled={busy} onClick={() => void run(() => partnerApi.suspend(listing.id), 'Đã tạm dừng bán. Bạn có thể mở bán lại bất cứ lúc nào.')}>
                    <Pause size={16} /> Tạm dừng bán
                  </button>
                </div>
              </>
            )}
            {listing.status === 'PENDING_REVIEW' && (
              <>
                <p className="flex items-center gap-2 text-lg font-extrabold text-vivugo-amber-700"><Spinner className="h-4 w-4" /> Đang chờ quản trị viên duyệt</p>
                <p className="mt-1 text-sm text-vivugo-neutral-600">Thường mất 1–2 ngày làm việc. Trong lúc chờ bạn vẫn có thể thêm ảnh, cập nhật giá và chính sách.</p>
              </>
            )}
            {(canSubmit || canResume) && (
              <>
                <p className="text-lg font-extrabold text-vivugo-neutral-900">
                  {listing.status === 'REJECTED' ? 'Hồ sơ bị từ chối — sửa lại rồi gửi duyệt lại' : listing.status === 'APPROVED' ? 'Cơ sở đã được duyệt — sẵn sàng mở bán' : canResume ? 'Đang tạm dừng bán' : 'Hoàn thiện hồ sơ rồi gửi duyệt'}
                </p>
                {listing.status === 'REJECTED' && lastReject?.reason && <p className="alert alert-error mt-3"><WarningCircle size={18} className="shrink-0" /> <span><strong>Lý do:</strong> {lastReject.reason}</span></p>}
                <p className="mt-2 text-sm text-vivugo-neutral-600">
                  {listing.status === 'APPROVED' ? 'Quản trị viên đã duyệt cơ sở của bạn. Bấm mở bán để bắt đầu đón khách.' : canResume ? 'Cơ sở đã được duyệt trước đó. Mở bán lại khi bạn sẵn sàng đón khách.' : blocking.length === 0 ? 'Mọi mục đã sẵn sàng. Gửi cho quản trị viên để được mở bán.' : `Còn ${blocking.length} mục cần hoàn thiện trước khi gửi duyệt.`}
                </p>
                <div className="mt-5 flex flex-wrap gap-3">
                  {canResume ? (
                    <button type="button" className="btn-primary" disabled={busy} onClick={() => void run(() => partnerApi.activate(listing.id), listing.status === 'APPROVED' ? 'Đã mở bán cơ sở.' : 'Đã mở bán lại.')}>
                      {busy ? <Spinner /> : <Play size={16} weight="fill" />} {listing.status === 'APPROVED' ? 'Mở bán ngay' : 'Mở bán lại'}
                    </button>
                  ) : (
                    <button type="button" className="btn-primary" disabled={busy || blocking.length > 0} onClick={() => void run(() => partnerApi.submit(listing.id), 'Đã gửi duyệt. Quản trị viên sẽ xem xét sớm.')}>
                      {busy ? <Spinner /> : <PaperPlaneTilt size={16} weight="fill" />} Gửi duyệt
                    </button>
                  )}
                </div>
              </>
            )}
          </div>
          {(error || ok) && <div className="px-6 pb-6 pt-0 sm:px-7">{error ? <p role="alert" className="alert alert-error">{error}</p> : <p role="status" className="alert alert-ok">{ok}</p>}</div>}
        </section>

        <Panel title="Điều kiện mở bán" subtitle={`${done}/${RULES.length} mục đã đạt · kiểm tra lúc ${new Date(readiness.checkedAt).toLocaleTimeString('vi-VN')}`}>
          <div className="mb-5 h-2 overflow-hidden rounded-full bg-vivugo-neutral-100">
            <div className="h-full rounded-full transition-[width] duration-500" style={{ width: `${(done / RULES.length) * 100}%`, backgroundImage: 'linear-gradient(90deg,#33D7D1,#00A8A2)' }} />
          </div>
          <ul className="space-y-2">
            {RULES.map((rule) => {
              const ok = !failed.has(rule.key);
              return (
                <li key={rule.key} className={`flex items-center gap-3 rounded-2xl border p-4 ${ok ? 'border-vivugo-mint-100 bg-vivugo-mint-50/50' : 'border-vivugo-neutral-200 bg-white'}`}>
                  {ok ? <CheckCircle size={22} weight="fill" className="shrink-0 text-vivugo-mint-500" /> : <Circle size={22} className="shrink-0 text-vivugo-neutral-300" />}
                  <div className="min-w-0 flex-1">
                    <p className="font-bold text-vivugo-neutral-900">{rule.label}</p>
                    <p className="text-xs text-vivugo-neutral-500">{rule.hint}</p>
                  </div>
                  {!ok && rule.tab && (
                    <button type="button" className="btn-secondary btn-sm shrink-0" onClick={() => onGo(rule.tab!)}>Hoàn thiện</button>
                  )}
                </li>
              );
            })}
          </ul>
        </Panel>
      </div>

      <div className="space-y-6">
        <Panel title="Lịch sử duyệt" subtitle="Quyết định và ghi chú của quản trị viên">
          {events === null ? (
            <div className="space-y-3"><Skeleton className="h-10" /><Skeleton className="h-10" /></div>
          ) : events.length === 0 ? (
            <p className="rounded-2xl bg-vivugo-neutral-50 p-6 text-center text-sm text-vivugo-neutral-500">Chưa gửi duyệt lần nào.</p>
          ) : (
            <ol className="relative space-y-5 border-l-2 border-vivugo-neutral-100 pl-5">
              {events.map((e, i) => {
                const meta = EVENT_LABEL[e.action] ?? { label: e.action, tone: 'badge-slate' };
                return (
                  <li key={`${e.createdAt}-${i}`} className="relative">
                    <span className="absolute -left-[27px] top-1 h-3 w-3 rounded-full border-2 border-white bg-vivugo-teal-500 ring-2 ring-vivugo-teal-100" />
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`badge ${meta.tone}`}>{meta.label}</span>
                      <span className="text-xs text-vivugo-neutral-500">{timeAgo(e.createdAt)}</span>
                    </div>
                    {e.reason && <p className="mt-1.5 text-sm text-vivugo-neutral-600">{e.reason}</p>}
                  </li>
                );
              })}
            </ol>
          )}
        </Panel>
        <div className="rounded-3xl border border-vivugo-sky-100 bg-vivugo-sky-50 p-6 text-sm leading-6 text-vivugo-sky-800">
          <p className="font-extrabold">Mẹo để được duyệt nhanh</p>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            <li>Ảnh thật, rõ nét: mặt tiền, sảnh, phòng ngủ, phòng tắm.</li>
            <li>Địa chỉ và toạ độ khớp với thực tế.</li>
            <li>Giá và số phòng trống đúng cho ít nhất 30 ngày tới.</li>
            <li>Chính sách huỷ phòng rõ ràng.</li>
          </ul>
        </div>
      </div>
    </div>
  );
}
