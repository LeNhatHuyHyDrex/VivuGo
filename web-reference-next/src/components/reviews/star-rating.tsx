'use client';

import { cn } from '@/lib/utils';

const STARS = [1, 2, 3, 4, 5] as const;

/**
 * Read-only star rating. The numeric value stays visible next to the stars so the rating is never
 * conveyed by icon shape alone (a11y: colour/icon must not be the only signal).
 */
export function StarRating({ value, className }: { value: number; className?: string }) {
  const rounded = Math.round(value);
  return (
    <span className={cn('inline-flex items-center gap-1', className)}>
      <span aria-hidden="true" className="flex text-vivugo-gold-500">
        {STARS.map((star) => (
          <svg key={star} viewBox="0 0 24 24" className="h-4 w-4">
            <path
              d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9L12 3Z"
              className={star <= rounded ? 'fill-current' : 'fill-vivugo-neutral-200'}
            />
          </svg>
        ))}
      </span>
      <span className="text-sm font-semibold text-vivugo-neutral-900">{value.toFixed(1)}</span>
      <span className="sr-only">{value.toFixed(1)} trên 5 sao</span>
    </span>
  );
}

/** Interactive 1–5 star selector used by the review forms. */
export function StarRatingInput({
  value,
  onChange,
  disabled = false,
  id = 'rating',
}: {
  value: number;
  onChange: (value: number) => void;
  disabled?: boolean;
  id?: string;
}) {
  return (
    <div role="radiogroup" aria-label="Số sao" id={id} className="flex items-center gap-2">
      {STARS.map((star) => (
        <button
          key={star}
          type="button"
          role="radio"
          aria-checked={value === star}
          aria-label={`${star} sao`}
          disabled={disabled}
          onClick={() => onChange(star)}
          className={cn(
            'flex min-h-11 min-w-11 items-center justify-center rounded-lg text-lg font-semibold transition-colors',
            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-vivugo-teal-500',
            value >= star
              ? 'bg-vivugo-gold-100 text-vivugo-gold-700'
              : 'bg-vivugo-neutral-100 text-vivugo-neutral-500 hover:bg-vivugo-gold-50',
            disabled && 'cursor-not-allowed opacity-60'
          )}
        >
          {star}★
        </button>
      ))}
    </div>
  );
}
