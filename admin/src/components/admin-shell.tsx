'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import {
  Bed,
  CalendarCheck,
  CaretLeft,
  CaretRight,
  CloudSun,
  Handshake,
  House,
  Images,
  ForkKnife,
  List,
  MapPinArea,
  PaintBrush,
  Robot,
  SignOut,
  SquaresFour,
  UsersThree,
  ChatsCircle,
  Newspaper,
  Star,
  Path,
  MapTrifold,
  HandCoins,
  X,
} from '@phosphor-icons/react';
import { useSession } from '@/lib/session';
import ThemeToggle from '@/components/theme-toggle';
import { NAV, ROLE_LABEL, WEB_URL, canSee, findNav, type NavIcon } from '@/lib/nav';

const ICONS: Record<NavIcon, typeof House> = {
  dashboard: SquaresFour,
  users: UsersThree,
  partners: Handshake,
  stays: Bed,
  bookings: CalendarCheck,
  payouts: HandCoins,
  community: ChatsCircle,
  media: Images,
  ai: Robot,
  brand: PaintBrush,
  weather: CloudSun,
  claims: MapPinArea,
  restaurants: ForkKnife,
  news: Newspaper,
  featured: Star,
  itinerary: Path,
  destinations: MapTrifold,
};

function topRole(roles: string[]): string {
  if (roles.includes('OWNER')) return 'OWNER';
  if (roles.includes('ADMIN')) return 'ADMIN';
  return roles[0] ?? 'USER';
}

