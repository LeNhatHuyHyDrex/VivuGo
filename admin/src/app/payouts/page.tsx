'use client';

/**
 * VivuGo Admin — Partner payouts.
 *
 * VivuGo collects the guests' money and keeps a commission. The admin transfers the rest from their
 * own banking app (the VietQR below fills in account, amount and note), then records the bank's
 * transaction reference here. Nothing on this page moves money.
 */

import { useCallback, useEffect, useState } from 'react';
import { ArrowClockwise, CheckCircle, Coins, HandCoins, Percent } from '@phosphor-icons/react';
import { QRCodeSVG } from 'qrcode.react';
import { apiClient } from '@/lib/api-client';
import { EmptyState, PageHeader, Skeleton, StatCard, formatVnd } from '@/components/ui/admin-ui';

type PayoutStatus = 'REQUESTED' | 'PAID' | 'REJECTED';

type Payout = {
  id: string;
  code: string;
  status: PayoutStatus;
  isDemo: boolean;
  commissionPercent: number;
  gross: number;
  commission: number;
  net: number;
  bankName: string;
  accountNumber: string;
  accountHolder: string;
  qrImageUrl: string | null;
  transferRef: string | null;
  note: string | null;
  requestedAt: string;
  processedAt: string | null;
  partnerName: string;
  partnerEmail: string | null;
  partnerPhone: string | null;
  bookingCount: number;
  transferQr: string | null;
};

type Partner = {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  account: { bankName: string; accountNumber: string; accountHolder: string; qrImageUrl: string | null } | null;
  available: { count: number; gross: number; commission: number; net: number };
  paidTotal: number;
};

type Overview = { demo: boolean; commissionPercent: number; payouts: Payout[]; partners: Partner[] };

const STATUS: Record<PayoutStatus, { text: string; badge: string }> = {
  REQUESTED: { text: 'Chờ chuyển', badge: 'badge-amber' },
  PAID: { text: 'Đã chuyển', badge: 'badge-green' },
  REJECTED: { text: 'Đã từ chối', badge: 'badge-red' },
};

const message = (caught: unknown, fallback: string) => (caught instanceof Error && caught.message ? caught.message : fallback);
const when = (iso: string) => new Date(iso).toLocaleString('vi-VN');
const contact = (email: string | null, phone: string | null) => [email, phone].filter(Boolean).join(' · ') || 'Chưa có liên hệ';

