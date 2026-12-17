'use client';

import { useEffect, type ReactNode } from 'react';

/** Partner portal building blocks (same recipes as the admin kit, teal identity). */

export function PageHeader({ title, subtitle, eyebrow, actions, icon }: { title: string; subtitle?: ReactNode; eyebrow?: string; actions?: ReactNode; icon?: ReactNode }) {
  return (
    <header className="mb-8 flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
      <div className="flex min-w-0 items-start gap-4">
        {icon && <span className="mt-1 flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-vivugo-teal-50 text-vivugo-teal-600 ring-1 ring-vivugo-teal-100">{icon}</span>}
        <div className="min-w-0">
          {eyebrow && <p className="label mb-1 text-vivugo-teal-700">{eyebrow}</p>}
          <h1 className="page-title">{title}</h1>
          {subtitle && <div className="page-subtitle">{subtitle}</div>}
        </div>
      </div>
      {actions && <div className="flex flex-wrap items-center gap-3">{actions}</div>}
    </header>
  );
}

export type Tone = 'teal' | 'sky' | 'green' | 'amber' | 'red' | 'slate' | 'violet';

const TONE: Record<Tone, string> = {
  teal: 'bg-vivugo-teal-50 text-vivugo-teal-600',
  sky: 'bg-vivugo-sky-50 text-vivugo-sky-600',
  green: 'bg-vivugo-mint-50 text-vivugo-mint-600',
  amber: 'bg-vivugo-amber-50 text-vivugo-amber-600',
  red: 'bg-vivugo-red-50 text-vivugo-red-600',
  slate: 'bg-vivugo-neutral-100 text-vivugo-neutral-600',
  violet: 'bg-vivugo-purple-50 text-vivugo-purple-600',
};

export function StatCard({ label, value, icon, tone = 'teal', hint }: { label: string; value: ReactNode; icon?: ReactNode; tone?: Tone; hint?: ReactNode }) {
  return (
    <div className="card flex flex-col p-6">
      <div className="flex items-start justify-between gap-3">
        <p className="label">{label}</p>
        {icon && <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${TONE[tone]}`}>{icon}</span>}
      </div>
      <p className="mt-3 break-words text-2xl font-extrabold leading-tight tracking-tight tabular-nums text-vivugo-neutral-900">{value}</p>
      {hint && <p className="mt-3 text-xs font-semibold text-vivugo-neutral-500">{hint}</p>}
    </div>
  );
}

export function Panel({ title, subtitle, actions, children, className = '', icon }: { title?: string; subtitle?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string; icon?: ReactNode }) {
  return (
    <section className={`card p-6 sm:p-7 ${className}`}>
      {(title || actions) && (
        <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
          <div className="flex min-w-0 items-start gap-3">
            {icon && <span className="mt-0.5 shrink-0 text-vivugo-teal-600">{icon}</span>}
            <div className="min-w-0">
              {title && <h2 className="text-lg font-extrabold tracking-tight text-vivugo-neutral-900">{title}</h2>}
              {subtitle && <div className="mt-0.5 text-xs text-vivugo-neutral-500">{subtitle}</div>}
            </div>
          </div>
          {actions}
        </div>
      )}
      {children}
    </section>
  );
}

export function EmptyState({ icon, title, text, action }: { icon?: ReactNode; title: string; text?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-3xl border border-dashed border-vivugo-neutral-300 bg-white px-6 py-14 text-center">
      {icon && <span className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-vivugo-teal-50 text-vivugo-teal-600">{icon}</span>}
      <h3 className="text-base font-extrabold text-vivugo-neutral-900">{title}</h3>
      {text && <div className="mt-1 max-w-md text-sm text-vivugo-neutral-500">{text}</div>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function Skeleton({ className = '' }: { className?: string }) {
  return <div className={`animate-pulse rounded-2xl bg-vivugo-neutral-100 ${className}`} />;
}

export function Spinner({ className = 'h-4 w-4' }: { className?: string }) {
  return <span className={`inline-block animate-spin rounded-full border-2 border-current border-t-transparent ${className}`} aria-hidden="true" />;
}

export function Modal({ title, onClose, children, footer, wide }: { title: string; onClose: () => void; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label={title}>
      <button type="button" className="absolute inset-0 bg-slate-900/50 backdrop-blur-sm" onClick={onClose} aria-label="Đóng" />
      <div className={`relative flex max-h-[92vh] w-full flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl animate-fade-up sm:rounded-3xl ${wide ? 'sm:max-w-3xl' : 'sm:max-w-lg'}`}>
        <div className="flex items-center justify-between border-b border-vivugo-neutral-100 px-6 py-4">
          <h2 className="text-lg font-extrabold text-vivugo-neutral-900">{title}</h2>
          <button type="button" onClick={onClose} className="btn-icon h-8 w-8" aria-label="Đóng">✕</button>
        </div>
        <div className="flex-1 overflow-y-auto px-6 py-5">{children}</div>
        {footer && <div className="flex flex-wrap justify-end gap-3 border-t border-vivugo-neutral-100 px-6 py-4">{footer}</div>}
      </div>
    </div>
  );
}

export const formatVnd = (value: number) => `${Math.round(value).toLocaleString('vi-VN')}đ`;

export function timeAgo(iso: string): string {
  const minutes = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (!Number.isFinite(minutes)) return '';
  if (minutes < 1) return 'vừa xong';
  if (minutes < 60) return `${minutes} phút trước`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} giờ trước`;
  const days = Math.round(hours / 24);
  if (days < 30) return `${days} ngày trước`;
  return new Date(iso).toLocaleDateString('vi-VN');
}
