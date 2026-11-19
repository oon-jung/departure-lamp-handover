'use client';

import { SITUATIONS, type LedPattern, type Situation } from '@lamp/schema';
import { Card } from '@/components/ui/Card';
import { Toggle } from '@/components/ui/Toggle';
import { useLampStore } from '@/store/useLampStore';
import { PATTERN_LABELS, SITUATION_LABELS } from '@/lib/labels';
import { Segmented } from './Segmented';
import { SliderField } from './SliderField';

const PATTERN_OPTIONS: { value: LedPattern; label: string }[] = [
  { value: 'steady', label: PATTERN_LABELS.steady },
  { value: 'pulse', label: PATTERN_LABELS.pulse },
  { value: 'blink', label: PATTERN_LABELS.blink },
];

export function LightTab() {
  const behaviors = useLampStore((s) => s.draft.behaviors);
  const idle = useLampStore((s) => s.draft.idle.ledBrightness);
  const updateDraft = useLampStore((s) => s.updateDraft);

  const patch = (s: Situation, fn: (b: (typeof behaviors)[Situation]) => (typeof behaviors)[Situation]) =>
    updateDraft((c) => ({ ...c, behaviors: { ...c.behaviors, [s]: fn(c.behaviors[s]) } }));

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <SliderField
          label="대기 밝기"
          value={idle}
          min={0}
          max={100}
          display={`${idle}%`}
          onChange={(v) => updateDraft((c) => ({ ...c, idle: { ...c.idle, ledBrightness: v } }))}
        />
      </Card>
      {SITUATIONS.map((s) => {
        const b = behaviors[s];
        return (
          <Card key={s} role="group" aria-label={SITUATION_LABELS[s]} className="flex flex-col gap-3">
            <h2 className="text-lg font-bold">{SITUATION_LABELS[s]}</h2>
            <SliderField
              label="밝기"
              ariaLabel={`${SITUATION_LABELS[s]} 밝기`}
              value={b.led.brightness}
              min={0}
              max={100}
              display={`${b.led.brightness}%`}
              onChange={(v) => patch(s, (x) => ({ ...x, led: { ...x.led, brightness: v } }))}
            />
            <div className="flex flex-col gap-1">
              <p className="text-sm font-medium">패턴</p>
              <Segmented
                options={PATTERN_OPTIONS}
                value={b.led.pattern}
                onChange={(p) => patch(s, (x) => ({ ...x, led: { ...x.led, pattern: p } }))}
              />
            </div>
            <div className="flex items-center justify-between text-sm">
              <span className="font-medium">화면에 이유 표시</span>
              <Toggle
                checked={b.showReasonOnOled}
                onChange={(v) => patch(s, (x) => ({ ...x, showReasonOnOled: v }))}
                label={`${SITUATION_LABELS[s]} 화면에 이유 표시`}
              />
            </div>
          </Card>
        );
      })}
    </div>
  );
}
