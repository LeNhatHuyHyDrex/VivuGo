import type { Metadata } from 'next';
import AuthGate from '@/components/auth-gate';
import PartnerShell from '@/components/partner-shell';
import { SessionProvider } from '@/lib/session';
import './globals.css';

export const metadata: Metadata = {
  title: {
    default: 'VivuGo Partner',
    template: '%s | VivuGo Partner',
  },
  description: 'Kênh đối tác VivuGo — đăng cơ sở lưu trú, quản lý phòng, giá và đơn đặt phòng.',
};

export default function PartnerLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi" className="scroll-smooth" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap" rel="stylesheet" />
      </head>
      <body className="min-h-screen antialiased">
        <SessionProvider>
          <AuthGate requiredRole="PARTNER" portalName="Partner">
            <PartnerShell>{children}</PartnerShell>
          </AuthGate>
        </SessionProvider>
      </body>
    </html>
  );
}