export default function PayoutsPage() {
  const [data, setData] = useState<Overview | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [percent, setPercent] = useState('');
  const [refs, setRefs] = useState<Record<string, string>>({});
  const [reasons, setReasons] = useState<Record<string, string>>({});

  const apply = (next: Overview) => {
    setData(next);
    setPercent(String(next.commissionPercent));
  };

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      apply((await apiClient.get<{ data: Overview }>('/admin/payouts')).data);
    } catch (caught) {
      setError(message(caught, 'Không tải được danh sách chi trả.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function run(action: () => Promise<{ data: Overview }>, done: string) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      apply((await action()).data);
      setNotice(done);
    } catch (caught) {
      setError(message(caught, 'Không thực hiện được.'));
    } finally {
      setBusy(false);
    }
  }

  function saveCommission() {
    const value = Number(percent.replace(',', '.'));
    if (!percent.trim() || !(value >= 0 && value <= 50)) return setError('Hoa hồng từ 0 đến 50%.');
    void run(() => apiClient.put<{ data: Overview }>('/admin/payouts/commission', { percent: value }), `Đã đặt hoa hồng ${value}%. Áp dụng cho yêu cầu gửi từ bây giờ.`);
  }

  function markPaid(payout: Payout) {
    const transferRef = (refs[payout.id] ?? '').trim();
    if (transferRef.length < 3) return setError('Nhập mã giao dịch ngân hàng sau khi chuyển.');
    if (!window.confirm(`Xác nhận đã chuyển ${formatVnd(payout.net)} cho ${payout.partnerName}?`)) return;
    void run(() => apiClient.post<{ data: Overview }>(`/admin/payouts/${payout.id}/pay`, { transferRef }), `Đã ghi nhận ${payout.code} và báo cho đối tác.`);
  }

  function reject(payout: Payout) {
    const reason = (reasons[payout.id] ?? '').trim();
    if (reason.length < 5) return setError('Nêu lý do từ chối (ít nhất 5 ký tự).');
    void run(() => apiClient.post<{ data: Overview }>(`/admin/payouts/${payout.id}/reject`, { reason }), `Đã từ chối ${payout.code}; số tiền quay lại số dư của đối tác.`);
  }

  const requests = data?.payouts.filter((payout) => payout.status === 'REQUESTED') ?? [];
  const history = data?.payouts.filter((payout) => payout.status !== 'REQUESTED') ?? [];
  const earned = data?.payouts.filter((p) => p.status === 'PAID' && p.isDemo === data.demo).reduce((sum, p) => sum + p.commission, 0) ?? 0;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Kinh doanh"
        title="Chi trả đối tác"
        subtitle="Chuyển khoản bằng app ngân hàng của bạn, sau đó ghi mã giao dịch tại đây."
        icon={<HandCoins size={26} weight="duotone" />}
        actions={
          <button type="button" className="btn-secondary" onClick={() => void load()}>
            <ArrowClockwise size={16} /> Tải lại
          </button>
        }
      />

      {data?.demo && <p className="alert alert-warn" role="note">Thanh toán demo: các số tiền dưới đây là tiền thử, đừng chuyển khoản thật.</p>}
      {notice && <p className="alert alert-ok" role="status">{notice}</p>}
      {error && <p className="alert alert-error" role="alert">{error}</p>}

      {loading && !data ? (
        <div className="space-y-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-28" />)}</div>
      ) : !data ? null : (
        <>
          <div className="grid gap-4 md:grid-cols-3">
            <StatCard label="Yêu cầu chờ chuyển" value={requests.length} tone="amber" icon={<Coins size={20} weight="duotone" />} chip={<span className="text-sm font-bold text-vivugo-neutral-600">Tổng {formatVnd(requests.reduce((sum, p) => sum + p.net, 0))}</span>} />
            <StatCard label="Hoa hồng đã thu" value={formatVnd(earned)} tone="green" icon={<CheckCircle size={20} weight="duotone" />} hint="Từ các yêu cầu đã chuyển" />
            <div className="card p-6">
              <label className="label flex items-center gap-2" htmlFor="commission"><Percent size={14} /> Hoa hồng VivuGo (%)</label>
              <div className="mt-3 flex gap-2">
                <input id="commission" className="input-field w-full" inputMode="decimal" value={percent} onChange={(e) => setPercent(e.target.value)} />
                <button type="button" className="btn-primary shrink-0" disabled={busy} onClick={saveCommission}>Lưu</button>
              </div>
            </div>
          </div>

          <section className="space-y-4">
            <h2 className="text-lg font-extrabold text-vivugo-neutral-900">Yêu cầu đang chờ</h2>
            {requests.length === 0 ? (
              <EmptyState title="Không có yêu cầu nào đang chờ" />
            ) : (
              requests.map((payout) => (
                <article key={payout.id} className="card grid gap-6 p-6 lg:grid-cols-[1fr_auto]">
                  <div className="min-w-0 space-y-4">
                    <div>
                      <p className="flex flex-wrap items-center gap-2 text-base font-extrabold text-vivugo-neutral-900">
                        {payout.partnerName}
                        {payout.isDemo && <span className="badge badge-amber">Demo</span>}
                      </p>
                      <p className="break-words text-xs text-vivugo-neutral-500">{contact(payout.partnerEmail, payout.partnerPhone)}</p>
                      <p className="mt-1 text-xs text-vivugo-neutral-500">{payout.code} · {payout.bookingCount} đơn · gửi {when(payout.requestedAt)}</p>
                    </div>
                    <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
                      <div><dt className="label">Khách đã trả</dt><dd className="font-semibold">{formatVnd(payout.gross)}</dd></div>
                      <div><dt className="label">Hoa hồng {payout.commissionPercent}%</dt><dd className="font-semibold">−{formatVnd(payout.commission)}</dd></div>
                      <div><dt className="label">Cần chuyển</dt><dd className="text-xl font-extrabold text-vivugo-purple-700">{formatVnd(payout.net)}</dd></div>
                      <div><dt className="label">Tài khoản</dt><dd className="font-semibold">{payout.bankName} · <span className="font-mono">{payout.accountNumber}</span><br />{payout.accountHolder}</dd></div>
                    </dl>
                    <div className="flex flex-col gap-2 sm:flex-row">
                      <input className="input-field w-full" placeholder="Mã giao dịch ngân hàng" maxLength={100} value={refs[payout.id] ?? ''} onChange={(e) => setRefs({ ...refs, [payout.id]: e.target.value })} />
                      <button type="button" className="btn-primary shrink-0" disabled={busy} onClick={() => markPaid(payout)}>Đã chuyển</button>
                    </div>
                    <div className="flex flex-col gap-2 sm:flex-row">
                      <input className="input-field w-full" placeholder="Lý do từ chối" maxLength={300} value={reasons[payout.id] ?? ''} onChange={(e) => setReasons({ ...reasons, [payout.id]: e.target.value })} />
                      <button type="button" className="btn-secondary shrink-0" disabled={busy} onClick={() => reject(payout)}>Từ chối</button>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-start justify-center gap-4">
                    {payout.transferQr && (
                      <figure className="text-center">
                        <div className="rounded-2xl border border-vivugo-neutral-200 p-3" style={{ backgroundColor: '#fff' }}>
                          <QRCodeSVG value={payout.transferQr} size={180} />
                        </div>
                        <figcaption className="mt-2 max-w-[12rem] text-xs text-vivugo-neutral-500">VietQR điền sẵn số tiền và nội dung. Kiểm tra tên người nhận trước khi chuyển.</figcaption>
                      </figure>
                    )}
                    {payout.qrImageUrl && (
                      <figure className="text-center">
                        <a href={payout.qrImageUrl} target="_blank" rel="noreferrer">
                          <img src={payout.qrImageUrl} alt={`Mã QR do ${payout.partnerName} tải lên`} className="h-[206px] w-[206px] rounded-2xl border border-vivugo-neutral-200 object-contain" />
                        </a>
                        <figcaption className="mt-2 text-xs text-vivugo-neutral-500">Ảnh QR đối tác tải lên</figcaption>
                      </figure>
                    )}
                  </div>
                </article>
              ))
            )}
          </section>

          <section className="card p-6">
            <h2 className="mb-4 text-lg font-extrabold text-vivugo-neutral-900">Theo dõi từng đối tác</h2>
            {data.partners.length === 0 ? (
              <p className="text-sm text-vivugo-neutral-500">Chưa có đối tác có cơ sở lưu trú.</p>
            ) : (
              <ul className="divide-y divide-vivugo-neutral-100">
                {data.partners.map((partner) => (
                  <li key={partner.id} className="py-3 text-sm">
                    <details>
                      <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-3">
                        <span className="font-bold text-vivugo-neutral-900">{partner.name}</span>
                        <span className="text-vivugo-neutral-500">Chưa rút {formatVnd(partner.available.net)} · đã trả {formatVnd(partner.paidTotal)}</span>
                      </summary>
                      <div className="mt-3 flex flex-wrap items-start gap-4 rounded-2xl bg-vivugo-neutral-50 p-4">
                        <div className="min-w-0 flex-1">
                          <p className="break-words text-xs text-vivugo-neutral-500">{contact(partner.email, partner.phone)}</p>
                          {partner.account ? (
                            <p className="mt-2 font-semibold">{partner.account.bankName} · <span className="font-mono">{partner.account.accountNumber}</span><br />{partner.account.accountHolder}</p>
                          ) : (
                            <p className="mt-2 text-vivugo-neutral-500">Đối tác chưa đăng ký tài khoản nhận tiền.</p>
                          )}
                        </div>
                        {partner.account?.qrImageUrl && (
                          <img src={partner.account.qrImageUrl} alt={`Mã QR của ${partner.name}`} className="h-32 w-32 rounded-xl border border-vivugo-neutral-200 object-contain" />
                        )}
                      </div>
                    </details>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="card p-6">
            <h2 className="mb-4 text-lg font-extrabold text-vivugo-neutral-900">Lịch sử chi trả</h2>
            {history.length === 0 ? (
              <p className="text-sm text-vivugo-neutral-500">Chưa có.</p>
            ) : (
              <ul className="divide-y divide-vivugo-neutral-100">
                {history.map((payout) => (
                  <li key={payout.id} className="flex flex-wrap items-start justify-between gap-3 py-3 text-sm">
                    <div className="min-w-0">
                      <p className="font-bold text-vivugo-neutral-900">{payout.partnerName} · {formatVnd(payout.net)}{payout.isDemo && <span className="badge badge-amber ml-2">Demo</span>}</p>
                      <p className="break-words text-xs text-vivugo-neutral-500">
                        {payout.code} · {payout.bankName} {payout.accountNumber}
                        {payout.processedAt ? ` · ${when(payout.processedAt)}` : ''}
                        {payout.transferRef ? ` · mã GD ${payout.transferRef}` : ''}
                        {payout.note ? ` · lý do: ${payout.note}` : ''}
                      </p>
                    </div>
                    <span className={`badge ${STATUS[payout.status].badge}`}>{STATUS[payout.status].text}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </div>
  );
}
