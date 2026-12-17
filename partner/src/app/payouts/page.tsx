'use client';

import { useCallback, useEffect, useState } from 'react';
import { ArrowClockwise, Bank, CheckCircle, HourglassMedium, PaperPlaneTilt, Wallet } from '@phosphor-icons/react';
import { describeError, partnerApi, type PayoutStatus, type PayoutSummary } from '@/lib/partner-api';
import { EmptyState, Modal, PageHeader, Panel, Skeleton, Spinner, StatCard, formatVnd } from '@/components/ui';

const STATUS: Record<PayoutStatus, { label: string; tone: string }> = {
  REQUESTED: { label: 'Chờ VivuGo chuyển', tone: 'bg-amber-50 text-amber-700' },
  PAID: { label: 'Đã chuyển', tone: 'bg-emerald-50 text-emerald-700' },
  REJECTED: { label: 'Bị từ chối', tone: 'bg-red-50 text-red-700' },
};

type Form = { bankBin: string; accountNumber: string; accountHolder: string; qrImageUrl: string };
const blank: Form = { bankBin: '', accountNumber: '', accountHolder: '', qrImageUrl: '' };

const day = (iso: string) => new Date(iso).toLocaleDateString('vi-VN');

const formFrom = (data: PayoutSummary): Form =>
  data.account
    ? {
        bankBin: data.account.bankBin,
        accountNumber: data.account.accountNumber,
        accountHolder: data.account.accountHolder,
        qrImageUrl: data.account.qrImageUrl ?? '',
      }
    : blank;

