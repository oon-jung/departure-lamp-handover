'use client';

import { DEFAULT_CONFIG, SITUATIONS, type Intensity, type Situation } from '@lamp/schema';
import { Card } from '@/components/ui/Card';
import { Toggle } from '@/components/ui/Toggle';
import { useLampStore } from '@/store/useLampStore';
import { INTENSITY_LABELS, MOTION_ACTION_LABELS, SITUATION_LABELS } from '@/lib/labels';
import { Segmented } from './Segmented';

const STYLE_OPTIONS: { value: Intensity; label: string }[] = [
  { value: 'low', label: INTENSITY_LABELS.low },
  { value: 'medium', label: INTENSITY_LABELS.medium },
  { value: 'high', label: INTENSITY_LABELS.high },
];

export function AlertBehaviorTab() {
  const behaviors = useLampStore((s) => s.draft.behaviors);
  const updateDraft = useLampStore((s) => s.updateDraft);

  const setMotion = (s: Situation, on: boolean) =>
    updateDraft((c) => ({
      ...c,
      behaviors: {
        ...c.behaviors,
        [s]: { ...c.behaviors[s], motion: on ? DEFAULT_CONFIG.behaviors[s].motion : 'none' },
      },
    }));
  const setAllIntensity = (intensity: Intensity) =>
    updateDraft((c) => ({
      ...c,
      behaviors: {
        missingItem: { ...c.behaviors.missingItem, intensity },
        allReady: { ...c.behaviors.allReady, intensity },
        doorWarning: { ...c.behaviors.doorWarning, intensity },
      },
    }));

  const first = behaviors.missingItem.intensity;
  const shared = SITUATIONS.every((s) => behaviors[s].intensity === first) ? first : null;

  return (
    <div className="flex flex-col gap-4">
      <Card className="flex flex-col gap-2">
        <h2 className="text-lg font-bold">알림을 받을 상황</h2>
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-line text-muted">
              <th className="py-2 pr-4 font-medium">상황</th>
              <th className="py-2 pr-4 font-medium">램프 동작</th>
              <th className="py-2 font-medium">알림 받기</th>
            </tr>
          </thead>
          <tbody>
            {SITUATIONS.map((s) => (
              <tr key={s} className="border-b border-line">
                <td className="py-2 pr-4">{SITUATION_LABELS[s]}</td>
                <td className="py-2 pr-4">{MOTION_ACTION_LABELS[behaviors[s].motion]}</td>
                <td className="py-2">
                  <Toggle
                    checked={behaviors[s].motion !== 'none'}
                    onChange={(on) => setMotion(s, on)}
                    label={`${SITUATION_LABELS[s]} 알림`}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
      <Card className="flex flex-col gap-3">
        <h2 className="text-lg font-bold">움직임 스타일</h2>
        <Segmented options={STYLE_OPTIONS} value={shared} onChange={setAllIntensity} />
      </Card>
    </div>
  );
}
