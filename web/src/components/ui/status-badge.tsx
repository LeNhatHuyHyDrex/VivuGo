import type { HTMLAttributes, ReactNode } from 'react';
import { cn } from '@/lib/utils';

type StatusBadgeTone = 'success' | 'info' | 'warning' | 'error' | 'neutral' | 'source' | 'trust';

interface StatusBadgeProps extends HTMLAttributes<HTMLSpanElement> {
  tone?: StatusBadgeTone;
  icon?: ReactNode;
}

const toneStyles: Record<StatusBadgeTone, string> = {
  success: 'bg-vivugo-mint-50 text-vivugo-mint-700',
  info: 'bg-vivugo-sky-50 text-vivugo-sky-700',
  warning: 'bg-vivugo-amber-50 text-vivugo-amber-700',
  error: 'bg-vivugo-red-50 text-vivugo-red-700',
  neutral: 'bg-vivugo-neutral-100 text-vivugo-neutral-700',
  source: 'bg-vivugo-teal-50 text-vivugo-teal-700',
  trust: 'bg-vivugo-gold-50 text-vivugo-gold-700',
};

const defaultIcons: Record<StatusBadgeTone, string> = {
  success: '✓',
  info: 'i',
  warning: '!',
  error: '×',
  neutral: '○',
  source: '⌁',
  trust: '★',
};

/** Status always communicates with an icon and a label, never color alone. */
export function StatusBadge({ tone = 'neutral', icon, className, children, ...props }: StatusBadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold leading-4',
        toneStyles[tone],
        className
      )}
      {...props}
    >
      <span aria-hidden="true" className="flex h-4 w-4 items-center justify-center text-[0.7rem] font-bold">
        {icon ?? defaultIcons[tone]}
      </span>
      <span>{children}</span>
    </span>
  );
}

export default StatusBadge;
