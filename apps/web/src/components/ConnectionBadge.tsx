'use client';

import { useDeviceStore } from '@/store/useDeviceStore';
import { useLampStore } from '@/store/useLampStore';
import { deepEqual } from '@/store/selectors';
import { Badge } from './ui/Badge';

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
  const tone = differs ? 'warn' : status === 'connected' ? 'ready' : 'neutral';
  return <Badge tone={tone}>{LABEL[status] + (differs ? ' · 기기와 다름' : '')}</Badge>;
}
