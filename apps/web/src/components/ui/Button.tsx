import type { ButtonHTMLAttributes } from 'react';
import { SpinnerIcon } from '@/components/Icons';

const VARIANT = {
  primary:
    'bg-accent text-surface hover:bg-forest active:scale-[0.985]',
  secondary:
    'bg-surface text-ink border border-line hover:border-accent/40 hover:bg-soft/60 active:scale-[0.985]',
  ghost:
    'bg-transparent text-ink hover:bg-soft/80 active:scale-[0.985]',
} as const;

const SIZE = { md: 'px-4 text-sm', lg: 'px-6 text-base' } as const;

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: keyof typeof VARIANT;
  size?: keyof typeof SIZE;
  loading?: boolean;
}

export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled,
  className = '',
  children,
  ...rest
}: ButtonProps) {
  return (
    <button
      type="button"
      {...rest}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={`inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-lg font-semibold transition duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/45 focus-visible:ring-offset-2 focus-visible:ring-offset-bg disabled:cursor-not-allowed disabled:opacity-50 disabled:active:scale-100 ${VARIANT[variant]} ${SIZE[size]} ${className}`}
    >
      {loading ? (
        <>
          <SpinnerIcon size={16} />
          <span>처리 중…</span>
        </>
      ) : (
        children
      )}
    </button>
  );
}
