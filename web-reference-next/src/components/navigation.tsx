'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState } from 'react';
import AuthNav from '@/components/auth/auth-nav';

const links = [
  { href: '/explore', label: 'Khám phá' },
  { href: '/planner', label: 'Lịch trình mẫu' },
  { href: '/news', label: 'Tin tức' },
  { href: '/community', label: 'Đánh giá' },
];

export default function Navigation() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  return (
    <header className="reference-header" role="banner">
      <nav className="reference-nav" aria-label="Điều hướng chính">
        <Link href="/" className="reference-brand" aria-label="VivuGo — Trang chủ">
          <span className="reference-brand-mark" aria-hidden="true">V</span>
          <span><strong>VivuGo</strong><small>Travel AI</small></span>
        </Link>
        <div className="reference-links">
          {links.map((link) => (
            <Link key={link.href} href={link.href} className={pathname.startsWith(link.href) ? 'is-active' : ''}>{link.label}</Link>
          ))}
        </div>
        <div className="reference-actions">
          <div className="reference-auth"><AuthNav /></div>
          <button type="button" className="reference-menu-button" aria-label={open ? 'Đóng menu' : 'Mở menu'} aria-expanded={open} onClick={() => setOpen((value) => !value)}>
            {open ? '×' : '☰'}
          </button>
        </div>
      </nav>
      {open && <div className="reference-mobile-menu"><div>{links.map((link) => <Link key={link.href} href={link.href} onClick={() => setOpen(false)}>{link.label}</Link>)}</div><AuthNav /></div>}
    </header>
  );
}
