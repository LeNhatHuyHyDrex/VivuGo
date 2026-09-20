import type { Metadata, Viewport } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: {
    default: 'VivuGo — AI-Powered Travel Platform',
    template: '%s | VivuGo',
  },
  description:
    'Khám phá Việt Nam thông qua AI. Tìm kiếm địa điểm, lưu trú, nhà hàng, lập kế hoạch du lịch thông minh với VivuGo.',
  keywords: [
    'du lịch Việt Nam',
    'AI travel planner',
    'khám phá địa điểm',
    'lưu trú',
    'nhà hàng',
    'travel Vietnam',
  ],
  authors: [{ name: 'VivuGo Team' }],
  creator: 'VivuGo',
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3001'),
  openGraph: {
    type: 'website',
    locale: 'vi_VN',
    siteName: 'VivuGo',
    title: 'VivuGo — AI-Powered Travel Platform',
    description:
      'Khám phá Việt Nam thông qua AI. Tìm kiếm địa điểm, lưu trú, nhà hàng, lập kế hoạch du lịch.',
  },
  robots: {
    index: true,
    follow: true,
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#F7F7F5' },
    { media: '(prefers-color-scheme: dark)', color: '#1C1E1C' },
  ],
};

/**
 * VivuGo Web — Root Layout
 *
 * Provides: HTML shell, font (Inter), global styles, metadata.
 * Child routes render inside <main>.
 */
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="vi" className="scroll-smooth" suppressHydrationWarning>
      <head>
        {/* Google Fonts — Inter (Vietnamese-compatible) */}
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
        <link
          href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="antialiased min-h-screen bg-vivugo-neutral-50 text-vivugo-neutral-900 font-[var(--vivugo-font-sans)]">
        {/* Skip to main content — accessibility P0 */}
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:absolute focus:top-4 focus:left-4 focus:z-50 focus:px-4 focus:py-2 focus:bg-vivugo-teal-700 focus:text-white focus:rounded-lg"
        >
          Bỏ qua đến nội dung chính
        </a>

        {/* Header / Navigation */}
        <header
          className="sticky top-0 z-40 w-full border-b border-vivugo-neutral-200 bg-white/95 backdrop-blur-sm"
          role="banner"
        >
          <nav
            className="section-container flex h-16 items-center justify-between"
            aria-label="Điều hướng chính"
          >
            {/* Logo */}
            <a
              href="/"
              className="flex items-center gap-2 text-xl font-bold text-vivugo-teal-700 hover:text-vivugo-teal-800 transition-colors"
              aria-label="VivuGo — Trang chủ"
            >
              <svg
                width="28"
                height="28"
                viewBox="0 0 28 28"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                aria-hidden="true"
              >
                <circle cx="14" cy="14" r="13" stroke="currentColor" strokeWidth="2" />
                <path
                  d="M9 14l3 3 7-7"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              <span>VivuGo</span>
            </a>

            {/* Desktop navigation */}
            <div className="hidden sm:flex items-center gap-6">
              <NavLink href="/explore">Khám phá</NavLink>
              <NavLink href="/ai-planner" variant="ai">
                Lập kế hoạch AI
              </NavLink>
              <NavLink href="/trips">Chuyến đi</NavLink>
            </div>

            {/* Right side actions */}
            <div className="flex items-center gap-3">
              <a href="/login" className="btn-ghost text-sm">
                Đăng nhập
              </a>
              <a href="/register" className="btn-primary text-sm py-2 px-4">
                Đăng ký
              </a>

              {/* Mobile menu button — will be functional in later sessions */}
              <button
                type="button"
                className="sm:hidden p-2 rounded-lg text-vivugo-neutral-700 hover:bg-vivugo-neutral-100"
                aria-label="Mở menu"
              >
                <svg
                  className="w-6 h-6"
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
            </div>
          </nav>
        </header>

        {/* Main content area */}
        <main id="main-content" role="main">
          {children}
        </main>

        {/* Footer — minimal for now, expanded in content sessions */}
        <footer className="border-t border-vivugo-neutral-200 mt-auto" role="contentinfo">
          <div className="section-container py-8">
            <div className="flex flex-col sm:flex-row justify-between items-center gap-4">
              <p className="text-sm text-vivugo-neutral-500">
                &copy; {new Date().getFullYear()} VivuGo. Nền tảng du lịch AI.
              </p>
              <nav aria-label="Footer navigation" className="flex gap-4 text-sm">
                <a href="/about" className="text-vivugo-neutral-500 hover:text-vivugo-teal-700">
                  Giới thiệu
                </a>
                <a href="/privacy" className="text-vivugo-neutral-500 hover:text-vivugo-teal-700">
                  Quyền riêng tư
                </a>
                <a href="/terms" className="text-vivugo-neutral-500 hover:text-vivugo-teal-700">
                  Điều khoản
                </a>
              </nav>
            </div>
          </div>
        </footer>
      </body>
    </html>
  );
}

/** Internal nav link component with active state hint */
function NavLink({
  href,
  variant = 'default',
  children,
}: {
  href: string;
  variant?: 'default' | 'ai';
  children: React.ReactNode;
}) {
  const baseClasses =
    'text-sm font-medium transition-colors duration-[160ms] hover:text-vivugo-teal-700';
  const variantClasses =
    variant === 'ai'
      ? 'text-vivugo-purple-500 hover:text-vivugo-purple-600'
      : 'text-vivugo-neutral-700';

  return (
    <a href={href} className={`${baseClasses} ${variantClasses}`}>
      {children}
    </a>
  );
}
