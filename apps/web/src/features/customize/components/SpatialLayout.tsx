'use client';

import { useLampStore } from '@/store/useLampStore';

export function SpatialLayout() {
  const items = useLampStore((s) => s.draft.items);
  const calibration = useLampStore((s) => s.draft.calibration);
  return (
    <aside aria-label="물건 위치" className="rounded-card border border-line bg-surface p-6">
      <p className="text-xs text-faint">Spatial layout</p>
      <h2 className="mt-4 text-base font-bold">램프와 받침판 위치</h2>
      <div
        aria-hidden="true"
        className="my-6 h-56 bg-contain bg-center bg-no-repeat"
        style={{ backgroundImage: 'url(/design/spatial-layout.svg)' }}
      />
      <dl className="divide-y divide-line border-y border-line">
        {items.map((item, i) => (
          <div key={`${i}-${item.switchIndex}`} className="flex justify-between gap-3 py-3 text-sm">
            <dt>
              <span className="mr-3 text-faint">{i + 1}</span>
              {item.label} · 받침판 {item.switchIndex + 1}
            </dt>
            <dd className="font-semibold tabular-nums">
              {calibration.pan.slots[item.switchIndex]}°
            </dd>
          </div>
        ))}
      </dl>
      <p className="mt-4 text-xs text-muted">
        각도는 서보 기준이에요. 세부 설정 &gt; 물건 방향에서 조정해요.
      </p>
    </aside>
  );
}
