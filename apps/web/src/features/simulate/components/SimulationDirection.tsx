import { useState } from 'react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { SliderField } from '@/features/customize/components/SliderField';
import type { LampConfig } from '@lamp/schema';

export type ManualPose = { pan: number; tilt: number };

export function SimulationDirection({ draft, update, save, dirty, saveLabel, onPreview }: {
  draft: LampConfig;
  update(patch: (config: LampConfig) => LampConfig): void;
  save(): void;
  dirty: boolean;
  saveLabel: string;
  onPreview(pose: ManualPose): void;
}) {
  const [target, setTarget] = useState('rest');
  const { pan, tilt } = draft.calibration;
  const poseFor = (id: string) => ({
    pan: id === 'rest' ? pan.rest : id === 'user' ? pan.user : pan.slots[Number(id)],
    tilt: id === 'rest' || id === 'user' ? tilt.rest : tilt.down,
  });
  const pose = poseFor(target);

  function adjust(axis: keyof ManualPose, value: number) {
    update((c) => {
      const calibration = c.calibration;
      if (axis === 'tilt') {
        const key = target === 'rest' || target === 'user' ? 'rest' : 'down';
        return {
          ...c,
          calibration: { ...calibration, tilt: { ...calibration.tilt, [key]: value } },
        };
      }
      const next = { ...calibration.pan };
      if (target === 'rest' || target === 'user') next[target] = value;
      else {
        next.slots = [...next.slots];
        next.slots[Number(target)] = value;
      }
      return { ...c, calibration: { ...calibration, pan: next } };
    });
    onPreview({ ...pose, [axis]: value });
  }

  return (
    <Card className="flex flex-col gap-3">
      <h2 className="text-lg font-bold">램프 방향 조작</h2>
      <label className="flex flex-col gap-1 text-sm font-medium">
        조정할 방향
        <select
          value={target}
          className="rounded-card border border-line bg-surface p-2"
          onChange={(e) => {
            setTarget(e.target.value);
            onPreview(poseFor(e.target.value));
          }}
        >
          <option value="rest">기본 자세</option>
          <option value="user">사용자 방향</option>
          {draft.items.map((item) => (
            <option key={item.switchIndex} value={item.switchIndex}>
              {item.label} 받침판
            </option>
          ))}
        </select>
      </label>
      <SliderField
        label="좌우 각도"
        value={pose.pan}
        min={0}
        max={180}
        display={pose.pan + '°'}
        onChange={(v) => adjust('pan', v)}
      />
      <SliderField
        label={target === 'rest' || target === 'user' ? '기본 상하 각도' : '받침판 공통 숙임 각도'}
        value={pose.tilt}
        min={0}
        max={180}
        display={pose.tilt + '°'}
        onChange={(v) => adjust('tilt', v)}
      />
      <Button disabled={!dirty} onClick={save}>
        {saveLabel}
      </Button>
    </Card>
  );
}
