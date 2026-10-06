import type { Metadata } from 'next';
import AuthGate from '@/components/auth-gate';
import { SessionProvider } from '@/lib/session';
import './globals.css';

export const metadata: Metadata = {
  title: {
    default: 'VivuGo Admin — Dashboard',
    template: '%s | VivuGo Admin',
  },
  description: 'Quản trị nền tảng du lịch VivuGo.',
};

/**
 * VivuGo Admin — Root Layout
 *
 * Sidebar + main content area pattern for dashboard.
 * Wrapped in SessionProvider + AuthGate so every route requires a valid
 * Firebase session with the ADMIN role.
 */
function AdminNavIcon({ name }: { name: string }) {
  const paths: Record<string, string> = {
    grid: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z',
    calendar: 'M5 4v3m14-3v3M4 9h16M6 5h12a2 2 0 0 1 2 2v11H4V7a2 2 0 0 1 2-2Z',
    flag: 'M5 21V4m0 0c4-3 7 3 14 0v9c-7 3-10-3-14 0',
    image: 'M4 5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v14H4V5Zm3 10 3-3 3 3 2-2 3 3M15 8h.01',
    spark: 'M12 3 13.5 9 19 10.5 13.5 12 12 18 10.5 12 5 10.5 10.5 9 12 3Z',
    cloud: 'M7 18h10a4 4 0 0 0 .6-8A6 6 0 0 0 6 11a3.5 3.5 0 0 0 1 7Z',
    settings: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm7.4-3a7.4 7.4 0 0 0-.1-1.2l2-1.6-2-3.4-2.4 1a7.5 7.5 0 0 0-2-1.2L14.5 3h-4l-.4 2.6a7.5 7.5 0 0 0-2 1.2l-2.4-1-2 3.4 2 1.6a7.4 7.4 0 0 0 0 2.4l-2 1.6 2 3.4 2.4-1a7.5 7.5 0 0 0 2 1.2l.4 2.6h4l.4-2.6a7.5 7.5 0 0 0 2-1.2l2.4 1 2-3.4-2-1.6c.1-.4.1-.8.1-1.2Z',
    users: 'M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm13 10v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75',
  };
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" className="h-5 w-5 shrink-0" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d={paths[name] ?? paths.grid} /></svg>;
}

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi" className="scroll-smooth" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="antialiased min-h-screen bg-vivugo-neutral-100 font-[var(--vivugo-font-sans)]">
        <SessionProvider>
          <AuthGate requiredRole="ADMIN" portalName="Admin">
            <div className="flex min-h-screen">
              {/* Sidebar */}
              <aside
                className="hidden lg:flex flex-col w-64 border-r border-vivugo-neutral-200 bg-white"
                role="navigation"
                aria-label="Admin navigation"
              >
                {/* Logo area */}
                <div className="h-16 flex items-center gap-2 px-6 border-b border-vivugo-neutral-200">
                  <span className="text-lg font-bold text-vivugo-teal-700">VivuGo</span>
                  <span className="text-xs font-medium text-vivugo-neutral-400 bg-vivugo-neutral-100 px-2 py-0.5 rounded">
                    Admin
                  </span>
                </div>

                {/* Nav links */}
                <nav className="flex-1 p-4 space-y-1">
                  {[
                    { href: '/', label: 'Tổng quan', icon: 'grid' },
                    { href: '/bookings', label: 'Đặt phòng', icon: 'calendar' },
                    { href: '/claims', label: 'Khiếu nại', icon: 'flag' },
                    { href: '/identity', label: 'Quản lý tài khoản', icon: 'users' },
                    { href: '/media', label: 'Duyệt media', icon: 'image' },
                    { href: '/ai-control', label: 'AI Control', icon: 'spark' },
                    { href: '/settings', label: 'Cài đặt website', icon: 'settings' },
                    { href: '/weather-settings', label: 'Weather Provider', icon: 'cloud' },
                  ].map((item) => (
                    <a
                      key={item.href}
                      href={item.href}
                      className="group flex min-h-11 items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium text-vivugo-neutral-700 transition-colors duration-[160ms] hover:bg-vivugo-teal-50 hover:text-vivugo-teal-700"
                    >
                      <AdminNavIcon name={item.icon} />
                      {item.label}
                    </a>
                  ))}
                </nav>

                {/* Sidebar footer */}
                <div className="p-4 border-t border-vivugo-neutral-200">
                  <a
                    href="http://localhost:3001"
                    className="flex items-center gap-2 text-xs text-vivugo-neutral-400 hover:text-vivugo-teal-700 transition-colors"
                  >
                    &larr; Quay lại trang chủ
                  </a>
                </div>
              </aside>

              {/* Main content */}
              <div className="flex-1 flex flex-col min-w-0">
                {/* Top bar */}
                <header className="h-16 flex items-center justify-between px-6 bg-white border-b border-vivugo-neutral-200">
                  <h2 className="text-lg font-semibold text-vivugo-neutral-900">Dashboard</h2>
                  <div className="flex items-center gap-3">
                    {/* Mobile menu button */}
                    <button
                      type="button"
                      className="lg:hidden p-2 rounded-lg text-vivugo-neutral-500 hover:bg-vivugo-neutral-100"
                      aria-label="Mo menu"
                    >
                      <svg
                        className="w-5 h-5"
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                        strokeWidth={2}
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          d="M4 6h16M4 12h16M4 18h16"
                        />
                      </svg>
                    </button>
                    <div className="w-8 h-8 rounded-full bg-vivugo-teal-700 flex items-center justify-center text-white text-sm font-medium">
                      A
                    </div>
                  </div>
                </header>

                {/* Page content */}
                <main id="main-content" className="flex-1 section-admin" role="main">
                  {children}
                </main>
              </div>
            </div>
          </AuthGate>
        </SessionProvider>
      </body>
    </html>
  );
}
