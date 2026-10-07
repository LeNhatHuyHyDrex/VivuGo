import { forwardRef, type ButtonHTMLAttributes } from 'react';
import { cn } from '@/lib/utils';

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'ai' | 'danger';
type ButtonSize = 'sm' | 'md' | 'lg';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  isLoading?: boolean;
  /** For icon-only buttons — adds square padding and hides text from screen readers when true */
  iconOnly?: boolean;
}

const variantStyles: Record<ButtonVariant, string> = {
  primary:
    'bg-vivugo-teal-700 text-white hover:bg-vivugo-teal-800 active:bg-vivugo-teal-900 focus-visible:ring-vivugo-teal-500',
  secondary:
    'border-2 border-vivugo-teal-700 text-vivugo-teal-700 hover:bg-vivugo-teal-50 active:bg-vivugo-teal-100 focus-visible:ring-vivugo-teal-500',
  ghost:
    'text-vivugo-neutral-700 hover:bg-vivugo-neutral-100 active:bg-vivugo-neutral-200 focus-visible:ring-vivugo-teal-500',
  ai:
    'bg-vivugo-purple-500 text-white hover:bg-vivugo-purple-600 active:bg-vivugo-purple-700 focus-visible:ring-vivugo-purple-500',
  danger:
    'bg-vivugo-red-500 text-white hover:bg-vivugo-red-700 active:bg-vivugo-red-900 focus-visible:ring-vivugo-red-500',
};

const sizeStyles: Record<ButtonSize, string> = {
  sm: 'px-3 py-1.5 text-sm gap-1.5',
  md: 'px-5 py-2.5 text-base gap-2',
  lg: 'px-7 py-3.5 text-lg gap-2.5',
};

/**
 * VivuGo Button component.
 * Uses design tokens; supports variants, sizes, loading state, and ref forwarding.
 */
const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      variant = 'primary',
      size = 'md',
      isLoading = false,
      iconOnly = false,
      className,
      disabled,
      children,
      ...props
    },
    ref
  ) => {
    return (
      <button
        ref={ref}
        className={cn(
          // Base: inline-flex, rounded, font-semibold, transition
          'inline-flex items-center justify-center rounded-lg font-semibold transition-colors',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2',
          'disabled:opacity-50 disabled:cursor-not-allowed',
          // Duration from motion tokens
          'duration-[160ms] ease-out',
          // Variant & size
          variantStyles[variant],
          sizeStyles[size],
          // Icon-only: square padding
          iconOnly && 'p-2.5',
          className
        )}
        disabled={disabled || isLoading}
        aria-busy={isLoading}
        {...props}
      >
        {isLoading ? (
          <>
            <svg
              className="animate-spin h-4 w-4"
              xmlns="http://www.w3.org/2000/svg"
              fill="none"
              viewBox="0 0 24 24"
              aria-hidden="true"
            >
              <circle
                className="opacity-25"
                cx="12"
                cy="12"
                r="10"
                stroke="currentColor"
                strokeWidth="4"
              />
              <path
                className="opacity-75"
                fill="currentColor"
                d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
              />
            </svg>
            <span className="sr-only">Đang xử lý…</span>
          </>
        ) : (
          children
        )}
      </button>
    );
  }
);

Button.displayName = 'Button';
export default Button;
