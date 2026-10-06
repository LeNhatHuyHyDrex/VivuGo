import type { Metadata } from 'next';
import AuthGate from '@/components/auth-gate';
import { SessionProvider } from '@/lib/session';
import './globals.css';

export const metadata: Metadata = {
  title: {
    default: 'VivuGo Partner — Portal',
    template: '%s | VivuGo Partner',
  },
  description: 'Portal quan ly doi tac VivuGo — luu tru, dat phong, claim dia diem.',
};

/**
 * VivuGo Partner — Root Layout
 *
 * Top navigation + main content pattern for partner portal.
 */
export default function PartnerLayout({ children }: { children: React.ReactNode }) {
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
      <body className="antialiased min-h-screen bg-vivugo-neutral-50 font-[var(--vivugo-font-sans)]">
        <SessionProvider>
          <AuthGate requiredRole="PARTNER" portalName="Partner">
            {/* Header */}
            <header className="sticky top-0 z-40 w-full border-b border-vivugo-neutral-200 bg-white/95 backdrop-blur-sm">
              <nav
                className="section-partner flex h-16 items-center justify-between"
                aria-label="Partner navigation"
              >
                <a
                  href="/"
                  className="flex items-center gap-2 text-xl font-bold text-vivugo-teal-700"
                >
                  <span>VivuGo</span>
                  <span className="text-xs font-normal text-vivugo-neutral-400 bg-vivugo-neutral-100 px-2 py-0.5 rounded">
                    Partner
                  </span>
                </a>

                <div className="hidden sm:flex items-center gap-6">
                  {[
                    { href: '/', label: 'Tổng quan' },
                    { href: '/listings', label: 'Lưu trú' },
                    { href: '/booking-inbox', label: 'Đặt phòng' },
                    { href: '/claim', label: 'Claim địa điểm' },
                  ].map((item) => (
                    <a
                      key={item.href}
                      href={item.href}
                      className="text-sm font-medium text-vivugo-neutral-700 hover:text-vivugo-teal-700 transition-colors"
                    >
                      {item.label}
                    </a>
                  ))}
                </div>

                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    className="sm:hidden p-2 rounded-lg text-vivugo-neutral-500 hover:bg-vivugo-neutral-100"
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
                  <div className="w-8 h-8 rounded-full bg-vivugo-purple-500 flex items-center justify-center text-white text-sm font-medium">
                    P
                  </div>
                </div>
              </nav>
            </header>

            {/* Main content */}
            <main id="main-content" className="section-partner py-8" role="main">
              {children}
            </main>

            {/* Footer */}
            <footer className="border-t border-vivugo-neutral-200 mt-auto py-6">
              <div className="section-partner">
                <p className="text-sm text-vivugo-neutral-400 text-center">
                  &copy; {new Date().getFullYear()} VivuGo Partner Portal.
                </p>
              </div>
            </footer>
          </AuthGate>
        </SessionProvider>
      </body>
    </html>
  );
}
