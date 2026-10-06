'use client';

/**
 * VivuGo Admin — Identity & Role Management (AC-IDENTITY)
 *
 * Lists users from GET /v1/admin/identity/users and exposes role grant/revoke
 * and account suspend/reactivate through the backend RBAC hierarchy:
 *   - OWNER may manage USER, PARTNER, ADMIN, and OWNER.
 *   - Normal ADMIN may manage only USER and PARTNER.
 *   - Only OWNER may suspend or reactivate accounts.
 *
 * The backend is the security boundary. UI role checks are convenience only.
 * No hard deletion — "remove admin" means revoking the ADMIN/OWNER assignment
 * and optionally suspending the account (see agent/DECISIONS.md D-018).
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import { ApiError, apiClient, isAuthRequiredError } from '@/lib/api-client';
import { useSession } from '@/lib/session';

/* ------------------------------------------------------------------ types */

type AssignableRole = 'USER' | 'PARTNER' | 'ADMIN' | 'OWNER';
type AccountStatus = 'ACTIVE' | 'SUSPENDED';

interface RoleAssignment {
  role: string;
  grantedAt: string;
  grantedBy: string | null;
}

interface IdentityUser {
  id: string;
  email: string | null;
  displayName: string | null;
  avatarUrl: string | null;
  status: AccountStatus | string;
  primaryRole: string | null;
  createdAt: string;
  lastLoginAt: string | null;
  roles: RoleAssignment[];
}

type ActionKind =
  | { type: 'grant'; role: AssignableRole }
  | { type: 'revoke'; role: AssignableRole }
  | { type: 'status'; status: AccountStatus };

/* --------------------------------------------------------------- helpers */

const ROLE_LABELS: Record<string, string> = {
  USER: 'Người dùng',
  PARTNER: 'Đối tác',
  ADMIN: 'Quản trị viên',
  OWNER: 'Chủ sở hữu',
};

const STATUS_LABELS: Record<string, string> = {
  ACTIVE: 'Hoạt động',
  SUSPENDED: 'Đã khóa',
};

const roleClass: Record<string, string> = {
  USER: 'bg-vivugo-sky-50 text-vivugo-sky-700',
  PARTNER: 'bg-vivugo-gold-50 text-vivugo-gold-700',
  ADMIN: 'bg-vivugo-purple-50 text-vivugo-purple-700',
  OWNER: 'bg-vivugo-teal-50 text-vivugo-teal-700',
};

const statusClass: Record<string, string> = {
  ACTIVE: 'bg-vivugo-mint-50 text-vivugo-mint-700',
  SUSPENDED: 'bg-vivugo-red-50 text-vivugo-red-700',
};

function describeError(caught: unknown, fallback: string): string {
  if (caught instanceof ApiError) {
    if (caught.status === 401) return 'Phiên Admin đã hết hạn. Hãy đăng nhập lại.';
    if (caught.status === 403) return 'Tài khoản chưa đủ quyền thực hiện thao tác này.';
    if (caught.status === 404) return 'Người dùng không tồn tại hoặc đã bị xóa.';
    if (caught.status === 400) return caught.message || 'Yêu cầu không hợp lệ.';
    if (isAuthRequiredError(caught)) return fallback;
    return caught.message || fallback;
  }
  return fallback;
}

function formatDate(iso: string | null): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleString('vi-VN');
}

function initials(user: IdentityUser): string {
  if (user.displayName) return user.displayName.charAt(0).toUpperCase();
  if (user.email) return user.email.charAt(0).toUpperCase();
  return '?';
}