export default function PayoutsPage() {
  const [data, setData] = useState<PayoutSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [form, setForm] = useState<Form>(blank);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [sending, setSending] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const next = await partnerApi.payouts();
      setData(next);
      setForm(formFrom(next));
    } catch (caught) {
      setError(describeError(caught, 'Không tải được số dư.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function uploadQr(file: File | undefined) {
    if (!file) return;
    setFormError('');
    setUploading(true);
    try {
      const url = await partnerApi.uploadImage(file);
      setForm((current) => ({ ...current, qrImageUrl: url }));
    } catch (caught) {
      setFormError(describeError(caught, 'Không tải được ảnh QR.'));
    } finally {
      setUploading(false);
    }
  }

  async function saveAccount() {
    setFormError('');
    setNotice('');
    const accountNumber = form.accountNumber.replace(/\s/g, '');
    if (!form.bankBin) return setFormError('Hãy chọn ngân hàng.');
    if (!/^[0-9A-Za-z]{6,19}$/.test(accountNumber)) return setFormError('Số tài khoản gồm 6–19 chữ số hoặc chữ.');
    if (form.accountHolder.trim().length < 2) return setFormError('Hãy nhập tên chủ tài khoản.');
    setSaving(true);
    try {
      const next = await partnerApi.savePayoutAccount({ ...form, accountNumber, accountHolder: form.accountHolder.trim() });
      setData(next);
      setForm(formFrom(next));
      setNotice('Đã lưu tài khoản nhận tiền.');
    } catch (caught) {
      setFormError(describeError(caught, 'Không lưu được tài khoản.'));
    } finally {
      setSaving(false);
    }
  }

  async function sendRequest() {
    setError('');
    setNotice('');
    setSending(true);
    try {
      setData(await partnerApi.requestPayout());
      setNotice('Đã gửi yêu cầu nhận tiền. VivuGo sẽ chuyển khoản và báo lại cho bạn.');
    } catch (caught) {
      setError(describeError(caught, 'Không gửi được yêu cầu.'));
    } finally {
      setSending(false);
      setConfirming(false);
    }
  }

  const pending = data?.payouts.find((payout) => payout.status === 'REQUESTED');
  const blocked = !data
    ? ''
    : !data.account
      ? 'Lưu tài khoản ngân hàng trước khi gửi yêu cầu.'
      : pending
        ? `Yêu cầu ${pending.code} đang chờ xử lý.`
        : data.available.net <= 0
          ? 'Chưa có số dư để rút.'
          : '';

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Chi trả"
        title="Doanh thu & rút tiền"
        subtitle={
          data
            ? `VivuGo thu tiền của khách, giữ ${data.commissionPercent}% hoa hồng và chuyển phần còn lại cho bạn qua ngân hàng.`
            : 'Số dư, tài khoản nhận tiền và yêu cầu chi trả.'
        }
        icon={<Wallet size={26} weight="duotone" />}
        actions={
          <button type="button" className="btn-secondary" onClick={() => void load()}>
            <ArrowClockwise size={16} /> Tải lại
          </button>
        }
      />

      {data?.demo && (
        <div role="note" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-800">
          Thanh toán demo: số tiền dưới đây là tiền thử, không có chuyển khoản thật.
        </div>
      )}
      {notice && (
        <div role="status" className="alert alert-ok">
          <span className="flex-1">{notice}</span>
          <button type="button" className="text-xs font-bold" onClick={() => setNotice('')}>Đóng</button>
        </div>
      )}
      {error && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}

      {loading && !data ? (
        <div className="space-y-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-28" />)}</div>
      ) : !data ? null : (
        <>
          <div className="grid gap-4 md:grid-cols-3">
            <StatCard
              label="Có thể rút"
              value={formatVnd(data.available.net)}
              icon={<Wallet size={20} weight="duotone" />}
              hint={`${data.available.count} đơn · khách trả ${formatVnd(data.available.gross)} · hoa hồng ${formatVnd(data.available.commission)}`}
            />
            <StatCard
              label="Chờ khách trả phòng"
              value={formatVnd(data.waiting.net)}
              tone="amber"
              icon={<HourglassMedium size={20} weight="duotone" />}
              hint={`${data.waiting.count} đơn, rút được sau ngày trả phòng`}
            />
            <StatCard
              label="Đã nhận"
              value={formatVnd(data.paidTotal)}
              tone="green"
              icon={<CheckCircle size={20} weight="duotone" />}
              hint="Tổng tiền VivuGo đã chuyển cho bạn"
            />
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button type="button" className="btn-primary" disabled={Boolean(blocked)} onClick={() => setConfirming(true)}>
              <PaperPlaneTilt size={16} weight="bold" /> Gửi yêu cầu nhận tiền
            </button>
            {blocked && <p className="text-sm text-vivugo-neutral-500">{blocked}</p>}
          </div>

          <div className="grid gap-6 xl:grid-cols-2">
            <Panel title="Tài khoản nhận tiền" subtitle="Tiền được chuyển vào đúng tài khoản này." icon={<Bank size={20} weight="duotone" />}>
              <div className="space-y-4">
                <label className="block text-sm font-semibold text-vivugo-neutral-700">
                  Ngân hàng
                  <select className="input-field mt-1 w-full" value={form.bankBin} onChange={(e) => setForm({ ...form, bankBin: e.target.value })}>
                    <option value="">Chọn ngân hàng…</option>
                    {data.banks.map((bank) => <option key={bank.bin} value={bank.bin}>{bank.name}</option>)}
                  </select>
                </label>
                <label className="block text-sm font-semibold text-vivugo-neutral-700">
                  Số tài khoản
                  <input className="input-field mt-1 w-full" inputMode="numeric" maxLength={24} value={form.accountNumber} onChange={(e) => setForm({ ...form, accountNumber: e.target.value })} />
                </label>
                <label className="block text-sm font-semibold text-vivugo-neutral-700">
                  Tên chủ tài khoản
                  <input className="input-field mt-1 w-full uppercase" maxLength={60} value={form.accountHolder} onChange={(e) => setForm({ ...form, accountHolder: e.target.value })} />
                </label>
                <div className="text-sm font-semibold text-vivugo-neutral-700">
                  Ảnh mã QR nhận tiền (không bắt buộc)
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    disabled={uploading}
                    onChange={(e) => void uploadQr(e.target.files?.[0])}
                    className="mt-1 block w-full text-sm font-normal text-vivugo-neutral-600 file:mr-3 file:rounded-lg file:border-0 file:bg-vivugo-teal-50 file:px-3 file:py-2 file:font-semibold file:text-vivugo-teal-700"
                  />
                  {uploading && <p className="mt-2 flex items-center gap-2 text-xs font-normal"><Spinner /> Đang tải ảnh…</p>}
                  {form.qrImageUrl && (
                    <div className="mt-3 flex items-start gap-3">
                      <img src={form.qrImageUrl} alt="Mã QR nhận tiền" className="h-36 w-36 rounded-xl border border-vivugo-neutral-200 object-contain" />
                      <button type="button" className="text-xs font-bold text-red-700" onClick={() => setForm({ ...form, qrImageUrl: '' })}>Bỏ ảnh</button>
                    </div>
                  )}
                </div>
                {formError && <p role="alert" className="text-sm font-semibold text-red-700">{formError}</p>}
                <button type="button" className="btn-primary" disabled={saving || uploading} onClick={() => void saveAccount()}>
                  {saving ? <Spinner /> : null} Lưu tài khoản
                </button>
              </div>
            </Panel>

            <Panel title="Đơn đang được tính" subtitle="Các đơn đã thanh toán, chưa nằm trong yêu cầu nào." icon={<Wallet size={20} weight="duotone" />}>
              {data.bookings.length === 0 ? (
                <p className="text-sm text-vivugo-neutral-500">Chưa có đơn nào.</p>
              ) : (
                <ul className="max-h-96 divide-y divide-vivugo-neutral-100 overflow-y-auto">
                  {data.bookings.map((booking) => (
                    <li key={booking.bookingCode} className="flex items-start justify-between gap-3 py-3 text-sm">
                      <div className="min-w-0">
                        <p className="truncate font-bold text-vivugo-neutral-900">{booking.accommodation}</p>
                        <p className="break-words text-xs text-vivugo-neutral-500">{booking.bookingCode} · trả phòng {day(booking.checkOutDate)}</p>
                      </div>
                      <div className="shrink-0 text-right tabular-nums">
                        <p className="font-extrabold text-vivugo-neutral-900">{formatVnd(booking.net)}</p>
                        <p className="text-xs text-vivugo-neutral-500">{formatVnd(booking.gross)} − {formatVnd(booking.commission)}</p>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
          </div>

          <Panel title="Lịch sử yêu cầu">
            {data.payouts.length === 0 ? (
              <EmptyState icon={<Wallet size={28} weight="duotone" />} title="Chưa có yêu cầu nào" text="Khi có số dư, bấm “Gửi yêu cầu nhận tiền” để VivuGo chuyển khoản cho bạn." />
            ) : (
              <ul className="divide-y divide-vivugo-neutral-100">
                {data.payouts.map((payout) => (
                  <li key={payout.id} className="flex flex-wrap items-start justify-between gap-3 py-4 text-sm">
                    <div className="min-w-0">
                      <p className="font-bold text-vivugo-neutral-900">
                        {payout.code} · {formatVnd(payout.net)}
                        {payout.isDemo && <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-bold text-amber-800">Demo</span>}
                      </p>
                      <p className="mt-1 text-xs text-vivugo-neutral-500">
                        Gửi {day(payout.requestedAt)} · {payout.bankName} · {payout.accountNumber} · hoa hồng {payout.commissionPercent}% ({formatVnd(payout.commission)})
                      </p>
                      {payout.transferRef && <p className="mt-1 break-words text-xs text-vivugo-neutral-500">Mã giao dịch: {payout.transferRef}</p>}
                      {payout.note && <p className="mt-1 text-xs text-red-700">Lý do: {payout.note}</p>}
                    </div>
                    <span className={`shrink-0 rounded-full px-3 py-1 text-xs font-bold ${STATUS[payout.status].tone}`}>{STATUS[payout.status].label}</span>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </>
      )}

      {confirming && data?.account && (
        <Modal
          title="Gửi yêu cầu nhận tiền"
          onClose={() => setConfirming(false)}
          footer={
            <>
              <button type="button" className="btn-secondary" onClick={() => setConfirming(false)}>Hủy</button>
              <button type="button" className="btn-primary" disabled={sending} onClick={() => void sendRequest()}>
                {sending ? <Spinner /> : null} Gửi yêu cầu
              </button>
            </>
          }
        >
          <dl className="space-y-2 text-sm">
            {[
              ['Khách đã trả', formatVnd(data.available.gross)],
              [`Hoa hồng VivuGo (${data.commissionPercent}%)`, `−${formatVnd(data.available.commission)}`],
              ['Bạn nhận', formatVnd(data.available.net)],
              ['Vào tài khoản', `${data.account.bankName} · ${data.account.accountNumber}`],
              ['Chủ tài khoản', data.account.accountHolder],
            ].map(([label, value]) => (
              <div key={label} className="flex justify-between gap-4">
                <dt className="text-vivugo-neutral-500">{label}</dt>
                <dd className="text-right font-bold text-vivugo-neutral-900">{value}</dd>
              </div>
            ))}
          </dl>
        </Modal>
      )}
    </div>
  );
}
