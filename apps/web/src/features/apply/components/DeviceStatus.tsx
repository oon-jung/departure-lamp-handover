'use client';

import type { DeviceEvent } from '@/lib/transport';
import { useDevice, eventTime } from '../hooks/useDevice';

const pad = (n: number) => String(n).padStart(2, '0');
function clock(ms: number | undefined): string {
  if (ms === undefined) return '--:--:--';
  const d = new Date(ms);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

const tri = (v: boolean | null) => (v === null ? '?' : v ? '1' : '0');

function summary(e: DeviceEvent): string {
  switch (e.evt) {
    case 'boot':
      return `fw ${e.fw}`;
    case 'state':
      return `${e.state}${e.remaining?.length ? ` · remaining ${e.remaining.join(',')}` : ''}`;
    case 'sensors':
      return `PIR ${tri(e.pir)} · 받침판 ${e.remaining.map(tri).join('')} · 문 ${tri(e.door)}`;
    case 'log':
      return `${e.level} ${e.msg}`;
    case 'keyframe':
      return '';
  }
}

export function DeviceStatus() {
  const { events } = useDevice();
  const newestFirst = [...events].reverse();

  // Consecutive keyframes collapse into one row.
  const shown: { key: string; time?: number; evt: string; text: string; kf: number }[] = [];
  newestFirst.forEach((e, i) => {
    const last = shown[shown.length - 1];
    if (e.evt === 'keyframe') {
      if (last && last.kf > 0) {
        last.kf++;
        last.text = `키프레임 ${last.kf}개`;
      } else {
        shown.push({ key: `e-${i}`, time: eventTime(e), evt: 'keyframe', text: '키프레임 1개', kf: 1 });
      }
      return;
    }
    shown.push({ key: `e-${i}`, time: eventTime(e), evt: e.evt, text: summary(e), kf: 0 });
  });

  return (
    <details className="rounded-card border border-line bg-surface p-4">
      <summary className="flex min-h-[44px] cursor-pointer items-center text-sm font-semibold">이벤트 로그</summary>
      {shown.length === 0 ? (
        <p className="text-sm text-muted">아직 이벤트가 없어요</p>
      ) : (
        <ul className="mt-2 flex flex-col gap-1 font-mono text-xs">
          {shown.map((r) => (
            <li key={r.key} className="flex gap-3">
              <span className="text-muted">{clock(r.time)}</span>
              <span className="font-semibold">{r.evt}</span>
              <span>{r.text}</span>
            </li>
          ))}
        </ul>
      )}
    </details>
  );
}
