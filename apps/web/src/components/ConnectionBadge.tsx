'use client';

import { useDeviceStore } from '@/store/useDeviceStore';
import { useLampStore } from '@/store/useLampStore';
import { deepEqual } from '@/store/selectors';

const LABEL = {
  disconnected: '시뮬레이션 모드 · 기기 연결 안 됨',
  unsupported: '시뮬레이션 모드 · 기기 연결 안 됨',
  connecting: '램프 연결 중',
  connected: '램프 연결됨',
} as const;

export function ConnectionBadge() {
  const status = useDeviceStore((s) => s.status);
  const appliedConfig = useDeviceStore((s) => s.appliedConfig);
  const config = useLampStore((s) => s.config);
  const differs = appliedConfig !== null && !deepEqual(appliedConfig, config);

  const dotClass = differs
    ? 'bg-warn'
    : status === 'connected'
      ? 'animate-pulse bg-accent'
      : status === 'connecting'
        ? 'animate-pulse bg-muted'
        : 'bg-muted/60';
  return (
    <span className={`inline-flex min-h-9 max-w-full items-center gap-2 rounded-lg border border-line bg-surface px-3 text-xs ${differs ? 'text-warn' : 'text-muted'}`}>
      <span aria-hidden="true" className={`h-2 w-2 rounded-full ${dotClass}`} />
      <span>{LABEL[status] + (differs ? ' · 기기와 다름' : '')}</span>
    </span>
  );
}
