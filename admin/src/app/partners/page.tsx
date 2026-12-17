'use client';

/**
 * Đối tác — applications from the web "Trở thành đối tác" form and existing partners.
 * Approve grants the PARTNER role; suspend revokes it and pauses the partner's live listings.
 */

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { ArrowRight, Buildings, CheckCircle, Clock, EnvelopeSimple, Handshake, MagnifyingGlass, Phone, Prohibit, X } from '@phosphor-icons/react';
import { ApiError, apiClient, isAuthRequiredError } from '@/lib/api-client';
import { EmptyState, Skeleton, StatCard, timeAgo } from '@/components/ui/admin-ui';

type Partner = {
  id: string;
  businessName: string;
  businessType: string | null;
  legalName: string | null;
  taxCode: string | null;
  contactEmail: string | null;
  contactPhone: string | null;
  city: string | null;
  address: string | null;
  website: string | null;
  applicationNote: string | null;
  status: 'PENDING' | 'ACTIVE' | 'REJECTED' | 'SUSPENDED';
  submittedAt: string | null;
  decisionReason: string | null;
  decidedAt: string | null;
  createdAt: string;
  user: { email: string | null; displayName: string | null; avatarUrl: string | null } | null;
  listings: number;
  claims: number;
  isDemo: boolean;
};

const STATUS: Record<Partner['status'], { text: string; badge: string }> = {
  PENDING: { text: 'Chờ duyệt', badge: 'badge-amber' },
  ACTIVE: { text: 'Đang hoạt động', badge: 'badge-green' },
  REJECTED: { text: 'Đã từ chối', badge: 'badge-red' },
  SUSPENDED: { text: 'Tạm ngưng', badge: 'badge-slate' },
};

const TYPE: Record<string, string> = {
  HOTEL: 'Khách sạn', HOMESTAY: 'Homestay', VILLA: 'Villa', RESORT: 'Resort', HOSTEL: 'Hostel',
  APARTMENT: 'Căn hộ', GUESTHOUSE: 'Nhà nghỉ', RESTAURANT: 'Nhà hàng', OTHER: 'Khác',
};

function describe(caught: unknown, fallback: string) {
  if (caught instanceof ApiError) {
    if (isAuthRequiredError(caught)) return 'Tài khoản chưa có quyền duyệt đối tác.';
    return caught.message || fallback;
  }
  return fallback;
}

