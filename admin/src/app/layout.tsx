import type { Metadata } from 'next';
import AuthGate from '@/components/auth-gate';
import AdminShell from '@/components/admin-shell';
import { SessionProvider } from '@/lib/session';
import './globals.css';

export const metadata: Metadata = {
  title: {
    default: 'VivuGo Admin — Bảng điều khiển',
    template: '%s | VivuGo Admin',
  },
  description: 'Quản trị nền tảng du lịch VivuGo.',
  // An internal console: keep it out of search results.
  robots: { index: false, follow: false },
};

/**
 * VivuGo Admin — root layout.
 * SessionProvider + AuthGate require a valid Firebase session with the ADMIN role;
 * AdminShell renders the LocalGo-style sidebar/topbar (menu entries filtered by role).
 */
export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi" className="scroll-smooth" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `try{var t=localStorage.getItem('vivugo-admin-theme');if(t==='dark')document.documentElement.classList.add('dark')}catch(e){}`,
          }}
        />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=JetBrains+Mono:wght@400;500&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="min-h-screen bg-vivugo-neutral-50 text-vivugo-neutral-800 antialiased">
        <SessionProvider>
          <AuthGate requiredRole="ADMIN" portalName="Admin">
            <AdminShell>{children}</AdminShell>
          </AuthGate>
        </SessionProvider>
      </body>
    </html>
  );
}
