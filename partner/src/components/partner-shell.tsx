'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { Armchair, Buildings, Newspaper, CalendarCheck, ForkKnife, CaretLeft, CaretRight, House, List, MapPinArea, Plus, SignOut, SquaresFour, Wallet, X } from '@phosphor-icons/react';
import { useSession } from '@/lib/session';
import { WEB_URL } from '@/lib/partner-api';

const NAV = [
  { href: '/', label: 'Tổng quan', icon: SquaresFour, title: 'Tổng quan', subtitle: 'Tình hình kinh doanh và việc cần làm' },
  { href: '/listings', label: 'Cơ sở lưu trú', icon: Buildings, title: 'Cơ sở lưu trú', subtitle: 'Hồ sơ, ảnh, phòng, giá và chính sách' },
  { href: '/booking-inbox', label: 'Đặt phòng', icon: CalendarCheck, title: 'Đặt phòng', subtitle: 'Đơn đặt phòng tại các cơ sở của bạn' },
  { href: '/restaurants', label: 'Nhà hàng', icon: ForkKnife, title: 'Nhà hàng', subtitle: 'Hồ sơ, ảnh và khung giờ nhận đặt bàn' },
  { href: '/reservations', label: 'Đặt bàn', icon: Armchair, title: 'Đặt bàn', subtitle: 'Yêu cầu đặt bàn từ du khách' },
  { href: '/payouts', label: 'Doanh thu & rút tiền', icon: Wallet, title: 'Doanh thu & rút tiền', subtitle: 'Số dư, tài khoản nhận tiền và yêu cầu chi trả' },
  { href: '/posts', label: 'Bài viết quảng bá', icon: Newspaper, title: 'Bài viết quảng bá', subtitle: 'Giới thiệu cơ sở của bạn trên trang Tin tức & Cảm hứng' },
  { href: '/claim', label: 'Nhận quản lý địa điểm', icon: MapPinArea, title: 'Nhận quản lý địa điểm', subtitle: 'Chứng minh bạn là chủ một địa điểm đã có trên VivuGo' },
] as const;

function isActivePath(pathname: string, href: string) {
  return href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(`${href}/`);
}

function findNav(pathname: string) {
  return [...NAV].reverse().find((item) => isActivePath(pathname, item.href));
}

function Sidebar({ collapsed, onToggle, onNavigate }: { collapsed: boolean; onToggle?: () => void; onNavigate?: () => void }) {
  const pathname = usePathname();
  const { profile, signOut } = useSession();
  const name = profile?.displayName || profile?.email || 'Đối tác';

  return (
    <div className="flex h-full flex-col bg-vivugo-lagoon-900 text-slate-300">
      <div className={`flex items-center gap-3 py-7 ${collapsed ? 'justify-center px-0' : 'px-6'}`}>
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white shadow-teal" style={{ backgroundImage: 'linear-gradient(135deg,#33D7D1,#00A8A2)' }}>
          <span className="text-lg font-black">V</span>
        </span>
        {!collapsed && (
          <div className="leading-tight">
            <p className="text-[1.05rem] font-black tracking-tight text-white">
              VivuGo <span className="text-vivugo-teal-300">Partner</span>
            </p>
            <p className="text-[0.6875rem] font-semibold text-slate-400">Kênh dành cho chủ cơ sở</p>
          </div>
        )}
      </div>

      <Link
        href="/listings/new"
        onClick={onNavigate}
        className={`group mb-6 flex items-center gap-3 rounded-xl border border-vivugo-teal-500/25 bg-vivugo-teal-500/10 text-[0.8125rem] font-bold text-vivugo-teal-200 transition hover:-translate-y-0.5 hover:bg-vivugo-teal-600 hover:text-white ${collapsed ? 'mx-3 justify-center p-3' : 'mx-4 px-4 py-3'}`}
        title="Đăng cơ sở mới"
      >
        <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-vivugo-teal-500 text-vivugo-lagoon-900 transition group-hover:bg-white group-hover:text-vivugo-teal-700">
          <Plus size={14} weight="bold" />
        </span>
        {!collapsed && <span>Đăng cơ sở mới</span>}
      </Link>

      <nav className={`flex-1 overflow-y-auto pb-6 ${collapsed ? 'px-3' : 'px-4'}`} aria-label="Điều hướng đối tác">
        {!collapsed && <p className="mb-2 text-center text-[0.625rem] font-extrabold uppercase tracking-[0.18em] text-slate-400">Quản lý</p>}
        <ul className="space-y-1">
          {NAV.map((item) => {
            const Icon = item.icon;
            const active = isActivePath(pathname, item.href);
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  onClick={onNavigate}
                  title={collapsed ? item.label : undefined}
                  aria-current={active ? 'page' : undefined}
                  className={`relative flex items-center gap-3 rounded-xl text-[0.8125rem] font-semibold transition ${collapsed ? 'justify-center p-3.5' : 'px-4 py-3'} ${
                    active ? 'text-white shadow-teal' : 'text-slate-400 hover:bg-white/5 hover:text-white'
                  }`}
                  style={active ? { backgroundImage: 'linear-gradient(135deg,#14B8AE,#0B7F7B)' } : undefined}
                >
                  {active && !collapsed && <span className="absolute -left-4 top-1/2 h-7 w-1 -translate-y-1/2 rounded-r-full bg-vivugo-teal-300" />}
                  <Icon size={18} weight={active ? 'fill' : 'regular'} />
                  {!collapsed && <span className="truncate">{item.label}</span>}
                </Link>
              </li>
            );
          })}
        </ul>
        <a
          href={WEB_URL}
          className={`mt-6 flex items-center gap-3 rounded-xl text-[0.8125rem] font-semibold text-slate-300 transition hover:bg-white/5 hover:text-white ${collapsed ? 'justify-center p-3.5' : 'px-4 py-3'}`}
          title="Về trang VivuGo"
        >
          <House size={18} />
          {!collapsed && 'Về trang VivuGo'}
        </a>
      </nav>

      <div className={`space-y-3 border-t border-white/5 py-5 ${collapsed ? 'px-3' : 'px-4'}`}>
        {!collapsed && (
          <div className="flex items-center gap-3 rounded-2xl bg-white/5 p-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white text-sm font-black text-vivugo-lagoon-900">{name.trim()[0]?.toUpperCase()}</span>
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-white">{name}</p>
              <span className="mt-0.5 inline-block rounded-md bg-vivugo-teal-500/20 px-1.5 py-0.5 text-[0.625rem] font-bold text-vivugo-teal-200">Đối tác</span>
            </div>
          </div>
        )}
        <button
          type="button"
          onClick={() => void signOut()}
          className={`flex w-full items-center gap-3 rounded-xl border border-white/10 text-[0.8125rem] font-bold text-slate-300 transition hover:border-red-500/40 hover:bg-red-500/10 hover:text-red-400 ${collapsed ? 'justify-center p-3' : 'px-4 py-3'}`}
          title="Đăng xuất"
        >
          <SignOut size={18} />
          {!collapsed && 'Đăng xuất'}
        </button>
        {onToggle && (
          <button type="button" onClick={onToggle} className="flex w-full items-center justify-center rounded-xl bg-white/5 py-2 text-slate-400 transition hover:text-white" aria-label={collapsed ? 'Mở rộng menu' : 'Thu gọn menu'}>
            {collapsed ? <CaretRight size={16} /> : <CaretLeft size={16} />}
          </button>
        )}
      </div>
    </div>
  );
}

