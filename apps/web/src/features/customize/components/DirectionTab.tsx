'use client';

import { useEffect, useState } from 'react';
import { Card } from '@/components/ui/Card';
import { useLampStore } from '@/store/useLampStore';
import { useDeviceStore } from '@/store/useDeviceStore';
import { SliderField } from './SliderField';

const PREVIEW_DEBOUNCE_MS = 300;

export function DirectionTab({
  onPreview,
}: { onPreview?(pose: { pan: number; tilt: number }): void } = {}) {
  const [selected, setSelected] = useState<0 | 1 | 2>(0);
  const items = useLampStore((s) => s.draft.items);
  const cal = useLampStore((s) => s.draft.calibration);
  const updateDraft = useLampStore((s) => s.updateDraft);
  const status = useDeviceStore((s) => s.status);
  const transport = useDeviceStore((s) => s.transport);
  const [preview, setPreview] = useState<{ pan: number; tilt: number } | null>(null);

  useEffect(() => {
    if (!preview || status !== 'connected' || !transport) return;
    const t = setTimeout(() => {
      try {
        void Promise.resolve(
          transport.send({ cmd: 'setServo', pan: preview.pan, tilt: preview.tilt }),
        ).catch(() => {});
      } catch {
        // 미리보기 전송 실패는 화면에 표시하지 않는다.
      }
    }, PREVIEW_DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [preview, status, transport]);

  const setPan = (pan: number, write: (c: typeof cal, v: number) => typeof cal) => {
    updateDraft((c) => ({ ...c, calibration: write(c.calibration, pan) }));
    setPreview({ pan, tilt: cal.tilt.down });
    onPreview?.({ pan, tilt: cal.tilt.down });
  };
  const setTilt = (
    tilt: number,
    write: (c: typeof cal, v: number) => typeof cal,
    pan = cal.pan.rest,
  ) => {
    updateDraft((c) => ({ ...c, calibration: write(c.calibration, tilt) }));
    const pose = { pan, tilt };
    setPreview(pose);
    onPreview?.(pose);
  };

  const slot = (i: 0 | 1 | 2) => (
    <SliderField
      key={i}
      label={`받침판 ${i + 1} 방향`}
      value={cal.pan.slots[i]}
      min={0}
      max={180}
      display={`${cal.pan.slots[i]}°`}
      onChange={(v) =>
        setPan(v, (c, x) => {
          const slots = [...c.pan.slots] as [number, number, number];
          slots[i] = x;
          return { ...c, pan: { ...c.pan, slots } };
        })
      }
    />
  );

  return (
    <div className="flex flex-col gap-4">
      <p className="rounded-card bg-soft px-4 py-3 text-sm">
        실물 램프를 연결하면 움직임을 바로 확인할 수 있어요.
      </p>
      <Card className="flex flex-1 flex-col gap-6">
        <label className="flex flex-col gap-2 text-xs text-faint">
          Target object
          <select
            aria-label="대상 물건"
            className="min-h-11 w-fit max-w-full rounded-lg border border-line bg-surface px-3 text-sm text-ink"
            value={selected}
            onChange={(event) => {
              const next = Number(event.target.value) as 0 | 1 | 2;
              setSelected(next);
              onPreview?.({ pan: cal.pan.slots[next], tilt: cal.tilt.down });
            }}
          >
            {([0, 1, 2] as const).map((index) => (
              <option key={index} value={index}>
                {items.find((item) => item.switchIndex === index)?.label ?? '미등록'} · 받침판{' '}
                {index + 1}
              </option>
            ))}
          </select>
        </label>
        <p className="text-sm text-muted">물건을 선택하고 램프가 바라보는 방향을 맞추세요.</p>
        <div className="grid gap-5 min-[1400px]:grid-cols-2">
          <div className="rounded-card bg-bg p-5">
            <p className="text-xs text-faint">Horizontal angle</p>
            <h2 className="text-sm font-semibold">좌우 방향</h2>
            <div aria-hidden="true" className="angle-dial">
              <span style={{ transform: `rotate(${cal.pan.slots[selected] - 90}deg)` }} />
            </div>
            {slot(selected)}
          </div>
          <div className="rounded-card bg-bg p-5">
            <p className="text-xs text-faint">Vertical angle</p>
            <h2 className="text-sm font-semibold">위아래 방향</h2>
            <div aria-hidden="true" className="angle-dial">
              <span style={{ transform: `rotate(${cal.tilt.down - 90}deg)` }} />
            </div>
            <SliderField
              label="물건을 볼 때 숙임"
              value={cal.tilt.down}
              min={0}
              max={180}
              display={`${cal.tilt.down}°`}
              onChange={(v) =>
                setTilt(
                  v,
                  (c, x) => ({ ...c, tilt: { ...c.tilt, down: x } }),
                  cal.pan.slots[selected],
                )
              }
            />
          </div>
        </div>
        <p className="text-xs text-muted">서보 각도 0°–180° 범위에서 조절해요.</p>
        <details className="border-t border-line pt-4">
          <summary className="min-h-11 cursor-pointer text-sm font-medium">
            사용자 방향과 기본 자세
          </summary>
          <div className="flex flex-col gap-5 pt-3">
            <SliderField
              label="사용자 방향"
              value={cal.pan.user}
              min={0}
              max={180}
              display={`${cal.pan.user}°`}
              onChange={(v) => setPan(v, (c, x) => ({ ...c, pan: { ...c.pan, user: x } }))}
            />
            <SliderField
              label="기본 자세 (좌우)"
              value={cal.pan.rest}
              min={0}
              max={180}
              display={`${cal.pan.rest}°`}
              onChange={(v) => setPan(v, (c, x) => ({ ...c, pan: { ...c.pan, rest: x } }))}
            />
            <SliderField
              label="기본 자세 (상하)"
              value={cal.tilt.rest}
              min={0}
              max={180}
              display={`${cal.tilt.rest}°`}
              onChange={(v) => setTilt(v, (c, x) => ({ ...c, tilt: { ...c.tilt, rest: x } }))}
            />
          </div>
        </details>
      </Card>
    </div>
  );
}
