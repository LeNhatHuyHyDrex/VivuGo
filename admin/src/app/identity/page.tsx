'use client';

/**
 * VivuGo Admin — Users & roles (AC-IDENTITY).
 *
 * The backend RBAC hierarchy is the security boundary:
 *   - OWNER may manage USER, PARTNER, ADMIN and OWNER.
 *   - ADMIN may manage only USER and PARTNER.
 *   - Only OWNER may suspend or reactivate accounts.
 * No hard deletion — removing an admin revokes the ADMIN/OWNER assignment (DECISIONS D-018).
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowClockwise, Crown, Handshake, LockKey, LockKeyOpen, MagnifyingGlass, Key, SignOut, ShieldCheck, UserCircle, UsersThree, X } from '@phosphor-icons/react';
import { ApiError, apiClient, isAuthRequiredError } from '@/lib/api-client';
import { useSession } from '@/lib/session';
import { EmptyState, PageHeader, Skeleton, StatCard, timeAgo } from '@/components/ui/admin-ui';

type AssignableRole = 'USER' | 'PARTNER' | 'ADMIN' | 'OWNER';

interface IdentityUser {
  id: string;
  email: string | null;
  displayName: string | null;
  avatarUrl: string | null;
  status: string;
  primaryRole: string | null;
  createdAt: string;
  lastLoginAt: string | null;
  roles: Array<{ role: string; grantedAt: string; grantedBy: string | null }>;
}

type Action = { type: 'grant'; role: AssignableRole } | { type: 'revoke'; role: AssignableRole } | { type: 'status'; status: 'ACTIVE' | 'SUSPENDED' };

const ROLE: Record<string, { label: string; badge: string; desc: string }> = {
  OWNER: { label: 'Chủ hệ thống', badge: 'badge-violet', desc: 'Toàn quyền, kể cả Trung tâm AI, cấp/thu quyền quản trị và khoá tài khoản.' },
  ADMIN: { label: 'Quản trị viên', badge: 'badge-sky', desc: 'Duyệt đối tác, cơ sở, cộng đồng, ảnh; sửa nội dung website. Không vào được Trung tâm AI.' },
  PARTNER: { label: 'Đối tác', badge: 'badge-amber', desc: 'Dùng cổng đối tác: đăng cơ sở, quản lý phòng, giá, xem đơn đặt phòng của mình.' },
  USER: { label: 'Người dùng', badge: 'badge-slate', desc: 'Du khách: lên lịch trình, đặt phòng, chia sẻ chuyến đi, đánh giá.' },
};
const ORDER: AssignableRole[] = ['OWNER', 'ADMIN', 'PARTNER', 'USER'];

function describe(caught: unknown, fallback: string) {
  if (caught instanceof ApiError) {
    if (caught.status === 401) return 'Phiên đã hết hạn. Hãy đăng nhập lại.';
    if (isAuthRequiredError(caught)) return 'Tài khoản của bạn không đủ quyền cho thao tác này.';
    return caught.message || fallback;
  }
  return fallback;
}

function Avatar({ user, size = 'h-10 w-10 text-sm' }: { user: IdentityUser; size?: string }) {
  const letter = (user.displayName || user.email || '?').trim()[0]?.toUpperCase();
  return user.avatarUrl ? (
    <img src={user.avatarUrl} alt="" referrerPolicy="no-referrer" className={`${size} shrink-0 rounded-xl object-cover`} />
  ) : (
    <span className={`${size} flex shrink-0 items-center justify-center rounded-xl font-black text-white`} style={{ backgroundImage: 'linear-gradient(135deg,#8B5CF6,#6D28D9)' }}>{letter}</span>
  );
}

interface UserDetail extends IdentityUser {
  phone: string | null;
  _count?: { trips: number; bookings: number; reviews: number };
  auth: { available: boolean; providers: string[]; hasPassword: boolean; emailVerified?: boolean; lastSignInTime?: string | null };
}

const PROVIDER_LABEL: Record<string, string> = { password: 'Email & mật khẩu', 'google.com': 'Google', phone: 'Số điện thoại', 'facebook.com': 'Facebook' };

const topRole = (u: IdentityUser) => ORDER.find((r) => u.roles.some((a) => a.role === r)) ?? 'USER';

export default function IdentityPage() {
  const { profile } = useSession();
  const isOwner = Boolean(profile?.roles?.includes('OWNER'));
  const [users, setUsers] = useState<IdentityUser[] | null>(null);
  const [assignable, setAssignable] = useState<AssignableRole[]>([]);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [draft, setDraft] = useState('');
  const [roleFilter, setRoleFilter] = useState<'ALL' | AssignableRole | 'SUSPENDED'>('ALL');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [pending, setPending] = useState<Action | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [detail, setDetail] = useState<UserDetail | null>(null);
  const [form, setForm] = useState({ displayName: '', phone: '', avatarUrl: '' });
  const [newPassword, setNewPassword] = useState('');
  const [resetLink, setResetLink] = useState('');
  const [busy, setBusy] = useState('');
  const [panelMsg, setPanelMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const load = useCallback(async (q?: string) => {
    setError('');
    try {
      const [rolesRes, usersRes] = await Promise.all([
        apiClient.get<{ data: { roles: AssignableRole[] } }>('/admin/identity/roles'),
        apiClient.get<{ data: IdentityUser[] }>('/admin/identity/users', { params: { q: q || undefined } }),
      ]);
      setAssignable(rolesRes.data.roles ?? []);
      setUsers(Array.isArray(usersRes.data) ? usersRes.data : []);
    } catch (caught) {
      setUsers([]);
      setError(describe(caught, 'Không tải được danh sách người dùng.'));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const loadDetail = useCallback(async (id: string) => {
    try {
      const res = await apiClient.get<{ data: UserDetail }>(`/admin/identity/users/${id}`);
      setDetail(res.data);
      setForm({ displayName: res.data.displayName ?? '', phone: res.data.phone ?? '', avatarUrl: res.data.avatarUrl ?? '' });
    } catch (caught) {
      setPanelMsg({ ok: false, text: describe(caught, 'Không tải được chi tiết tài khoản.') });
    }
  }, []);

  useEffect(() => {
    setDetail(null);
    setNewPassword('');
    setResetLink('');
    setPanelMsg(null);
    if (selectedId) void loadDetail(selectedId);
  }, [selectedId, loadDetail]);

  async function runAccountAction(key: string, fn: () => Promise<string>) {
    setBusy(key);
    setPanelMsg(null);
    try {
      setPanelMsg({ ok: true, text: await fn() });
    } catch (caught) {
      setPanelMsg({ ok: false, text: describe(caught, 'Thao tác thất bại.') });
    } finally {
      setBusy('');
    }
  }

  const all = users ?? [];
  const counts = useMemo(
    () => ({
      total: all.length,
      admins: all.filter((u) => u.roles.some((r) => r.role === 'ADMIN' || r.role === 'OWNER')).length,
      partners: all.filter((u) => u.roles.some((r) => r.role === 'PARTNER')).length,
      suspended: all.filter((u) => u.status === 'SUSPENDED').length,
    }),
    [all]
  );
  const visible = all.filter((u) => (roleFilter === 'ALL' ? true : roleFilter === 'SUSPENDED' ? u.status === 'SUSPENDED' : u.roles.some((r) => r.role === roleFilter)));
  const selected = all.find((u) => u.id === selectedId) ?? null;
  const held = new Set(selected?.roles.map((r) => r.role) ?? []);
  const isSelf = selected?.id === profile?.id;

  async function apply() {
    if (!pending || !selected || !confirmed) return;
    setSubmitting(true);
    setError('');
    try {
      const who = selected.email ?? selected.displayName ?? selected.id;
      if (pending.type === 'grant') {
        await apiClient.post(`/admin/identity/users/${selected.id}/roles`, { role: pending.role });
        setNotice(`Đã cấp vai trò ${ROLE[pending.role].label} cho ${who}.`);
      } else if (pending.type === 'revoke') {
        await apiClient.post(`/admin/identity/users/${selected.id}/roles/revoke`, { role: pending.role });
        setNotice(`Đã thu hồi vai trò ${ROLE[pending.role].label} của ${who}.`);
      } else {
        await apiClient.post(`/admin/identity/users/${selected.id}/status`, { status: pending.status });
        setNotice(pending.status === 'SUSPENDED' ? `Đã khoá tài khoản ${who}.` : `Đã mở khoá tài khoản ${who}.`);
      }
      setPending(null);
      await load(draft.trim());
    } catch (caught) {
      setError(describe(caught, 'Thao tác thất bại.'));
    } finally {
      setSubmitting(false);
    }
  }

  const open = (a: Action) => {
    setPending(a);
    setConfirmed(false);
    setError('');
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Người dùng & phân quyền"
        subtitle={isOwner ? 'Bạn là Chủ hệ thống — có thể quản lý mọi vai trò và khoá tài khoản.' : 'Quản trị viên chỉ cấp/thu vai trò Người dùng và Đối tác.'}
        actions={<button type="button" className="btn-secondary" onClick={() => void load(draft.trim())}><ArrowClockwise size={16} /> Tải lại</button>}
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Tài khoản" value={users ? counts.total : '—'} icon={<UsersThree size={18} weight="fill" />} onClick={() => setRoleFilter('ALL')} active={roleFilter === 'ALL'} />
        <StatCard label="Quản trị" value={users ? counts.admins : '—'} icon={<ShieldCheck size={18} weight="fill" />} tone="violet" onClick={() => setRoleFilter('ADMIN')} active={roleFilter === 'ADMIN'} />
        <StatCard label="Đối tác" value={users ? counts.partners : '—'} icon={<Handshake size={18} weight="fill" />} tone="amber" onClick={() => setRoleFilter('PARTNER')} active={roleFilter === 'PARTNER'} />
        <StatCard label="Đã khoá" value={users ? counts.suspended : '—'} icon={<LockKey size={18} weight="fill" />} tone="red" onClick={() => setRoleFilter('SUSPENDED')} active={roleFilter === 'SUSPENDED'} />
      </div>

      <section className="card flex flex-wrap items-center gap-3 p-4">
        <div className="seg">
          {(['ALL', 'OWNER', 'ADMIN', 'PARTNER', 'USER', 'SUSPENDED'] as const).map((r) => (
            <button key={r} type="button" className="seg-item" aria-pressed={roleFilter === r} onClick={() => setRoleFilter(r)}>
              {r === 'ALL' ? 'Tất cả' : r === 'SUSPENDED' ? 'Đã khoá' : ROLE[r].label}
            </button>
          ))}
        </div>
        <form className="relative min-w-0 flex-1 sm:min-w-[240px]" onSubmit={(e) => { e.preventDefault(); void load(draft.trim()); }}>
          <MagnifyingGlass size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-vivugo-neutral-400" />
          <input className="input-field pl-10" placeholder="Tìm theo email hoặc tên… (Enter)" value={draft} onChange={(e) => setDraft(e.target.value)} />
        </form>
      </section>

      {notice && <div className="alert alert-ok" role="status">{notice}</div>}
      {error && !pending && <div className="alert alert-error" role="alert">{error}</div>}

      {users === null ? (
        <Skeleton className="h-80" />
      ) : visible.length === 0 ? (
        <EmptyState icon={<UserCircle size={26} weight="duotone" />} title="Không có tài khoản phù hợp" text="Thử bộ lọc hoặc từ khoá khác." />
      ) : (
        <div className="card overflow-x-auto">
          <table className="table-admin min-w-[880px]">
            <thead>
              <tr>
                <th>Tài khoản</th>
                <th>Vai trò</th>
                <th>Trạng thái</th>
                <th>Đăng nhập gần nhất</th>
                <th>Tham gia</th>
                <th className="text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((u) => (
                <tr key={u.id}>
                  <td>
                    <div className="flex items-center gap-3">
                      <Avatar user={u} />
                      <div className="min-w-0">
                        <p className="truncate font-bold text-vivugo-neutral-900">{u.displayName || '—'} {u.id === profile?.id && <span className="badge badge-slate ml-1">Bạn</span>}</p>
                        <p className="truncate text-xs text-vivugo-neutral-500">{u.email}</p>
                      </div>
                    </div>
                  </td>
                  <td>
                    <div className="flex flex-wrap gap-1">
                      {ORDER.filter((r) => u.roles.some((a) => a.role === r)).map((r) => <span key={r} className={`badge ${ROLE[r].badge}`}>{ROLE[r].label}</span>)}
                    </div>
                  </td>
                  <td><span className={`badge badge-dot ${u.status === 'SUSPENDED' ? 'badge-red' : 'badge-green'}`}>{u.status === 'SUSPENDED' ? 'Đã khoá' : 'Hoạt động'}</span></td>
                  <td className="text-xs text-vivugo-neutral-500">{u.lastLoginAt ? timeAgo(u.lastLoginAt) : 'Chưa đăng nhập'}</td>
                  <td className="text-xs text-vivugo-neutral-500">{new Date(u.createdAt).toLocaleDateString('vi-VN')}</td>
                  <td className="text-right"><button type="button" className="btn-secondary whitespace-nowrap text-xs" onClick={() => { setSelectedId(u.id); setNotice(''); }}>Phân quyền</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {selected && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/50 backdrop-blur-sm" role="dialog" aria-modal="true" onClick={() => setSelectedId(null)}>
          <aside className="h-full w-full max-w-xl overflow-y-auto bg-white shadow-2xl animate-fade-up" onClick={(e) => e.stopPropagation()}>
            <div className="sticky top-0 z-10 flex items-start justify-between gap-3 border-b border-vivugo-neutral-100 bg-white/95 p-6 backdrop-blur">
              <div className="flex min-w-0 items-center gap-4">
                <Avatar user={selected} size="h-14 w-14 text-xl" />
                <div className="min-w-0">
                  <h2 className="truncate text-xl font-extrabold text-vivugo-neutral-900">{selected.displayName || selected.email}</h2>
                  <p className="truncate text-sm text-vivugo-neutral-500">{selected.email}</p>
                  <span className={`badge badge-dot mt-1 ${selected.status === 'SUSPENDED' ? 'badge-red' : 'badge-green'}`}>{selected.status === 'SUSPENDED' ? 'Đã khoá' : 'Hoạt động'}</span>
                </div>
              </div>
              <button type="button" className="btn-icon" onClick={() => setSelectedId(null)} aria-label="Đóng"><X size={16} /></button>
            </div>

            <div className="space-y-6 p-6">
              <section>
                <p className="label mb-3">Vai trò</p>
                <ul className="space-y-2">
                  {ORDER.map((r) => {
                    const has = held.has(r);
                    const manageable = assignable.includes(r);
                    const lockSelf = isSelf && (r === 'OWNER' || r === 'ADMIN') && has;
                    return (
                      <li key={r} className={`flex items-start gap-3 rounded-2xl border p-4 ${has ? 'border-vivugo-purple-200 bg-vivugo-purple-50/40' : 'border-vivugo-neutral-200'}`}>
                        <span className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${has ? 'bg-vivugo-purple-600 text-white' : 'bg-vivugo-neutral-100 text-vivugo-neutral-400'}`}>
                          {r === 'OWNER' ? <Crown size={16} weight="fill" /> : r === 'ADMIN' ? <ShieldCheck size={16} weight="fill" /> : r === 'PARTNER' ? <Handshake size={16} weight="fill" /> : <UserCircle size={16} weight="fill" />}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="font-bold text-vivugo-neutral-900">{ROLE[r].label}</p>
                          <p className="text-xs leading-5 text-vivugo-neutral-500">{ROLE[r].desc}</p>
                        </div>
                        {manageable && !lockSelf ? (
                          has ? (
                            <button type="button" className="btn-secondary text-xs hover:!border-vivugo-red-200 hover:!text-vivugo-red-600" onClick={() => open({ type: 'revoke', role: r })}>Thu hồi</button>
                          ) : (
                            <button type="button" className="btn-secondary text-xs" onClick={() => open({ type: 'grant', role: r })}>+ Cấp</button>
                          )
                        ) : (
                          <span className="text-[11px] font-semibold text-vivugo-neutral-400">{lockSelf ? 'Không tự thu hồi' : has ? 'Đang có' : 'Không đủ quyền'}</span>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </section>

              <section className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
                <div className="rounded-2xl bg-vivugo-neutral-50 p-4 dark:bg-white/5"><p className="label">Tham gia</p><p className="mt-1 font-bold">{new Date(selected.createdAt).toLocaleString('vi-VN')}</p></div>
                <div className="rounded-2xl bg-vivugo-neutral-50 p-4 dark:bg-white/5"><p className="label">Đăng nhập gần nhất</p><p className="mt-1 font-bold">{selected.lastLoginAt ? new Date(selected.lastLoginAt).toLocaleString('vi-VN') : '—'}</p></div>
                <div className="rounded-2xl bg-vivugo-neutral-50 p-4 dark:bg-white/5"><p className="label">Hoạt động</p><p className="mt-1 font-bold">{detail?._count ? `${detail._count.trips} chuyến · ${detail._count.bookings} đặt chỗ · ${detail._count.reviews} đánh giá` : '—'}</p></div>
                <div className="rounded-2xl bg-vivugo-neutral-50 p-4 dark:bg-white/5"><p className="label">Đăng nhập bằng</p><p className="mt-1 font-bold">{detail?.auth.available ? (detail.auth.providers.map((x) => PROVIDER_LABEL[x] ?? x).join(', ') || '—') : 'Không rõ'}</p></div>
              </section>

              {panelMsg && <div className={`alert ${panelMsg.ok ? 'alert-ok' : 'alert-error'}`} role="status">{panelMsg.text}</div>}

              <section className="space-y-3 rounded-2xl border border-vivugo-neutral-200 p-4 dark:border-white/10">
                <p className="font-bold text-vivugo-neutral-900 dark:text-white">Thông tin tài khoản</p>
                <div><label className="label" htmlFor="uf-name">Tên hiển thị</label><input id="uf-name" className="input-field" maxLength={80} value={form.displayName} onChange={(e) => setForm({ ...form, displayName: e.target.value })} /></div>
                <div><label className="label" htmlFor="uf-phone">Số điện thoại</label><input id="uf-phone" className="input-field" placeholder="+84901234567" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></div>
                <div><label className="label" htmlFor="uf-avatar">Ảnh đại diện (URL)</label><input id="uf-avatar" className="input-field" placeholder="https://…" value={form.avatarUrl} onChange={(e) => setForm({ ...form, avatarUrl: e.target.value })} /></div>
                <button
                  type="button"
                  className="btn-primary"
                  disabled={!detail || busy === 'save'}
                  onClick={() => void runAccountAction('save', async () => {
                    await apiClient.patch(`/admin/identity/users/${selected.id}`, { displayName: form.displayName, phone: form.phone, avatarUrl: form.avatarUrl });
                    await Promise.all([load(draft.trim()), loadDetail(selected.id)]);
                    return 'Đã lưu thông tin tài khoản.';
                  })}
                >{busy === 'save' ? 'Đang lưu…' : 'Lưu thay đổi'}</button>
              </section>

              <section className="space-y-3 rounded-2xl border border-vivugo-neutral-200 p-4 dark:border-white/10">
                <p className="font-bold text-vivugo-neutral-900 dark:text-white">Mật khẩu & phiên đăng nhập</p>
                {detail && detail.auth.available && !detail.auth.hasPassword ? (
                  <p className="text-xs text-vivugo-neutral-500">Tài khoản này đăng nhập bằng {detail.auth.providers.map((x) => PROVIDER_LABEL[x] ?? x).join(', ') || 'nhà cung cấp ngoài'} nên không có mật khẩu để đặt lại.</p>
                ) : (
                  <>
                    <div className="flex flex-wrap items-center gap-2">
                      <button type="button" className="btn-secondary text-xs" disabled={busy === 'reset'} onClick={() => void runAccountAction('reset', async () => {
                        const res = await apiClient.post<{ data: { link: string; email: string } }>(`/admin/identity/users/${selected.id}/password-reset-link`);
                        setResetLink(res.data.link);
                        return 'Đã tạo liên kết đặt lại mật khẩu. Sao chép và gửi cho người dùng (hệ thống chưa tự gửi email).';
                      })}><Key size={14} /> Tạo liên kết đặt lại mật khẩu</button>
                    </div>
                    {resetLink && (
                      <div className="flex gap-2">
                        <input className="input-field min-w-0 flex-1 text-xs" readOnly value={resetLink} onFocus={(e) => e.currentTarget.select()} />
                        <button type="button" className="btn-secondary shrink-0 text-xs" onClick={() => { void navigator.clipboard?.writeText(resetLink); setPanelMsg({ ok: true, text: 'Đã sao chép liên kết.' }); }}>Sao chép</button>
                      </div>
                    )}
                    {isOwner ? (
                      <div className="flex flex-col gap-2 sm:flex-row">
                        <input type="password" autoComplete="new-password" className="input-field min-w-0 flex-1" placeholder="Mật khẩu mới (tối thiểu 8 ký tự)" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
                        <button type="button" className="btn-primary shrink-0 whitespace-nowrap text-xs" disabled={newPassword.length < 8 || busy === 'pw'} onClick={() => void runAccountAction('pw', async () => {
                          await apiClient.post(`/admin/identity/users/${selected.id}/password`, { password: newPassword });
                          setNewPassword('');
                          return 'Đã đặt mật khẩu mới và đăng xuất mọi thiết bị của tài khoản.';
                        })}>Đặt mật khẩu</button>
                      </div>
                    ) : (
                      <p className="text-xs text-vivugo-neutral-500">Chỉ Chủ hệ thống được đặt mật khẩu trực tiếp.</p>
                    )}
                  </>
                )}
                <button type="button" className="btn-secondary text-xs" disabled={busy === 'revoke'} onClick={() => void runAccountAction('revoke', async () => {
                  await apiClient.post(`/admin/identity/users/${selected.id}/revoke-sessions`);
                  return 'Đã thu hồi mọi phiên đăng nhập của tài khoản.';
                })}><SignOut size={14} /> Thu hồi phiên đăng nhập</button>
              </section>

              {isOwner && !isSelf && (
                <section className="rounded-2xl border border-vivugo-red-100 p-4">
                  <p className="font-bold text-vivugo-neutral-900">{selected.status === 'SUSPENDED' ? 'Mở khoá tài khoản' : 'Khoá tài khoản'}</p>
                  <p className="mt-1 text-xs text-vivugo-neutral-500">Tài khoản bị khoá không đăng nhập được; dữ liệu vẫn được giữ nguyên. Chỉ Chủ hệ thống làm được.</p>
                  {selected.status === 'SUSPENDED' ? (
                    <button type="button" className="btn-primary mt-3" onClick={() => open({ type: 'status', status: 'ACTIVE' })}><LockKeyOpen size={16} /> Mở khoá</button>
                  ) : (
                    <button type="button" className="btn-danger mt-3" onClick={() => open({ type: 'status', status: 'SUSPENDED' })}><LockKey size={16} /> Khoá tài khoản</button>
                  )}
                </section>
              )}
              <p className="font-mono text-[11px] text-vivugo-neutral-400">ID: {selected.id}</p>
            </div>
          </aside>
        </div>
      )}

      {pending && selected && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/60 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl animate-fade-up">
            <h2 className="text-lg font-extrabold text-vivugo-neutral-900">
              {pending.type === 'grant' ? `Cấp vai trò ${ROLE[pending.role].label}?` : pending.type === 'revoke' ? `Thu hồi vai trò ${ROLE[pending.role].label}?` : pending.status === 'SUSPENDED' ? 'Khoá tài khoản này?' : 'Mở khoá tài khoản này?'}
            </h2>
            <p className="mt-1 text-sm text-vivugo-neutral-500">{selected.email ?? selected.id}</p>
            {pending.type === 'grant' && (pending.role === 'OWNER' || pending.role === 'ADMIN') && <p className="alert alert-warn mt-4">Vai trò này truy cập được trang quản trị. Chỉ cấp cho người bạn tin tưởng.</p>}
            {pending.type === 'revoke' && <p className="alert alert-info mt-4">Hồ sơ người dùng vẫn được giữ, chỉ mất quyền của vai trò này.</p>}
            {error && <p className="alert alert-error mt-4">{error}</p>}
            <label className="mt-5 flex items-start gap-3 text-sm text-vivugo-neutral-700">
              <input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} className="mt-0.5 h-4 w-4 accent-[#7C3AED]" />
              Tôi đã kiểm tra đúng tài khoản và hiểu hệ quả.
            </label>
            <div className="mt-6 flex justify-end gap-3">
              <button type="button" className="btn-secondary" disabled={submitting} onClick={() => { setPending(null); setError(''); }}>Huỷ</button>
              <button type="button" disabled={!confirmed || submitting} onClick={() => void apply()} className={pending.type === 'revoke' || (pending.type === 'status' && pending.status === 'SUSPENDED') ? 'btn-danger' : 'btn-violet'}>
                {submitting ? 'Đang xử lý…' : 'Xác nhận'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
