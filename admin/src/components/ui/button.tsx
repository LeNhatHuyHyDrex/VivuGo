import { forwardRef, type ButtonHTMLAttributes } from 'react';
import { cn } from '@/lib/utils';

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
type ButtonSize = 'sm' | 'md' | 'lg';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  isLoading?: boolean;
}

const variants: Record<ButtonVariant, string> = {
  primary: 'bg-vivugo-teal-700 text-white hover:bg-vivugo-teal-800 active:bg-vivugo-teal-900 focus-visible:ring-vivugo-teal-500',
  secondary: 'border-2 border-vivugo-teal-700 text-vivugo-teal-700 hover:bg-vivugo-teal-50 active:bg-vivugo-teal-100 focus-visible:ring-vivugo-teal-500',
  ghost: 'text-vivugo-neutral-700 hover:bg-vivugo-neutral-100 active:bg-vivugo-neutral-200 focus-visible:ring-vivugo-teal-500',
  danger: 'bg-vivugo-red-500 text-white hover:bg-vivugo-red-700 active:bg-vivugo-red-700 focus-visible:ring-vivugo-red-500',
};

const sizes: Record<ButtonSize, string> = {
  sm: 'min-h-9 px-3 text-sm',
  md: 'min-h-12 px-5 text-base',
  lg: 'min-h-14 px-7 text-lg',
};

const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ variant = 'primary', size = 'md', isLoading = false, className, disabled, children, ...props }, ref) => (
    <button
      ref={ref}
      className={cn(
        'inline-flex items-center justify-center gap-2 rounded-lg font-semibold transition-colors duration-[160ms]',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2',
        'disabled:cursor-not-allowed disabled:opacity-50',
        variants[variant],
        sizes[size],
        className
      )}
      disabled={disabled || isLoading}
      aria-busy={isLoading}
      {...props}
    >
      {isLoading ? <span aria-live="polite">Đang xử lý…</span> : children}
    </button>
  )
);

Button.displayName = 'Button';
export default Button;