export default function PartnerShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { profile } = useSession();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const current = findNav(pathname);

  useEffect(() => {
    try {
      setCollapsed(window.localStorage.getItem('partner.sidebar.collapsed') === '1');
    } catch {
      /* storage blocked: keep default */
    }
  }, []);

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  const toggle = () =>
    setCollapsed((value) => {
      try {
        window.localStorage.setItem('partner.sidebar.collapsed', value ? '0' : '1');
      } catch {
        /* ignore */
      }
      return !value;
    });

  return (
    <div className="min-h-screen">
      <aside className={`fixed inset-y-0 left-0 z-40 hidden shadow-[10px_0_30px_rgba(0,0,0,0.08)] transition-[width] duration-300 lg:block ${collapsed ? 'w-[84px]' : 'w-[264px]'}`}>
        <Sidebar collapsed={collapsed} onToggle={toggle} />
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true">
          <button type="button" className="absolute inset-0 bg-slate-900/60" onClick={() => setMobileOpen(false)} aria-label="Đóng menu" />
          <div className="absolute inset-y-0 left-0 w-[264px] animate-fade-up">
            <Sidebar collapsed={false} onNavigate={() => setMobileOpen(false)} />
            <button type="button" onClick={() => setMobileOpen(false)} className="absolute right-3 top-3 rounded-lg p-2 text-slate-400 hover:text-white" aria-label="Đóng menu">
              <X size={18} />
            </button>
          </div>
        </div>
      )}

      <div className={`flex min-h-screen flex-col transition-[margin] duration-300 ${collapsed ? 'lg:ml-[84px]' : 'lg:ml-[264px]'}`}>
        <header className="sticky top-0 z-30 flex h-[4.5rem] items-center justify-between gap-4 border-b border-vivugo-neutral-200 bg-white/85 px-4 backdrop-blur-xl sm:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button type="button" className="btn-icon lg:hidden" onClick={() => setMobileOpen(true)} aria-label="Mở menu">
              <List size={18} />
            </button>
            <div className="min-w-0">
              <p className="truncate text-xl font-extrabold tracking-tight text-vivugo-neutral-900">{current?.title ?? 'Đối tác'}</p>
              {current?.subtitle && <p className="hidden truncate text-xs text-vivugo-neutral-500 sm:block">{current.subtitle}</p>}
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-3 rounded-2xl border border-vivugo-neutral-200 bg-white p-1.5 shadow-sm sm:pl-4 sm:pr-1.5">
            <div className="hidden text-right leading-tight sm:block">
              <p className="text-xs font-bold text-vivugo-neutral-900">{profile?.displayName || profile?.email || 'Đối tác'}</p>
              <p className="text-[0.625rem] font-extrabold uppercase tracking-wider text-vivugo-teal-600">Đối tác</p>
            </div>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl text-sm font-black text-white" style={{ backgroundImage: 'linear-gradient(135deg,#33D7D1,#00A8A2)' }}>
              {(profile?.displayName || profile?.email || 'P').trim()[0]?.toUpperCase()}
            </span>
          </div>
        </header>
        <main id="main-content" className="section-partner flex-1 animate-fade-in" role="main" key={pathname}>
          {children}
        </main>
      </div>
    </div>
  );
}
