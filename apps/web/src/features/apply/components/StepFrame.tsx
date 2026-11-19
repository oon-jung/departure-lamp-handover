import type { ReactNode } from 'react';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';

export type StatusTone = 'neutral' | 'ready' | 'warn' | 'error';

export interface StepFrameProps {
  title: string;
  subtitle?: string;
  /** Secondary button at the top right. */
  action?: ReactNode;
  status: { tone: StatusTone; text: string };
  children: ReactNode;
  footer?: ReactNode;
}

/** Shared layout: title + top-right action + thin status bar + body card + bottom buttons. */
export function StepFrame({ title, subtitle, action, status, children, footer }: StepFrameProps) {
  return (
    <section className="flex flex-col gap-4">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold">{title}</h2>
          {subtitle ? <p className="mt-1 text-sm text-muted">{subtitle}</p> : null}
        </div>
        {action}
      </header>
      <Card className="flex items-center gap-3 py-3" role="status">
        <Badge tone={status.tone}>{status.tone === 'error' ? '오류' : status.tone === 'warn' ? '주의' : '상태'}</Badge>
        <span className="text-sm font-medium">{status.text}</span>
      </Card>
      <Card className="flex flex-col gap-3">{children}</Card>
      {footer ? <div className="flex flex-wrap justify-end gap-2">{footer}</div> : null}
    </section>
  );
}
