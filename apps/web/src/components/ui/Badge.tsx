import type { ReactNode } from 'react';

const TONE = {
  neutral: 'bg-soft text-muted',
  ready: 'bg-soft text-accent',
  warn: 'bg-bg text-warn border border-warn',
  error: 'bg-bg text-error border border-error',
} as const;

export function Badge({ tone = 'neutral', children }: { tone?: keyof typeof TONE; children: ReactNode }) {
  return (
    <span className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-medium ${TONE[tone]}`}>
      {children}
    </span>
  );
}
