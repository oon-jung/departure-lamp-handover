import type { ButtonHTMLAttributes } from 'react';

const VARIANT = {
  primary: 'bg-accent text-surface hover:opacity-90',
  secondary: 'bg-surface text-ink border border-line hover:bg-soft',
  ghost: 'bg-transparent text-ink hover:bg-soft',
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
      className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-card font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${VARIANT[variant]} ${SIZE[size]} ${className}`}
    >
      {loading ? '처리 중…' : children}
    </button>
  );
}
