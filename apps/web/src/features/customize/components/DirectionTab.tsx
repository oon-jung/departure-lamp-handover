'use client';

import { useEffect, useState } from 'react';
import { Card } from '@/components/ui/Card';
import { useLampStore } from '@/store/useLampStore';
import { useDeviceStore } from '@/store/useDeviceStore';
import { SliderField } from './SliderField';

const PREVIEW_DEBOUNCE_MS = 300;

export function DirectionTab() {
  const cal = useLampStore((s) => s.draft.calibration);
  const updateDraft = useLampStore((s) => s.updateDraft);
  const status = useDeviceStore((s) => s.status);
  const transport = useDeviceStore((s) => s.transport);
  const [preview, setPreview] = useState<{ pan: number; tilt: number } | null>(null);

  useEffect(() => {
    if (!preview || status !== 'connected' || !transport) return;
    const t = setTimeout(() => {
      try {
        void Promise.resolve(transport.send({ cmd: 'setServo', pan: preview.pan, tilt: preview.tilt })).catch(
          () => {},
        );
      } catch {
        // 미리보기 전송 실패는 화면에 표시하지 않는다.
      }
    }, PREVIEW_DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [preview, status, transport]);

  const setPan = (pan: number, write: (c: typeof cal, v: number) => typeof cal) => {
    updateDraft((c) => ({ ...c, calibration: write(c.calibration, pan) }));
    setPreview({ pan, tilt: cal.tilt.down });
  };
  const setTilt = (tilt: number, write: (c: typeof cal, v: number) => typeof cal) => {
    updateDraft((c) => ({ ...c, calibration: write(c.calibration, tilt) }));
    setPreview({ pan: cal.pan.rest, tilt });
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
      <p className="rounded-card bg-soft px-4 py-3 text-sm">실물 램프를 연결하면 움직임을 바로 확인할 수 있어요.</p>
      <Card className="flex flex-col gap-3">
        <h2 className="text-lg font-bold">물건 방향</h2>
        {slot(0)}
        {slot(1)}
        {slot(2)}
      </Card>
      <Card className="flex flex-col gap-3">
        <h2 className="text-lg font-bold">사용자 방향과 기본 자세</h2>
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
        <SliderField
          label="물건을 볼 때 숙임"
          value={cal.tilt.down}
          min={0}
          max={180}
          display={`${cal.tilt.down}°`}
          onChange={(v) => setTilt(v, (c, x) => ({ ...c, tilt: { ...c.tilt, down: x } }))}
        />
      </Card>
    </div>
  );
}