function Icon({ name }: { name: 'users' | 'shield' | 'search' | 'refresh' }) {
  const paths: Record<string, string> = {
    users:
      'M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm13 10v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75',
    shield: 'M12 3 19 6v5c0 4.6-3 8.2-7 10-4-1.8-7-5.4-7-10V6zM9 12l2 2 4-4',
    search: 'M21 21l-4.35-4.35M17 11A6 6 0 1 1 5 11a6 6 0 0 1 12 0Z',
    refresh: 'M1 4v6h6M23 20v-6h-6M20.49 9A9 9 0 0 0 5.64 5.64L1 10m22 4-4.64 4.36A9 9 0 0 1 3.51 15',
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

/* ================================================================ page === */

export default function IdentityPage() {
  const { profile } = useSession();
  const isOwner = useMemo(
    () => Boolean(profile?.roles?.includes('OWNER')),
    [profile]
  );

  const [users, setUsers] = useState<IdentityUser[]>([]);
  const [assignableRoles, setAssignableRoles] = useState<AssignableRole[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [searchQ, setSearchQ] = useState('');
  const [draftQ, setDraftQ] = useState('');
  const [selectedId, setSelectedId] = useState('');

  const [pendingAction, setPendingAction] = useState<ActionKind | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  /* --------------------------------------------------------- data loading */

  const load = useCallback(async (q?: string) => {
    setLoading(true);
    setError('');
    try {
      const [rolesRes, usersRes] = await Promise.all([
        apiClient.get<{ data: { roles: AssignableRole[] } }>('/admin/identity/roles'),
        apiClient.get<{ data: IdentityUser[] }>(
          `/admin/identity/users${q ? `?q=${encodeURIComponent(q)}` : ''}`
        ),
      ]);
      setAssignableRoles(rolesRes.data.roles);
      setUsers(usersRes.data);
      setSelectedId((current) =>
        usersRes.data.some((u) => u.id === current) ? current : (usersRes.data[0]?.id ?? '')
      );
    } catch (caught) {
      setError(describeError(caught, 'Không tải được danh sách người dùng từ backend.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load(searchQ || undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function handleSearch(event: React.FormEvent) {
    event.preventDefault();
    setSearchQ(draftQ);
    void load(draftQ || undefined);
  }

  function handleReload() {
    void load(searchQ || undefined);
  }

  /* ------------------------------------------------------- action dispatch */

  function openAction(action: ActionKind) {
    setPendingAction(action);
    setConfirmed(false);
    setNotice('');
    setError('');
  }

  async function applyAction() {
    if (!pendingAction || !selected || !confirmed) return;
    setSubmitting(true);
    setError('');
    setNotice('');
    try {
      if (pendingAction.type === 'grant') {
        await apiClient.post(`/admin/identity/users/${selected.id}/roles`, {
          role: pendingAction.role,
        });
        setNotice(`Đã cấp vai trò ${ROLE_LABELS[pendingAction.role] ?? pendingAction.role} cho ${selected.email ?? selected.id}.`);
      } else if (pendingAction.type === 'revoke') {
        await apiClient.post(`/admin/identity/users/${selected.id}/roles/revoke`, {
          role: pendingAction.role,
        });
        setNotice(`Đã thu hồi vai trò ${ROLE_LABELS[pendingAction.role] ?? pendingAction.role} khỏi ${selected.email ?? selected.id}.`);
      } else if (pendingAction.type === 'status') {
        await apiClient.post(`/admin/identity/users/${selected.id}/status`, {
          status: pendingAction.status,
        });
        setNotice(
          pendingAction.status === 'SUSPENDED'
            ? `Đã khóa tài khoản ${selected.email ?? selected.id}.`
            : `Đã kích hoạt lại tài khoản ${selected.email ?? selected.id}.`
        );
      }
      setPendingAction(null);
      // Reload to reflect changes
      await load(searchQ || undefined);
    } catch (caught) {
      setError(describeError(caught, 'Thao tác thất bại. Vui lòng thử lại.'));
    } finally {
      setSubmitting(false);
    }
  }

  /* ------------------------------------------------------------- derived */

  const selected = users.find((u) => u.id === selectedId) ?? null;

  const userRoleSet = useMemo(
    () => new Set(selected?.roles.map((r) => r.role) ?? []),
    [selected]
  );

  const grantable = useMemo(
    () => assignableRoles.filter((r) => !userRoleSet.has(r)),
    [assignableRoles, userRoleSet]
  );

  const revokable = useMemo(
    () => assignableRoles.filter((r) => userRoleSet.has(r)),
    [assignableRoles, userRoleSet]
  );

  /* --------------------------------------------------------------- render */

  return (
    <div className="space-y-6">
      {/* Page header */}
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-vivugo-purple-600">
            AC-IDENTITY
          </p>
          <h1 className="mt-2 text-2xl font-bold text-vivugo-neutral-900">
            Quản lý định danh & phân quyền
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-vivugo-neutral-500">
            Cấp/thu hồi vai trò và khóa/mở tài khoản. Backend là nguồn bảo mật duy nhất — UI chỉ
            là giao diện tiện ích.
          </p>
        </div>
        <div className="rounded-xl border border-vivugo-purple-200 bg-vivugo-purple-50 px-4 py-3 text-sm text-vivugo-purple-800">
          <div className="flex items-center gap-2 font-semibold">
            <Icon name="shield" />
            {isOwner ? 'Vai trò: OWNER — toàn quyền' : 'Vai trò: ADMIN — USER/PARTNER'}
          </div>
          <p className="mt-1 text-xs">
            Xóa admin = thu hồi vai trò ADMIN/OWNER, không xóa hồ sơ người dùng.
          </p>
        </div>
      </header>

      {/* Toolbar */}
      <form className="flex flex-wrap gap-3" onSubmit={handleSearch}>
        <div className="relative flex-1 min-w-48">
          <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-vivugo-neutral-400">
            <Icon name="search" />
          </span>
          <input
            type="search"
            placeholder="Tìm theo email hoặc tên…"
            value={draftQ}
            onChange={(e) => setDraftQ(e.target.value)}
            className="input-field pl-10"
            aria-label="Tìm kiếm người dùng"
          />
        </div>
        <button type="submit" className="btn-primary text-sm" disabled={loading}>
          Tìm kiếm
        </button>
        <button
          type="button"
          className="btn-secondary text-sm"
          onClick={handleReload}
          disabled={loading}
        >
          <Icon name="refresh" />
          {loading ? 'Đang tải…' : 'Tải lại'}
        </button>
      </form>

      {/* Notices */}
      {notice && (
        <div
          role="status"
          className="rounded-lg border border-vivugo-mint-200 bg-vivugo-mint-50 px-4 py-3 text-sm text-vivugo-mint-700"
        >
          {notice}
        </div>
      )}
      {error && !pendingAction && (
        <div
          role="alert"
          className="rounded-lg border border-vivugo-red-100 bg-vivugo-red-50 px-4 py-3 text-sm text-vivugo-red-700"
        >
          <p>{error}</p>
          <button type="button" className="btn-secondary mt-3 text-sm" onClick={handleReload}>
            Thử lại
          </button>
        </div>
      )}

      {/* Main layout */}
      {loading && users.length === 0 ? (
        <p role="status" className="text-sm text-vivugo-neutral-500">
          Đang tải danh sách người dùng…
        </p>
      ) : !error && users.length === 0 ? (
        <section className="card p-8 text-center" role="status">
          <Icon name="users" />
          <h2 className="mt-4 text-xl font-semibold text-vivugo-neutral-900">
            Không tìm thấy người dùng
          </h2>
          <p className="mt-2 text-sm text-vivugo-neutral-500">
            Thử từ khóa khác hoặc xóa tìm kiếm.
          </p>
        </section>
      ) : users.length > 0 ? (
        <div className="grid gap-6 xl:grid-cols-[360px_minmax(0,1fr)]">
          {/* User list */}
          <section className="card overflow-hidden" aria-label="Danh sách người dùng">
            <div className="border-b border-vivugo-neutral-200 p-4">
              <div className="flex items-center justify-between">
                <h2 className="font-semibold text-vivugo-neutral-900">Người dùng</h2>
                <span className="rounded-full bg-vivugo-neutral-100 px-2.5 py-1 text-xs font-semibold text-vivugo-neutral-600">
                  {users.length} tài khoản
                </span>
              </div>
            </div>
            <div className="divide-y divide-vivugo-neutral-200 max-h-[70vh] overflow-y-auto">
              {users.map((user) => (
                <button
                  key={user.id}
                  type="button"
                  onClick={() => {
                    setSelectedId(user.id);
                    setNotice('');
                    setPendingAction(null);
                  }}
                  className={`w-full p-4 text-left transition-colors hover:bg-vivugo-neutral-50 ${
                    user.id === selectedId
                      ? 'border-l-4 border-vivugo-teal-700 bg-vivugo-teal-50'
                      : 'border-l-4 border-transparent'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    {user.avatarUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={user.avatarUrl}
                        alt={user.displayName ?? ''}
                        className="h-9 w-9 rounded-full object-cover shrink-0"
                      />
                    ) : (
                      <div className="h-9 w-9 rounded-full bg-vivugo-teal-700 flex items-center justify-center text-white text-sm font-bold shrink-0">
                        {initials(user)}
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-vivugo-neutral-800">
                        {user.displayName ?? user.email ?? user.id}
                      </p>
                      <p className="truncate text-xs text-vivugo-neutral-500">{user.email}</p>
                    </div>
                    <div className="flex flex-col items-end gap-1 shrink-0">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                          statusClass[user.status] ?? 'bg-vivugo-neutral-100 text-vivugo-neutral-500'
                        }`}
                      >
                        {STATUS_LABELS[user.status] ?? user.status}
                      </span>
                      {user.primaryRole && (
                        <span
                          className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                            roleClass[user.primaryRole] ?? 'bg-vivugo-neutral-100 text-vivugo-neutral-600'
                          }`}
                        >
                          {ROLE_LABELS[user.primaryRole] ?? user.primaryRole}
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </section>

          {/* User detail */}
          {selected && (
            <section className="space-y-5" aria-label="Chi tiết người dùng">
              {/* Identity card */}
              <div className="card p-5 sm:p-6">
                <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                  <div className="flex items-center gap-4">
                    {selected.avatarUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={selected.avatarUrl}
                        alt={selected.displayName ?? ''}
                        className="h-14 w-14 rounded-full object-cover shrink-0"
                      />
                    ) : (
                      <div className="h-14 w-14 rounded-full bg-vivugo-teal-700 flex items-center justify-center text-white text-xl font-bold shrink-0">
                        {initials(selected)}
                      </div>
                    )}
                    <div>
                      <h2 className="text-lg font-bold text-vivugo-neutral-900">
                        {selected.displayName ?? '—'}
                      </h2>
                      <p className="text-sm text-vivugo-neutral-500">{selected.email}</p>
                      <p className="mt-1 font-mono text-xs text-vivugo-neutral-400">{selected.id}</p>
                    </div>
                  </div>
                  {/* Status + suspend controls (OWNER only) */}
                  <div className="flex flex-wrap gap-2">
                    <span
                      className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold ${
                        statusClass[selected.status] ?? 'bg-vivugo-neutral-100 text-vivugo-neutral-500'
                      }`}
                    >
                      {STATUS_LABELS[selected.status] ?? selected.status}
                    </span>
                    {isOwner && (
                      selected.status === 'ACTIVE' ? (
                        <button
                          type="button"
                          className="btn-danger text-sm"
                          onClick={() => openAction({ type: 'status', status: 'SUSPENDED' })}
                        >
                          Khóa tài khoản
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="btn-primary text-sm"
                          onClick={() => openAction({ type: 'status', status: 'ACTIVE' })}
                        >
                          Kích hoạt lại
                        </button>
                      )
                    )}
                  </div>
                </div>

                <div className="mt-5 grid grid-cols-2 gap-4 text-sm sm:grid-cols-4">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-vivugo-neutral-400">
                      Tạo lúc
                    </p>
                    <p className="mt-1 text-vivugo-neutral-800">{formatDate(selected.createdAt)}</p>
                  </div>
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-vivugo-neutral-400">
                      Đăng nhập lần cuối
                    </p>
                    <p className="mt-1 text-vivugo-neutral-800">{formatDate(selected.lastLoginAt)}</p>
                  </div>
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-vivugo-neutral-400">
                      Vai trò chính
                    </p>
                    <p className="mt-1 text-vivugo-neutral-800">
                      {selected.primaryRole
                        ? (ROLE_LABELS[selected.primaryRole] ?? selected.primaryRole)
                        : '—'}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-vivugo-neutral-400">
                      Số vai trò
                    </p>
                    <p className="mt-1 text-vivugo-neutral-800">{selected.roles.length}</p>
                  </div>
                </div>
              </div>

              {/* Current role assignments */}
              <div className="card p-5">
                <h3 className="font-semibold text-vivugo-neutral-900">Vai trò hiện tại</h3>
                {selected.roles.length === 0 ? (
                  <p className="mt-4 text-sm text-vivugo-neutral-500">Chưa có vai trò nào.</p>
                ) : (
                  <div className="mt-4 space-y-3">
                    {selected.roles.map((assignment) => (
                      <div
                        key={assignment.role}
                        className="flex items-center justify-between gap-3 rounded-lg border border-vivugo-neutral-200 p-3"
                      >
                        <div>
                          <span
                            className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                              roleClass[assignment.role] ?? 'bg-vivugo-neutral-100 text-vivugo-neutral-600'
                            }`}
                          >
                            {ROLE_LABELS[assignment.role] ?? assignment.role}
                          </span>
                          <p className="mt-1 text-xs text-vivugo-neutral-400">
                            Cấp lúc {formatDate(assignment.grantedAt)}
                            {assignment.grantedBy ? ` bởi ${assignment.grantedBy}` : ''}
                          </p>
                        </div>
                        {revokable.includes(assignment.role as AssignableRole) && (
                          <button
                            type="button"
                            className="btn-danger text-xs px-3 py-1.5 min-h-0"
                            onClick={() =>
                              openAction({ type: 'revoke', role: assignment.role as AssignableRole })
                            }
                          >
                            Thu hồi
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Grant role */}
              {grantable.length > 0 && (
                <div className="card p-5">
                  <h3 className="font-semibold text-vivugo-neutral-900">Cấp vai trò mới</h3>
                  <p className="mt-1 text-sm text-vivugo-neutral-500">
                    {isOwner
                      ? 'OWNER có thể cấp bất kỳ vai trò nào.'
                      : 'Admin thường chỉ cấp USER hoặc PARTNER.'}
                  </p>
                  <div className="mt-4 flex flex-wrap gap-2">
                    {grantable.map((role) => (
                      <button
                        key={role}
                        type="button"
                        className="btn-secondary text-sm"
                        onClick={() => openAction({ type: 'grant', role })}
                      >
                        + {ROLE_LABELS[role] ?? role}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </section>
          )}
        </div>
      ) : null}

      {/* Confirmation dialog */}
      {pendingAction && selected && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-vivugo-neutral-900/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="action-title"
        >
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl">
            <h2 id="action-title" className="text-lg font-bold text-vivugo-neutral-900">
              {pendingAction.type === 'grant'
                ? `Xác nhận cấp vai trò ${ROLE_LABELS[pendingAction.role]}`
                : pendingAction.type === 'revoke'
                  ? `Xác nhận thu hồi vai trò ${ROLE_LABELS[pendingAction.role]}`
                  : pendingAction.status === 'SUSPENDED'
                    ? 'Xác nhận khóa tài khoản'
                    : 'Xác nhận kích hoạt lại'}
            </h2>
            <p className="mt-2 text-sm text-vivugo-neutral-500">
              Tài khoản:{' '}
              <strong className="font-medium text-vivugo-neutral-800">
                {selected.email ?? selected.id}
              </strong>
            </p>

            {pendingAction.type === 'revoke' && (
              <div className="mt-4 rounded-lg bg-vivugo-amber-50 p-3 text-sm text-vivugo-amber-700">
                Thu hồi vai trò không xóa hồ sơ người dùng. Tài khoản vẫn tồn tại với các vai trò
                còn lại. Backend sẽ từ chối nếu đây là vai trò duy nhất.
              </div>
            )}

            {pendingAction.type === 'status' && pendingAction.status === 'SUSPENDED' && (
              <div className="mt-4 rounded-lg bg-vivugo-red-50 p-3 text-sm text-vivugo-red-700">
                Tài khoản bị khóa sẽ không thể đăng nhập. Hồ sơ và dữ liệu được giữ nguyên.
                Chỉ OWNER mới được thực hiện thao tác này.
              </div>
            )}

            {error && (
              <p className="mt-3 text-sm text-vivugo-red-700">{error}</p>
            )}

            <label className="mt-5 flex items-start gap-3 text-sm text-vivugo-neutral-700">
              <input
                type="checkbox"
                checked={confirmed}
                onChange={(e) => setConfirmed(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-vivugo-teal-700"
              />
              Tôi xác nhận đây là tài khoản đúng và hiểu hệ quả của thao tác này.
            </label>

            <div className="mt-6 flex justify-end gap-3">
              <button
                type="button"
                className="btn-secondary"
                disabled={submitting}
                onClick={() => {
                  setPendingAction(null);
                  setError('');
                }}
              >
                Huỷ
              </button>
              <button
                type="button"
                disabled={!confirmed || submitting}
                onClick={() => void applyAction()}
                className={
                  pendingAction.type === 'revoke' ||
                  (pendingAction.type === 'status' && pendingAction.status === 'SUSPENDED')
                    ? 'btn-danger'
                    : 'btn-primary'
                }
              >
                {submitting ? 'Đang xử lý…' : 'Xác nhận'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
