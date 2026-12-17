'use client';

import { FormEvent, useState, type ReactNode } from 'react';
import { useSession, type Role } from '@/lib/session';
import ThemeToggle from '@/components/theme-toggle';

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
  const { status, profile, error, signIn, signInWithGoogle, signOut, reload } = useSession();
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

  async function handleGoogleLogin() {
    setSubmitting(true);
    setFormError('');
    try {
      await signInWithGoogle();
    } catch (caught) {
      setFormError(
        caught instanceof Error ? caught.message : 'Đăng nhập Google thất bại. Vui lòng thử lại.'
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleLogout() {
    setFormError('');
    await signOut();
  }

  const shell = (content: ReactNode) => (
    <main className="grid min-h-screen bg-vivugo-neutral-50 lg:grid-cols-[1.05fr_1fr]">
      <section className="relative hidden overflow-hidden bg-vivugo-space-900 bg-gradient-to-br from-vivugo-space-800 to-vivugo-space-950 p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div className="pointer-events-none absolute -right-24 -top-24 h-96 w-96 rounded-full bg-vivugo-purple-600/30 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-32 -left-20 h-96 w-96 rounded-full bg-vivugo-sky-500/20 blur-3xl" />
        <div className="relative flex items-center gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-xl text-lg font-black shadow-violet" style={{ backgroundImage: 'linear-gradient(135deg,#33D7D1,#14B8A6)' }}>V</span>
          <p className="text-lg font-black">VivuGo <span className="text-vivugo-purple-400">{portalName}</span></p>
        </div>
        <div className="relative max-w-md">
          <p className="text-xs font-extrabold uppercase tracking-[0.2em] text-vivugo-purple-300">Bảng điều khiển</p>
          <h1 className="mt-3 text-4xl font-black leading-tight">Vận hành nền tảng du lịch thông minh.</h1>
          <ul className="mt-8 space-y-4 text-sm text-slate-300">
            {['Duyệt đối tác, cơ sở lưu trú và nội dung cộng đồng', 'Gắn mô hình AI cho từng tính năng, kiểm soát đầu vào/đầu ra', 'Theo dõi đặt phòng, thanh toán và sức khỏe hệ thống'].map((line) => (
              <li key={line} className="flex gap-3"><span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-vivugo-sky-400" />{line}</li>
            ))}
          </ul>
        </div>
        <p className="relative text-xs text-slate-400">Mọi thao tác được bảo vệ bởi Firebase và phân quyền theo vai trò.</p>
      </section>
      <section className="relative flex items-center justify-center p-6">
        <ThemeToggle className="absolute right-5 top-5" />
        <div className="w-full max-w-md animate-fade-up">{content}</div>
      </section>
    </main>
  );

  if (status === 'loading') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-vivugo-neutral-50">
        <div className="flex items-center gap-3 text-sm font-semibold text-vivugo-neutral-500" role="status">
          <span className="h-5 w-5 animate-spin rounded-full border-2 border-vivugo-purple-200 border-t-vivugo-purple-600" />
          Đang kiểm tra phiên {portalName}…
        </div>
      </div>
    );
  }

  if (status === 'error') {
    return shell(
      <div>
        <p className="label text-vivugo-purple-600">VivuGo {portalName}</p>
        <h2 className="mt-2 text-3xl font-black text-vivugo-neutral-900">Không thể mở phiên</h2>
        <p role="alert" className="alert alert-error mt-5">{error}</p>
        <div className="mt-6 flex flex-wrap gap-3">
          <button className="btn-primary" type="button" onClick={() => void reload()}>Thử lại</button>
          <button className="btn-secondary" type="button" onClick={() => void handleLogout()}>Đăng xuất</button>
        </div>
      </div>
    );
  }

  if (status === 'unauthenticated') {
    return shell(
      <div>
        <p className="label text-vivugo-purple-600">VivuGo {portalName}</p>
        <h2 className="mt-2 text-3xl font-black text-vivugo-neutral-900">Chào mừng trở lại</h2>
        <p className="mt-2 text-sm text-vivugo-neutral-500">Đăng nhập bằng tài khoản đã được cấp quyền {requiredRole === 'ADMIN' ? 'quản trị' : 'đối tác'}.</p>
        <button className="btn-secondary mt-7 w-full" type="button" onClick={() => void handleGoogleLogin()} disabled={submitting}>
          <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden="true"><path fill="#EA4335" d="M12 10.2v3.9h5.5c-.2 1.3-1.6 3.9-5.5 3.9-3.3 0-6-2.7-6-6.1s2.7-6.1 6-6.1c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.8 3.3 14.6 2.3 12 2.3 6.6 2.3 2.3 6.6 2.3 12s4.3 9.7 9.7 9.7c5.6 0 9.3-3.9 9.3-9.5 0-.6-.1-1.1-.2-1.6H12Z"/></svg>
          Đăng nhập bằng Google
        </button>
        <div className="my-5 flex items-center gap-3 text-xs font-semibold text-vivugo-neutral-400" aria-hidden="true">
          <span className="h-px flex-1 bg-vivugo-neutral-200" />
          <span>hoặc dùng email</span>
          <span className="h-px flex-1 bg-vivugo-neutral-200" />
        </div>
        <form className="space-y-4" onSubmit={handleLogin}>
          <label className="block">
            <span className="field-label">Email</span>
            <input className="input-field" type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} required />
          </label>
          <label className="block">
            <span className="field-label">Mật khẩu</span>
            <input className="input-field" type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required />
          </label>
          {formError && <p role="alert" className="alert alert-error">{formError}</p>}
          <button className="btn-violet w-full" type="submit" disabled={submitting}>
            {submitting ? 'Đang đăng nhập…' : 'Đăng nhập'}
          </button>
        </form>
      </div>
    );
  }

  const hasRole =
    Boolean(profile) &&
    (requiredRole === 'ADMIN'
      ? profile!.roles.includes('ADMIN') || profile!.roles.includes('OWNER')
      : profile!.roles.includes(requiredRole));

  if (!hasRole) {
    return shell(
      <div>
        <p className="label text-vivugo-purple-600">VivuGo {portalName}</p>
        <h2 className="mt-2 text-3xl font-black text-vivugo-neutral-900">Không đủ quyền</h2>
        <p className="mt-3 text-sm text-vivugo-neutral-500">
          Tài khoản <strong>{profile?.email ?? 'hiện tại'}</strong> chưa được cấp quyền {requiredRole === 'ADMIN' ? 'quản trị' : 'đối tác'}. Hãy đăng xuất và dùng đúng tài khoản.
        </p>
        <button className="btn-secondary mt-6 w-full" type="button" onClick={() => void handleLogout()}>Đăng xuất để đổi tài khoản</button>
      </div>
    );
  }

  return <>{children}</>;
}
