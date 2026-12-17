'use client';

import type { ReactNode } from 'react';

/** LocalGo-style admin building blocks shared by every page. */

export function PageHeader({ title, subtitle, eyebrow, actions, icon }: { title: string; subtitle?: string; eyebrow?: string; actions?: ReactNode; icon?: ReactNode }) {
  return (
    <header className="mb-8 flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
      <div className="flex items-start gap-4">
        {icon && <span className="mt-1 flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-vivugo-mint-50 text-vivugo-mint-600 ring-1 ring-vivugo-mint-100">{icon}</span>}
        <div>
          {eyebrow && <p className="label mb-1 text-vivugo-purple-600">{eyebrow}</p>}
          <h1 className="page-title">{title}</h1>
          {subtitle && <p className="page-subtitle">{subtitle}</p>}
        </div>
      </div>
      {actions && <div className="flex flex-wrap items-center gap-3">{actions}</div>}
    </header>
  );
}

export type Tone = 'sky' | 'violet' | 'green' | 'amber' | 'red' | 'slate';

const TONE: Record<Tone, string> = {
  sky: 'bg-vivugo-sky-50 text-vivugo-sky-600',
  violet: 'bg-vivugo-purple-50 text-vivugo-purple-600',
  green: 'bg-vivugo-mint-50 text-vivugo-mint-600',
  amber: 'bg-vivugo-amber-50 text-vivugo-amber-600',
  red: 'bg-vivugo-red-50 text-vivugo-red-600',
  slate: 'bg-vivugo-neutral-100 text-vivugo-neutral-600',
};

