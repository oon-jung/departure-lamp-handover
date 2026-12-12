import type { ReactNode } from 'react';

const TONE = {
  neutral: 'bg-soft text-muted border border-line/60',
  ready: 'bg-soft text-accent border border-accent/25',
  warn: 'bg-[#FDF6EC] text-warn border border-warn/40',
  error: 'bg-[#FDF1F0] text-error border border-error/40',
} as const;

export function Badge({ tone = 'neutral', children }: { tone?: keyof typeof TONE; children: ReactNode }) {
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${TONE[tone]}`}>
      {children}
    </span>
  );
}