export default function PartnersPage() {
  const [status, setStatus] = useState<Partner['status'] | ''>('PENDING');
  const [q, setQ] = useState('');
  const [query, setQuery] = useState('');
  const [data, setData] = useState<{ data: Partner[]; counts: Record<string, number> } | null>(null);
  const [selected, setSelected] = useState<Partner | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    try {
      const res = await apiClient.get<{ data: { data: Partner[]; counts: Record<string, number> } }>('/admin/partners', { params: { status: status || undefined, q: query || undefined } });
      setData(res.data);
      setError('');
    } catch (caught) {
      setData({ data: [], counts: {} });
      setError(describe(caught, 'Không tải được danh sách đối tác.'));
    }
  }, [status, query]);

  useEffect(() => {
    void load();
  }, [load]);

  const decide = async (action: 'approve' | 'reject' | 'suspend' | 'reinstate') => {
    if (!selected) return;
    setBusy(true);
    setError('');
    try {
      await apiClient.post(`/admin/partners/${selected.id}/${action}`, { reason: reason.trim() || undefined });
      setNotice(
        action === 'approve' ? `Đã duyệt ${selected.businessName} — tài khoản được cấp vai trò Đối tác.` :
        action === 'reject' ? 'Đã từ chối đơn đăng ký.' :
        action === 'suspend' ? 'Đã tạm ngưng đối tác và các cơ sở đang mở bán.' : 'Đã khôi phục đối tác.'
      );
      setSelected(null);
      setReason('');
      await load();
    } catch (caught) {
      setError(describe(caught, 'Thao tác thất bại.'));
    } finally {
      setBusy(false);
    }
  };

  const counts = data?.counts ?? {};
  const list = data?.data ?? [];

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="page-title">Quản lý đối tác</h1>
          <p className="page-subtitle">Duyệt đơn đăng ký từ web, cấp hoặc thu hồi quyền đối tác.</p>
        </div>
        <Link href="/claims" className="btn-secondary">Hồ sơ nhận quản lý cơ sở <ArrowRight size={14} /></Link>
      </header>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Chờ duyệt" value={data ? (counts.PENDING ?? 0) : '—'} icon={<Clock size={18} weight="fill" />} tone="amber" onClick={() => setStatus('PENDING')} active={status === 'PENDING'} />
        <StatCard label="Đang hoạt động" value={data ? (counts.ACTIVE ?? 0) : '—'} icon={<CheckCircle size={18} weight="fill" />} tone="green" onClick={() => setStatus('ACTIVE')} active={status === 'ACTIVE'} />
        <StatCard label="Đã từ chối" value={data ? (counts.REJECTED ?? 0) : '—'} icon={<X size={18} weight="bold" />} tone="red" onClick={() => setStatus('REJECTED')} active={status === 'REJECTED'} />
        <StatCard label="Tạm ngưng" value={data ? (counts.SUSPENDED ?? 0) : '—'} icon={<Prohibit size={18} weight="bold" />} tone="slate" onClick={() => setStatus('SUSPENDED')} active={status === 'SUSPENDED'} />
      </div>

      <section className="card flex flex-wrap items-center gap-3 p-4">
        <div className="seg">
          <button type="button" className="seg-item" aria-pressed={status === ''} onClick={() => setStatus('')}>Tất cả</button>
          {(Object.keys(STATUS) as Partner['status'][]).map((s) => (
            <button key={s} type="button" className="seg-item" aria-pressed={status === s} onClick={() => setStatus(s)}>{STATUS[s].text}</button>
          ))}
        </div>
        <form className="relative min-w-0 flex-1 sm:min-w-[240px]" onSubmit={(e) => { e.preventDefault(); setQuery(q.trim()); }}>
          <MagnifyingGlass size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-vivugo-neutral-400" />
          <input className="input-field pl-10" placeholder="Tìm theo tên, email, số điện thoại… (Enter)" value={q} onChange={(e) => setQ(e.target.value)} />
        </form>
      </section>

      {notice && <div className="alert alert-ok">{notice}</div>}
      {error && !selected && <div className="alert alert-error">{error}</div>}

      {!data ? (
        <Skeleton className="h-72" />
      ) : list.length === 0 ? (
        <EmptyState icon={<Handshake size={26} weight="duotone" />} title="Không có đối tác nào ở trạng thái này" text="Đơn đăng ký mới từ trang “Trở thành đối tác” trên web sẽ xuất hiện ở đây." />
      ) : (
        <div className="card overflow-x-auto">
          <table className="table-admin min-w-[900px]">
            <thead>
              <tr>
                <th>Đối tác</th>
                <th>Loại hình</th>
                <th>Liên hệ</th>
                <th>Cơ sở</th>
                <th>Trạng thái</th>
                <th>Gửi lúc</th>
                <th className="text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {list.map((p) => (
                <tr key={p.id}>
                  <td>
                    <div className="flex items-center gap-3">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-vivugo-purple-50 text-vivugo-purple-600"><Buildings size={20} weight="duotone" /></span>
                      <div className="min-w-0">
                        <p className="truncate font-bold text-vivugo-neutral-900">{p.businessName} {p.isDemo && <span className="badge badge-slate ml-1">Dữ liệu mẫu</span>}</p>
                        <p className="truncate text-xs text-vivugo-neutral-500">{p.user?.displayName || '—'} · {p.city || 'chưa rõ'}</p>
                      </div>
                    </div>
                  </td>
                  <td><span className="badge badge-sky">{TYPE[p.businessType ?? ''] ?? 'Chưa rõ'}</span></td>
                  <td className="text-xs">
                    <p>{p.contactPhone || '—'}</p>
                    <p className="text-vivugo-neutral-400">{p.contactEmail || p.user?.email || ''}</p>
                  </td>
                  <td className="text-xs">{p.listings} cơ sở{p.claims ? ` · ${p.claims} hồ sơ` : ''}</td>
                  <td><span className={`badge badge-dot ${STATUS[p.status]?.badge ?? 'badge-slate'}`}>{STATUS[p.status]?.text ?? p.status}</span></td>
                  <td className="text-xs text-vivugo-neutral-500">{p.submittedAt ? timeAgo(p.submittedAt) : timeAgo(p.createdAt)}</td>
                  <td className="text-right"><button type="button" className="btn-secondary text-xs" onClick={() => { setSelected(p); setReason(''); setError(''); }}>Xem & duyệt</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {selected && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/50 backdrop-blur-sm" role="dialog" aria-modal="true" onClick={() => setSelected(null)}>
          <aside className="h-full w-full max-w-xl overflow-y-auto bg-white p-7 shadow-2xl animate-fade-up" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className={`badge badge-dot ${STATUS[selected.status].badge}`}>{STATUS[selected.status].text}</span>
                <h2 className="mt-2 text-2xl font-extrabold text-vivugo-neutral-900">{selected.businessName}</h2>
                <p className="text-sm text-vivugo-neutral-500">{TYPE[selected.businessType ?? ''] ?? 'Chưa rõ loại hình'}{selected.city ? ` · ${selected.city}` : ''}</p>
              </div>
              <button type="button" className="btn-icon" onClick={() => setSelected(null)} aria-label="Đóng"><X size={16} /></button>
            </div>

            {error && <div className="alert alert-error mt-4" role="alert">{error}</div>}

            <dl className="mt-6 grid gap-4 rounded-2xl bg-vivugo-neutral-50 p-5 text-sm sm:grid-cols-2">
              {[
                ['Người đăng ký', `${selected.user?.displayName ?? '—'}`],
                ['Email tài khoản', selected.user?.email ?? '—'],
                ['Tên pháp lý', selected.legalName ?? '—'],
                ['Mã số thuế', selected.taxCode ?? '—'],
                ['Địa chỉ', selected.address ?? '—'],
                ['Website', selected.website ?? '—'],
              ].map(([k, v]) => (
                <div key={k}>
                  <dt className="label">{k}</dt>
                  <dd className="mt-1 break-words font-semibold text-vivugo-neutral-800">{v}</dd>
                </div>
              ))}
              <div className="flex items-center gap-2 sm:col-span-2">
                {selected.contactPhone && <a className="btn-secondary text-xs" href={`tel:${selected.contactPhone}`}><Phone size={14} /> {selected.contactPhone}</a>}
                {(selected.contactEmail || selected.user?.email) && <a className="btn-secondary text-xs" href={`mailto:${selected.contactEmail || selected.user?.email}`}><EnvelopeSimple size={14} /> Gửi email</a>}
              </div>
            </dl>

            {selected.applicationNote && (
              <div className="mt-5">
                <p className="label mb-2">Giới thiệu từ đối tác</p>
                <p className="whitespace-pre-wrap rounded-2xl border border-vivugo-neutral-200 p-4 text-sm text-vivugo-neutral-700">{selected.applicationNote}</p>
              </div>
            )}
            {selected.decisionReason && (
              <p className="alert alert-warn mt-5">Quyết định trước: {selected.decisionReason}{selected.decidedAt ? ` (${new Date(selected.decidedAt).toLocaleString('vi-VN')})` : ''}</p>
            )}

            <div className="mt-6 rounded-2xl border border-vivugo-neutral-200 p-5">
              <p className="text-sm font-bold text-vivugo-neutral-800">Quyết định</p>
              <p className="mb-3 text-xs text-vivugo-neutral-500">Duyệt sẽ cấp vai trò Đối tác để tài khoản vào được cổng đối tác. Từ chối/tạm ngưng cần ghi lý do — đối tác sẽ thấy lý do này.</p>
              <textarea className="input-field min-h-[90px]" placeholder="Lý do (bắt buộc khi từ chối hoặc tạm ngưng)" value={reason} onChange={(e) => setReason(e.target.value)} />
              <div className="mt-4 flex flex-wrap justify-end gap-2">
                {(selected.status === 'PENDING' || selected.status === 'REJECTED') && (
                  <button type="button" className="btn-primary" disabled={busy} onClick={() => void decide('approve')}><CheckCircle size={16} weight="fill" /> Duyệt đối tác</button>
                )}
                {selected.status === 'PENDING' && <button type="button" className="btn-secondary" disabled={busy} onClick={() => void decide('reject')}>Từ chối</button>}
                {selected.status === 'ACTIVE' && <button type="button" className="btn-danger" disabled={busy} onClick={() => void decide('suspend')}><Prohibit size={16} /> Tạm ngưng</button>}
                {selected.status === 'SUSPENDED' && <button type="button" className="btn-primary" disabled={busy} onClick={() => void decide('reinstate')}>Khôi phục</button>}
              </div>
            </div>
            {selected.listings > 0 && (
              <Link href={`/listings?q=${encodeURIComponent(selected.businessName)}`} className="mt-4 inline-flex items-center gap-1 text-sm font-bold text-vivugo-sky-600">
                Xem {selected.listings} cơ sở của đối tác <ArrowRight size={14} />
              </Link>
            )}
          </aside>
        </div>
      )}
    </div>
  );
}