export function StatCard({
  label,
  value,
  icon,
  tone = 'sky',
  hint,
  chip,
  onClick,
  active,
}: {
  label: string;
  value: ReactNode;
  icon?: ReactNode;
  tone?: Tone;
  hint?: string;
  chip?: ReactNode;
  onClick?: () => void;
  active?: boolean;
}) {
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={`card relative flex w-full flex-col p-6 text-left ${onClick ? 'card-hover cursor-pointer hover:-translate-y-1' : ''} ${active ? 'ring-2 ring-vivugo-sky-300' : ''}`}
      style={{ transition: 'transform 250ms cubic-bezier(.4,0,.2,1), box-shadow 250ms ease, border-color 250ms ease' }}
    >
      <div className="flex items-start justify-between gap-3">
        <p className="label">{label}</p>
        {icon && <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${TONE[tone]}`}>{icon}</span>}
      </div>
      <p className="mt-3 break-words text-2xl font-extrabold leading-none tracking-tight text-vivugo-neutral-900 sm:text-[1.75rem] 2xl:text-[2.1rem]">{value}</p>
      {(chip || hint) && (
        <div className="mt-4 flex flex-wrap items-center gap-2">
          {chip}
          {hint && <span className="text-[0.625rem] font-extrabold uppercase tracking-[0.12em] text-vivugo-neutral-400">{hint}</span>}
        </div>
      )}
    </Tag>
  );
}

export function Panel({ title, subtitle, actions, children, className = '', icon }: { title?: string; subtitle?: string; actions?: ReactNode; children: ReactNode; className?: string; icon?: ReactNode }) {
  return (
    <section className={`card p-6 sm:p-7 ${className}`}>
      {(title || actions) && (
        <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            {icon && <span className="mt-0.5 text-vivugo-mint-600">{icon}</span>}
            <div>
              {title && <h2 className="text-lg font-extrabold tracking-tight text-vivugo-neutral-900">{title}</h2>}
              {subtitle && <p className="mt-0.5 text-xs text-vivugo-neutral-500">{subtitle}</p>}
            </div>
          </div>
          {actions}
        </div>
      )}
      {children}
    </section>
  );
}

export function EmptyState({ icon, title, text, action }: { icon?: ReactNode; title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-3xl border border-dashed border-vivugo-neutral-300 bg-white px-6 py-14 text-center">
      {icon && <span className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-vivugo-purple-50 text-vivugo-purple-600">{icon}</span>}
      <h3 className="text-base font-extrabold text-vivugo-neutral-900">{title}</h3>
      {text && <p className="mt-1 max-w-md text-sm text-vivugo-neutral-500">{text}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function Skeleton({ className = '' }: { className?: string }) {
  return <div className={`animate-pulse rounded-2xl bg-vivugo-neutral-100 ${className}`} />;
}

export function Toggle({ checked, onChange, disabled, label }: { checked: boolean; onChange: (next: boolean) => void; disabled?: boolean; label: string }) {
  return <button type="button" role="switch" aria-checked={checked} aria-label={label} disabled={disabled} className="switch" onClick={() => onChange(!checked)} />;
}

/** Grouped bar chart (SVG, no dependency). Series values align with `labels`. */
export function BarChart({ labels, series, height = 220 }: { labels: string[]; series: Array<{ name: string; color: string; values: number[] }>; height?: number }) {
  if (labels.length === 0) {
    return <p className="py-12 text-center text-sm text-vivugo-neutral-500">Chưa có dữ liệu biểu đồ.</p>;
  }
  const max = Math.max(1, ...series.flatMap((s) => s.values));
  const step = Math.ceil(max / 4);
  const top = step * 4;
  const width = 640;
  const left = 32;
  const bottom = 26;
  const plotH = height - bottom - 8;
  const groupW = (width - left) / labels.length;
  const barW = Math.min(14, (groupW - 8) / series.length);
  return (
    <div>
      <svg viewBox={`0 0 ${width} ${height}`} className="h-auto w-full" role="img" aria-label="Biểu đồ theo ngày">
        {[0, 1, 2, 3, 4].map((i) => {
          const y = 8 + plotH - (plotH * i) / 4;
          return (
            <g key={i}>
              <line x1={left} x2={width} y1={y} y2={y} stroke="rgb(var(--n-200))" strokeDasharray={i === 0 ? undefined : '3 4'} />
              <text x={left - 8} y={y + 3} textAnchor="end" fontSize="10" fill="rgb(var(--n-400))">{step * i}</text>
            </g>
          );
        })}
        {labels.map((label, i) => {
          const x0 = left + i * groupW + (groupW - barW * series.length) / 2;
          return (
            <g key={label}>
              {series.map((s, j) => {
                const v = s.values[i] ?? 0;
                const h = (plotH * v) / top;
                return (
                  <rect key={s.name} x={x0 + j * barW} y={8 + plotH - h} width={barW - 2} height={Math.max(h, v > 0 ? 2 : 0)} rx={3} fill={s.color}>
                    <title>{`${label} · ${s.name}: ${v}`}</title>
                  </rect>
                );
              })}
              {(labels.length <= 14 ? i % 2 === 0 : i % 4 === 0) && (
                <text x={left + i * groupW + groupW / 2} y={height - 6} textAnchor="middle" fontSize="10" fill="rgb(var(--n-400))">{label}</text>
              )}
            </g>
          );
        })}
      </svg>
      <div className="mt-2 flex flex-wrap gap-4">
        {series.map((s) => (
          <span key={s.name} className="inline-flex items-center gap-2 text-xs font-semibold text-vivugo-neutral-600">
            <span className="h-2.5 w-2.5 rounded-full" style={{ background: s.color }} /> {s.name}
          </span>
        ))}
      </div>
    </div>
  );
}

/** Donut with centered total. */
export function Donut({ parts, size = 180, center, caption }: { parts: Array<{ label: string; value: number; color: string }>; size?: number; center: ReactNode; caption?: string }) {
  const total = parts.reduce((sum, p) => sum + p.value, 0);
  const r = 70;
  const c = 2 * Math.PI * r;
  let offset = 0;
  return (
    <div className="relative mx-auto" style={{ width: size, height: size }}>
      <svg viewBox="0 0 180 180" className="h-full w-full -rotate-90">
        <circle cx="90" cy="90" r={r} fill="none" stroke="rgb(var(--n-100))" strokeWidth="22" />
        {total > 0 &&
          parts.map((p) => {
            const len = (p.value / total) * c;
            const el = <circle key={p.label} cx="90" cy="90" r={r} fill="none" stroke={p.color} strokeWidth="22" strokeDasharray={`${Math.max(len - 2, 0)} ${c}`} strokeDashoffset={-offset} strokeLinecap="butt"><title>{`${p.label}: ${p.value}`}</title></circle>;
            offset += len;
            return el;
          })}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center px-6 text-center">
        <span className="max-w-full truncate text-xl font-extrabold text-vivugo-neutral-900">{center}</span>
        {caption && <span className="text-[0.5625rem] font-extrabold uppercase tracking-[0.14em] text-vivugo-neutral-400">{caption}</span>}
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
