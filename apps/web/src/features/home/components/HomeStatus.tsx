'use client';

import { useLampStore } from '@/store/useLampStore';
import { useDeviceStore } from '@/store/useDeviceStore';
import { useHydrated } from '@/store/useHydrated';
import { STATE_LABELS } from '@/lib/labels';

export function HomeStatus() {
  const hydrated = useHydrated();
  const config = useLampStore((s) => s.config);
  const status = useDeviceStore((s) => s.status);
  const sensors = useDeviceStore((s) => s.sensors);
  const state = sensors?.state;
  const connected = hydrated && status === 'connected';
  const enabled = config?.items.filter((item) => item.enabled) ?? [];
  const known =
    sensors &&
    enabled.length > 0 &&
    enabled.every((item) => sensors.remaining[item.switchIndex] !== null);
  const objects =
    connected && known
      ? `남은 물건 ${enabled.filter((item) => sensors.remaining[item.switchIndex]).length}개`
      : connected
        ? '상태 확인 중'
        : '연결 후 확인';
  const rows = [
    [
      'Lamp',
      connected && state
        ? (STATE_LABELS[state as keyof typeof STATE_LABELS] ?? '상태 확인 중')
        : hydrated && config
          ? '대기 중'
          : '설정 전',
    ],
    ['Objects', objects],
    ['Device', connected ? 'USB 연결됨' : 'USB 연결 안 됨'],
  ];
  return (
    <dl className="flex flex-wrap gap-x-7 gap-y-2">
      {rows.map(([label, value]) => (
        <div key={label}>
          <dt className="text-xs tracking-wide text-faint">{label}</dt>
          <dd className="mt-0.5 text-sm font-medium text-muted">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
