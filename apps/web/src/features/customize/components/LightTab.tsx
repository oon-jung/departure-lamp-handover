'use client';

import { useState } from 'react';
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

export function LightTab({ onSelect }: { onSelect?(situation: Situation | undefined): void } = {}) {
  const [selected, setSelected] = useState<Situation | 'idle'>('missingItem');
  const behaviors = useLampStore((s) => s.draft.behaviors);
  const idle = useLampStore((s) => s.draft.idle.ledBrightness);
  const updateDraft = useLampStore((s) => s.updateDraft);

  const patch = (
    s: Situation,
    fn: (b: (typeof behaviors)[Situation]) => (typeof behaviors)[Situation],
  ) => updateDraft((c) => ({ ...c, behaviors: { ...c.behaviors, [s]: fn(c.behaviors[s]) } }));

  return (
    <Card className="flex min-h-[560px] flex-col gap-6 min-[1400px]:flex-row">
      <div className="flex shrink-0 flex-col gap-1 border-b border-line pb-4 min-[1400px]:w-48 min-[1400px]:border-r min-[1400px]:border-b-0 min-[1400px]:pr-4">
        <p className="mb-1 text-xs text-faint">Lighting state</p>
        <h2 className="mb-3 text-base font-bold">조명을 바꿀 상황</h2>
        {(['idle', ...SITUATIONS] as const).map((key) => (
          <button
            key={key}
            type="button"
            aria-pressed={selected === key}
            onClick={() => {
              setSelected(key);
              onSelect?.(key === 'idle' ? undefined : key);
            }}
            className={`flex min-h-16 cursor-pointer items-center gap-3 rounded-lg px-3 py-3 text-left text-sm transition ${selected === key ? 'bg-soft text-forest' : 'hover:bg-bg'}`}
          >
            <span
              aria-hidden="true"
              className={`h-2.5 w-2.5 shrink-0 rounded-full ${key === 'doorWarning' ? 'bg-error' : key === 'allReady' ? 'bg-accent' : key === 'missingItem' ? 'bg-gold' : 'border border-sage bg-bg'}`}
            />
            <span>
              <span className="block font-medium">
                {key === 'idle' ? '기다리는 중' : SITUATION_LABELS[key]}
              </span>
              <span className="text-xs text-muted">
                {key === 'idle' ? idle : behaviors[key].led.brightness}%
              </span>
            </span>
          </button>
        ))}
      </div>
      <div className="min-w-0 flex-1">
        {selected === 'idle' ? (
          <div className="flex flex-col gap-5">
            <p className="text-xs text-faint">Selected state</p>
            <h2 className="text-lg font-bold">기다리는 중</h2>
            <SliderField
              label="대기 밝기"
              value={idle}
              min={0}
              max={100}
              display={`${idle}%`}
              onChange={(v) =>
                updateDraft((c) => ({ ...c, idle: { ...c.idle, ledBrightness: v } }))
              }
            />
          </div>
        ) : (
          <div role="group" aria-label={SITUATION_LABELS[selected]} className="flex flex-col gap-6">
            <div>
              <p className="text-xs text-faint">Selected state</p>
              <h2 className="mt-1 text-lg font-bold">{SITUATION_LABELS[selected]}</h2>
            </div>
            <div className="border-y border-line py-5">
              <p className="mb-4 text-xs text-faint">LED brightness</p>
              <SliderField
                label="조명 밝기"
                ariaLabel={`${SITUATION_LABELS[selected]} 밝기`}
                value={behaviors[selected].led.brightness}
                min={0}
                max={100}
                display={`${behaviors[selected].led.brightness}%`}
                onChange={(v) =>
                  patch(selected, (x) => ({ ...x, led: { ...x.led, brightness: v } }))
                }
              />
            </div>
            <div>
              <p className="mb-3 text-sm font-medium">조명 패턴</p>
              <Segmented
                options={PATTERN_OPTIONS}
                value={behaviors[selected].led.pattern}
                onChange={(pattern) =>
                  patch(selected, (x) => ({ ...x, led: { ...x.led, pattern } }))
                }
              />
            </div>
            <div className="flex items-center justify-between gap-3 text-sm">
              <span>화면에 이유 표시</span>
              <Toggle
                checked={behaviors[selected].showReasonOnOled}
                onChange={(value) => patch(selected, (x) => ({ ...x, showReasonOnOled: value }))}
                label={`${SITUATION_LABELS[selected]} 화면에 이유 표시`}
              />
            </div>
          </div>
        )}
      </div>
    </Card>
  );
}
