'use client';

import { FormEvent, useState, type ReactNode } from 'react';
import { useSession, type Role } from '@/lib/session';

/**
 * Session-aware route gate.
 *
 * Renders the portal only when the Firebase session is valid AND the backend
 * profile carries the required role. Otherwise it shows a loading, login,
 * forbidden, or recoverable-error state — all styled with VivuGo design tokens.
 */
export default function AuthGate({
  children,
  requiredRole,
  portalName,
}: {
  children: ReactNode;
  requiredRole: Role;
  portalName: string;
}) {
  const { status, profile, error, signIn, signOut, reload } = useSession();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  async function handleLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setFormError('');
    try {
      await signIn(email, password);
    } catch (caught) {
      setFormError(
        caught instanceof Error ? caught.message : 'Không thể đăng nhập. Vui lòng thử lại.'
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleLogout() {
    setFormError('');
    await signOut();
  }

  if (status === 'loading') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-vivugo-neutral-50">
        <p role="status" className="text-sm text-vivugo-neutral-500">
          Đang kiểm tra phiên {portalName}…
        </p>
      </div>
    );
  }

  if (status === 'error') {
    return (
      <main className="flex min-h-screen items-center justify-center bg-vivugo-neutral-50 p-4">
        <section className="w-full max-w-md rounded-2xl border border-vivugo-neutral-200 bg-white p-7 shadow-lg">
          <p className="text-sm font-semibold uppercase tracking-[0.15em] text-vivugo-purple-600">
            VivuGo {portalName}
          </p>
          <h1 className="mt-2 text-3xl font-bold text-vivugo-neutral-900">Không thể mở phiên</h1>
          <p
            role="alert"
            className="mt-4 rounded-lg bg-vivugo-red-50 p-3 text-sm text-vivugo-red-700"
          >
            {error}
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <button className="btn-primary" type="button" onClick={() => void reload()}>
              Thử lại
            </button>
            <button className="btn-secondary" type="button" onClick={() => void handleLogout()}>
              Đăng xuất
            </button>
          </div>
        </section>
      </main>
    );
  }

  if (status === 'unauthenticated') {
    return (
      <main className="flex min-h-screen items-center justify-center bg-vivugo-neutral-50 p-4">
        <section className="w-full max-w-md rounded-2xl border border-vivugo-neutral-200 bg-white p-7 shadow-lg">
          <p className="text-sm font-semibold uppercase tracking-[0.15em] text-vivugo-purple-600">
            VivuGo {portalName}
          </p>
          <h1 className="mt-2 text-3xl font-bold text-vivugo-neutral-900">Đăng nhập</h1>
          <p className="mt-2 text-sm text-vivugo-neutral-500">
            Chỉ tài khoản đã được cấp quyền {requiredRole} mới truy cập được portal này.
          </p>
          <form className="mt-7 space-y-4" onSubmit={handleLogin}>
            <label className="block text-sm font-medium text-vivugo-neutral-700">
              Email
              <input
                className="input-field mt-2"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                required
              />
            </label>
            <label className="block text-sm font-medium text-vivugo-neutral-700">
              Mật khẩu
              <input
                className="input-field mt-2"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                required
              />
            </label>
            {formError && (
              <p
                role="alert"
                className="rounded-lg bg-vivugo-red-50 p-3 text-sm text-vivugo-red-700"
              >
                {formError}
              </p>
            )}
            <button className="btn-primary w-full" type="submit" disabled={submitting}>
              {submitting ? 'Đang đăng nhập…' : 'Đăng nhập'}
            </button>
          </form>
        </section>
      </main>
    );
  }

  if (!profile || !profile.roles.includes(requiredRole)) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-vivugo-neutral-50 p-4">
        <section className="w-full max-w-md rounded-2xl border border-vivugo-neutral-200 bg-white p-7 shadow-lg">
          <p className="text-sm font-semibold uppercase tracking-[0.15em] text-vivugo-purple-600">
            VivuGo {portalName}
          </p>
          <h1 className="mt-2 text-3xl font-bold text-vivugo-neutral-900">Không đủ quyền</h1>
          <p className="mt-2 text-sm text-vivugo-neutral-500">
            Tài khoản {profile?.email ?? 'hiện tại'} chưa được cấp quyền {requiredRole}. Hãy đăng
            xuất và dùng đúng tài khoản.
          </p>
          <button
            className="btn-secondary mt-6 w-full"
            type="button"
            onClick={() => void handleLogout()}
          >
            Đăng xuất để đổi tài khoản
          </button>
        </section>
      </main>
    );
  }

  return (
    <>
      <div className="flex items-center justify-end gap-3 border-b border-vivugo-neutral-200 bg-white px-6 py-2 text-xs text-vivugo-neutral-500">
        <span>{profile.displayName || profile.email}</span>
        <button type="button" className="font-semibold text-vivugo-teal-700" onClick={handleLogout}>
          Đăng xuất
        </button>
      </div>
      {children}
    </>
  );
}
