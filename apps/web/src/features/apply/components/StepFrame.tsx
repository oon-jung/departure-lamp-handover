import type { ReactNode } from 'react';
import { Badge } from '@/components/ui/Badge';

export type StatusTone = 'neutral' | 'ready' | 'warn' | 'error';

export interface StepFrameProps {
  title: string;
  subtitle?: string;
  action?: ReactNode;
  status: { tone: StatusTone; text: string };
  children: ReactNode;
  footer?: ReactNode;
}

export function StepFrame({ title, subtitle, action, status, children, footer }: StepFrameProps) {
  return (
    <section className="flex flex-col gap-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="page-title">{title}</h2>
          {subtitle && <p className="mt-2 text-[15px] text-muted">{subtitle}</p>}
        </div>
        {action}
      </header>
      <div className="grid overflow-hidden rounded-xl border border-line bg-surface lg:min-h-[650px] lg:grid-cols-[1.05fr_1fr]">
        <div className="flex min-h-64 flex-col justify-between gap-5 bg-forest p-8 text-on-dark lg:min-h-[650px]">
          <p className="text-xs tracking-wide text-on-dark-muted">Connection</p>
          <div
            role="img"
            aria-label="USB로 연결되는 PC와 ESP32 램프"
            className="min-h-48 w-full bg-contain bg-center bg-no-repeat lg:min-h-[300px]"
            style={{ backgroundImage: 'url(/design/connection.png)' }}
          />
          <p className="text-xs leading-relaxed text-on-dark-muted">
            USB 케이블 하나로 웹 앱과 램프가 연결돼요. 연결된 램프에 저장한 설정을 보내 보세요.
          </p>
        </div>
        <div className="flex min-w-0 flex-col gap-6 p-6 lg:p-10">
          <div role="status" className="flex flex-wrap items-center gap-2 text-sm">
            <Badge tone={status.tone}>
              {status.tone === 'error' ? '오류' : status.tone === 'warn' ? '주의' : '상태'}
            </Badge>
            <span>{status.text}</span>
          </div>
          <div className="flex flex-col gap-4">{children}</div>
          {footer && <div className="mt-auto flex flex-wrap justify-end gap-2 pt-8">{footer}</div>}
        </div>
      </div>
    </section>
  );
}
