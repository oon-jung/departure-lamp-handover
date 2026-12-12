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
      <Card className="flex flex-1 flex-col gap-5">
        <div><p className="text-xs text-faint">Gesture behavior</p><h2 className="text-lg font-bold">알림을 받을 상황</h2></div>
        <div className="grid gap-4 min-[1400px]:grid-cols-3">
          {SITUATIONS.map(s => {
            const behavior = behaviors[s];
            const on = behavior.motion !== 'none';
            const gesture = on ? behavior.motion : DEFAULT_CONFIG.behaviors[s].motion;
            return <div key={s} className="min-w-0">
              <p className="mb-2 text-xs text-muted">상황 <span className="text-ink">{SITUATION_LABELS[s]}</span></p>
              <div className={`rounded-card border p-4 ${on ? 'border-accent bg-bg' : 'border-line bg-surface'}`}>
                <div aria-hidden="true" className="mb-3 h-[84px] rounded-lg bg-soft bg-contain bg-center bg-no-repeat" style={{ backgroundImage: `url(/design/gesture-${gesture}.svg)` }} />
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-forest">{MOTION_ACTION_LABELS[behavior.motion]}</p>
                  <Toggle checked={on} onChange={value => setMotion(s, value)} label={`${SITUATION_LABELS[s]} 알림`} />
                </div>
                <p className="text-xs text-muted">{behavior.repeat}회 · {behavior.durationMs / 1000}초</p>
              </div>
            </div>;
          })}
        </div>
        <div className="mt-1 border-t border-line pt-5">
          <p className="text-xs text-faint">Motion style</p><h2 className="mb-4 text-lg font-bold">움직임 스타일</h2>
          <Segmented options={STYLE_OPTIONS} value={shared} onChange={setAllIntensity} />
          <p className="mt-5 text-xs text-muted">모든 동작은 가속·감속을 적용해 0.4초 이상에 걸쳐 부드럽게 전환돼요.</p>
        </div>
      </Card>
    </div>
  );
}
