import { forwardRef, type InputHTMLAttributes } from 'react';
import { cn } from '@/lib/utils';

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  /** Shows error state (red border + message) */
  error?: string;
  /** Left icon element */
  leftIcon?: React.ReactNode;
  /** Right icon element (e.g., clear button, toggle) */
  rightIcon?: React.ReactNode;
  /** Label text — renders associated <label> element */
  label?: string;
  /** Helper text below input */
  helperText?: string;
}

/**
 * VivuGo Input component.
 * Accessible form input with label, error, helper text, and icon slots.
 */
const Input = forwardRef<HTMLInputElement, InputProps>(
  ({ className, error, leftIcon, rightIcon, label, helperText, id, ...props }, ref) => {
    const inputId = id || `input-${Math.random().toString(36).slice(2, 7)}`;
    const errorId = `${inputId}-error`;
    const helperId = `${inputId}-helper`;

    return (
      <div className="w-full">
        {label && (
          <label
            htmlFor={inputId}
            className="block text-sm font-medium text-vivugo-neutral-700 mb-1.5"
          >
            {label}
          </label>
        )}

        <div className="relative">
          {leftIcon && (
            <div className="absolute left-3 top-1/2 -translate-y-1/2 text-vivugo-neutral-400 pointer-events-none">
              {leftIcon}
            </div>
          )}

          <input
            ref={ref}
            id={inputId}
            className={cn(
              'w-full px-4 py-3 rounded-lg border bg-white text-vivugo-neutral-900',
              'placeholder:text-vivugo-neutral-400',
              'transition-colors duration-[160ms] ease-out',
              'focus:outline-none focus:ring-2 focus:ring-offset-0',
              // States
              error
                ? 'border-vivugo-red-500 focus:border-vivugo-red-500 focus:ring-vivugo-red-500/20'
                : 'border-vivugo-neutral-300 focus:border-vivugo-teal-500 focus:ring-vivugo-teal-500/20',
              // Accommodate icons
              leftIcon ? 'pl-10' : '',
              rightIcon ? 'pr-10' : '',
              'disabled:opacity-50 disabled:cursor-not-allowed disabled:bg-vivugo-neutral-50',
              className
            )}
            aria-invalid={error ? 'true' : undefined}
            aria-describedby={
              error
                ? errorId
                : helperText
                  ? helperId
                  : undefined
            }
            {...props}
          />

          {rightIcon && (
            <div className="absolute right-3 top-1/2 -translate-y-1/2 text-vivugo-neutral-400">
              {rightIcon}
            </div>
          )}
        </div>

        {error && (
          <p id={errorId} className="mt-1.5 text-sm text-vivugo-red-500" role="alert">
            {error}
          </p>
        )}

        {!error && helperText && (
          <p id={helperId} className="mt-1.5 text-sm text-vivugo-neutral-500">
            {helperText}
          </p>
        )}
      </div>
    );
  }
);

Input.displayName = 'Input';
export default Input;