function Sidebar({ collapsed, onToggle, onNavigate }: { collapsed: boolean; onToggle?: () => void; onNavigate?: () => void }) {
  const pathname = usePathname();
  const { profile, signOut } = useSession();
  const roles = profile?.roles ?? [];
  const role = topRole(roles);
  const name = profile?.displayName || profile?.email || 'Quản trị viên';

  return (
    <div className="flex h-full flex-col text-slate-300" style={{ backgroundImage: 'linear-gradient(180deg,#0F2E2E 0%,#0B3B3A 100%)' }}>
      <div className={`flex items-center gap-3 py-7 ${collapsed ? 'justify-center px-0' : 'px-6'}`}>
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white shadow-violet" style={{ backgroundImage: 'linear-gradient(135deg,#33D7D1,#14B8A6)' }}>
          <span className="text-lg font-black">V</span>
        </span>
        {!collapsed && (
          <div className="leading-tight">
            <p className="text-[1.05rem] font-black tracking-tight text-white">
              VivuGo <span className="text-vivugo-purple-400">Admin</span>
            </p>
            <p className="text-[0.6875rem] font-semibold text-[#A8E3DE]">Bảng điều khiển hệ thống</p>
          </div>
        )}
      </div>

      <a
        href={WEB_URL}
        className={`group mb-6 flex items-center gap-3 rounded-xl border border-vivugo-purple-600/25 bg-vivugo-purple-600/10 text-[0.8125rem] font-bold text-[#B8F3EE] transition hover:-translate-y-0.5 hover:bg-vivugo-purple-600 hover:text-white ${collapsed ? 'mx-3 justify-center p-3' : 'mx-4 px-4 py-3'}`}
        title="Về trang người dùng"
      >
        <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-vivugo-purple-600 text-vivugo-space-950 transition group-hover:bg-white group-hover:text-vivugo-purple-600">
          <House size={14} weight="fill" />
        </span>
        {!collapsed && <span>Về trang người dùng</span>}
      </a>

      <nav className={`flex-1 space-y-6 sidebar-scroll overflow-y-auto pb-6 ${collapsed ? 'px-3' : 'px-4'}`} aria-label="Điều hướng quản trị">
        {NAV.map((section) => {
          const items = section.items.filter((item) => canSee(item, roles));
          if (items.length === 0) return null;
          return (
            <div key={section.label}>
              {!collapsed && <p className="mb-2 text-center text-[0.625rem] font-extrabold uppercase tracking-[0.18em] text-[#8FDDD6]">{section.label}</p>}
              <ul className="space-y-1">
                {items.map((item) => {
                  const Icon = ICONS[item.icon];
                  const active = item.href === '/' ? pathname === '/' : pathname.startsWith(item.href);
                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        onClick={onNavigate}
                        title={collapsed ? item.label : undefined}
                        aria-current={active ? 'page' : undefined}
                        className={`relative flex items-center gap-3 rounded-xl text-[0.8125rem] font-semibold transition ${
                          collapsed ? 'justify-center p-3.5' : 'px-4 py-3'
                        } ${
                          active
                            ? 'font-bold text-[#04302E] shadow-violet'
                            : 'text-[#DDF6F3] hover:bg-white/10 hover:text-white'
                        }`}
                        style={active ? { backgroundImage: 'linear-gradient(135deg,#33D7D1,#14B8A6)' } : undefined}
                      >
                        {active && !collapsed && <span className="absolute -left-4 top-1/2 h-7 w-1 -translate-y-1/2 rounded-r-full bg-vivugo-purple-400" />}
                        <Icon size={18} weight={active ? 'fill' : 'regular'} />
                        {!collapsed && <span className="truncate">{item.label}</span>}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </nav>

      <div className={`space-y-3 border-t border-white/5 py-5 ${collapsed ? 'px-3' : 'px-4'}`}>
        {!collapsed && (
          <div className="flex items-center gap-3 rounded-2xl bg-white/5 p-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#E6FFFC] text-sm font-black text-vivugo-space-950">
              {name.trim()[0]?.toUpperCase()}
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-white">{name}</p>
              <span className="mt-0.5 inline-block rounded-md bg-vivugo-purple-500/20 px-1.5 py-0.5 text-[0.625rem] font-bold text-[#B8F3EE]">{ROLE_LABEL[role] ?? role}</span>
            </div>
          </div>
        )}
        <button
          type="button"
          onClick={() => void signOut()}
          className={`flex w-full items-center gap-3 rounded-xl border border-white/10 text-[0.8125rem] font-bold text-[#E6F8F6] transition hover:border-red-500/40 hover:bg-red-500/10 hover:text-red-400 ${collapsed ? 'justify-center p-3' : 'px-4 py-3'}`}
          title="Đăng xuất"
        >
          <SignOut size={18} />
          {!collapsed && 'Đăng xuất hệ thống'}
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

export default function AdminShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { profile } = useSession();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const current = findNav(pathname);
  const roles = profile?.roles ?? [];
  const role = topRole(roles);

  useEffect(() => {
    try {
      setCollapsed(window.localStorage.getItem('admin.sidebar.collapsed') === '1');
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
        window.localStorage.setItem('admin.sidebar.collapsed', value ? '0' : '1');
      } catch {
        /* ignore */
      }
      return !value;
    });

  return (
    <div className="min-h-screen bg-vivugo-neutral-50">
      <aside className={`fixed inset-y-0 left-0 z-40 hidden border-r border-white/5 shadow-[10px_0_30px_rgba(0,0,0,0.08)] transition-[width] duration-300 lg:block ${collapsed ? 'w-[84px]' : 'w-[280px]'}`}>
        <Sidebar collapsed={collapsed} onToggle={toggle} />
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true">
          <button type="button" className="absolute inset-0 bg-slate-900/60" onClick={() => setMobileOpen(false)} aria-label="Đóng menu" />
          <div className="absolute inset-y-0 left-0 w-[280px] animate-fade-up">
            <Sidebar collapsed={false} onNavigate={() => setMobileOpen(false)} />
            <button type="button" onClick={() => setMobileOpen(false)} className="absolute right-3 top-3 rounded-lg p-2 text-slate-400 hover:text-white" aria-label="Đóng menu">
              <X size={18} />
            </button>
          </div>
        </div>
      )}

      <div className={`flex min-h-screen flex-col transition-[margin] duration-300 ${collapsed ? 'lg:ml-[84px]' : 'lg:ml-[280px]'}`}>
        <header className="sticky top-0 z-30 flex h-[4.5rem] shrink-0 items-center justify-between gap-4 border-b border-vivugo-neutral-200 bg-vivugo-neutral-0/85 px-4 backdrop-blur-xl sm:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button type="button" className="btn-icon lg:hidden" onClick={() => setMobileOpen(true)} aria-label="Mở menu">
              <List size={18} />
            </button>
            <div className="min-w-0">
              <p className="truncate text-xl font-extrabold tracking-tight text-vivugo-neutral-900">{current?.title ?? 'Quản trị'}</p>
              {current?.subtitle && <p className="hidden truncate text-xs text-vivugo-neutral-500 sm:block">{current.subtitle}</p>}
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-3"><ThemeToggle /><div className="flex items-center gap-3 rounded-2xl border border-vivugo-neutral-200 bg-vivugo-neutral-0 p-1.5 shadow-sm sm:pl-4">
            <div className="hidden text-right leading-tight sm:block">
              <p className="text-xs font-bold text-vivugo-neutral-900">{profile?.displayName || 'Quản trị viên'}</p>
              <p className="text-[0.625rem] font-extrabold uppercase tracking-wider text-vivugo-sky-600">{ROLE_LABEL[role] ?? role}</p>
            </div>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl text-sm font-black text-white" style={{ backgroundImage: 'linear-gradient(135deg,#33D7D1,#14B8A6)' }}>
              {(profile?.displayName || profile?.email || 'A').trim()[0]?.toUpperCase()}
            </span>
          </div>
          </div>
        </header>
        <main id="main-content" className="section-admin min-w-0 flex-1 animate-fade-in" role="main" key={pathname}>
          {children}
        </main>
      </div>
    </div>
  );
}
