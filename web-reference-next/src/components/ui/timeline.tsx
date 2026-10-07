import type { HTMLAttributes, ReactNode } from 'react';
import { cn } from '@/lib/utils';

export type TimelineItemState = 'default' | 'active' | 'replaced';

export interface TimelineItem {
  id: string;
  title: string;
  description?: string;
  meta?: string;
  state?: TimelineItemState;
  icon?: ReactNode;
}

interface TimelineProps extends HTMLAttributes<HTMLOListElement> {
  items: TimelineItem[];
}

const stateStyles: Record<TimelineItemState, string> = {
  default: 'border-vivugo-neutral-200 bg-vivugo-neutral-0',
  active: 'border-vivugo-teal-500 bg-vivugo-teal-50',
  replaced: 'border-vivugo-purple-300 bg-vivugo-purple-50',
};

const markerStyles: Record<TimelineItemState, string> = {
  default: 'border-vivugo-neutral-300 bg-vivugo-neutral-0 text-vivugo-neutral-500',
  active: 'border-vivugo-teal-700 bg-vivugo-teal-700 text-white',
  replaced: 'border-vivugo-purple-600 bg-vivugo-purple-600 text-white',
};

/** Itinerary timeline with explicit active/replaced diff states. */
export function Timeline({ items, className, ...props }: TimelineProps) {
  return (
    <ol className={cn('relative space-y-3', className)} {...props}>
      {items.map((item, index) => {
        const state = item.state ?? 'default';
        return (
          <li key={item.id} className="relative pl-10">
            {index < items.length - 1 && (
              <span
                aria-hidden="true"
                className="absolute left-[0.9rem] top-8 h-[calc(100%+0.75rem)] w-px bg-vivugo-neutral-200"
              />
            )}
            <span
              aria-hidden="true"
              className={cn(
                'absolute left-0 top-3 flex h-8 w-8 items-center justify-center rounded-full border-2 text-xs font-bold',
                markerStyles[state]
              )}
            >
              {item.icon ?? (index + 1)}
            </span>
            <div className={cn('rounded-xl border p-4 shadow-sm', stateStyles[state])}>
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                <h3 className="font-semibold text-vivugo-neutral-900">{item.title}</h3>
                {item.meta && <span className="text-xs text-vivugo-neutral-500">{item.meta}</span>}
              </div>
              {item.description && <p className="mt-1 text-sm text-vivugo-neutral-700">{item.description}</p>}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

export default Timeline;
