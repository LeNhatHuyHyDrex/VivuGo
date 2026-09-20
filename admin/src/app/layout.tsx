import type { Metadata } from 'next';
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
 * Auth-gated in later sessions (Phiên 12+).
 */
export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi" className="scroll-smooth" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet" />
      </head>
      <body className="antialiased min-h-screen bg-vivugo-neutral-100 font-[var(--vivugo-font-sans)]">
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
              <span className="text-xs font-medium text-vivugo-neutral-400 bg-vivugo-neutral-100 px-2 py-0.5 rounded">Admin</span>
            </div>

            {/* Nav links */}
            <nav className="flex-1 p-4 space-y-1">
              {[
                { href: '/admin', label: 'Tổng quan', icon: '\u{1F4CA}' },
                { href: '/admin/users', label: 'Người dùng', icon: '\u{1F465}' },
                { href: '/admin/places', label: 'Địa điểm', icon: '\u{1F4CD}' },
                { href: '/admin/partners', label: 'Đối tác', icon: '\u{1F91D}' },
                { href: '/admin/bookings', label: 'Đặt phòng', icon: '\u{1F4CB}' },
                { href: '/admin/claims', label: 'Khiếu nại', icon: '\u{1F4DD}' },
                { href: '/admin/ai-control', label: 'AI Control', icon: '\u{1F916}' },
              ].map((item) => (
                <a
                  key={item.href}
                  href={item.href}
                  className="flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium text-vivugo-neutral-700 hover:bg-vivugo-neutral-100 hover:text-vivugo-teal-700 transition-colors duration-[160ms]"
                >
                  <span aria-hidden="true">{item.icon}</span>
                  {item.label}
                </a>
              ))}
            </nav>

            {/* Sidebar footer */}
            <div className="p-4 border-t border-vivugo-neutral-200">
              <a
                href="/"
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
                  <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" />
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
      </body>
    </html>
  );
}
