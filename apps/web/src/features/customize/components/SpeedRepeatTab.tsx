'use client';

import { LampConfigSchema, SITUATIONS, type LampConfig, type Situation } from '@lamp/schema';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { useLampStore } from '@/store/useLampStore';
import { SITUATION_LABELS } from '@/lib/labels';
import { SliderField } from './SliderField';

const seconds = (ms: number) => `${(ms / 1000).toFixed(1)}초`;
const NUMBER_INPUT = 'min-h-[44px] w-40 rounded-card border border-line bg-surface px-3 text-sm';

type TimingKey = keyof LampConfig['timing'];
const ADVANCED: { key: TimingKey; label: string }[] = [
  { key: 'checkDelayMs', label: '확인 지연 (ms)' },
  { key: 'presenceTimeoutMs', label: '자리 비움 판단 시간 (ms)' },
  { key: 'pirCooldownMs', label: '감지 대기 시간 (ms)' },
];

// 범위는 스키마(zod 검사)에서 읽는다. UI에 숫자를 복제하지 않는다.
function timingBounds(key: TimingKey): { min: number; max: number } {
  const field = LampConfigSchema.shape.timing.shape[key];
  return { min: field.minValue ?? 0, max: field.maxValue ?? Number.MAX_SAFE_INTEGER };
}

export function SpeedRepeatTab() {
  const behaviors = useLampStore((s) => s.draft.behaviors);
  const timing = useLampStore((s) => s.draft.timing);
  const updateDraft = useLampStore((s) => s.updateDraft);

  const patch = (s: Situation, p: { repeat?: number; durationMs?: number }) =>
    updateDraft((c) => ({ ...c, behaviors: { ...c.behaviors, [s]: { ...c.behaviors[s], ...p } } }));
  const setTiming = (key: TimingKey, v: number) =>
    updateDraft((c) => ({ ...c, timing: { ...c.timing, [key]: v } }));

  return (
    <div className="timing-panel flex flex-col divide-y divide-line rounded-card border border-line bg-surface p-6">
      {SITUATIONS.map((s) => {
        const b = behaviors[s];
        const name = SITUATION_LABELS[s];
        return (
          <Card key={s} role="group" aria-label={name} className="flex flex-col gap-4 rounded-none border-0 px-0 py-5">
            <h2 className="text-lg font-bold">{name}</h2>
            <div className="flex items-center justify-between gap-3 text-sm">
              <span className="font-medium">반복 횟수</span>
              <div className="flex items-center gap-2">
                <Button
                  variant="secondary"
                  aria-label={`${name} 반복 횟수 줄이기`}
                  disabled={b.repeat <= 1}
                  onClick={() => patch(s, { repeat: b.repeat - 1 })}
                >
                  −
                </Button>
                <span className="w-12 text-center font-semibold tabular-nums">{b.repeat}회</span>
                <Button
                  variant="secondary"
                  aria-label={`${name} 반복 횟수 늘리기`}
                  disabled={b.repeat >= 5}
                  onClick={() => patch(s, { repeat: b.repeat + 1 })}
                >
                  +
                </Button>
              </div>
            </div>
            <SliderField
              label="동작 길이"
              ariaLabel={`${name} 동작 길이`}
              value={b.durationMs}
              min={500}
              max={10000}
              step={20}
              display={seconds(b.durationMs)}
              onChange={(v) => patch(s, { durationMs: v })}
            />
          </Card>
        );
      })}
      <Card className="rounded-none border-0 px-0 py-5">
        <SliderField
          label="재알림 간격"
          value={timing.repeatIntervalMs}
          min={1000}
          max={120000}
          step={20}
          display={seconds(timing.repeatIntervalMs)}
          onChange={(v) => setTiming('repeatIntervalMs', v)}
        />
      </Card>
      <details className="bg-surface pt-4">
        <summary className="min-h-[44px] cursor-pointer text-lg font-bold">고급</summary>
        <div className="mt-3 flex flex-col gap-3">
          {ADVANCED.map(({ key, label }) => {
            const { min, max } = timingBounds(key);
            return (
              <label key={key} className="flex items-center justify-between gap-3 text-sm font-medium">
                {label}
                <input
                  type="number"
                  step={20}
                  min={min}
                  max={max}
                  className={NUMBER_INPUT}
                  value={timing[key]}
                  onChange={(e) => {
                    if (e.target.value !== '') setTiming(key, Number(e.target.value));
                  }}
                  onBlur={(e) => {
                    const n = Number(e.target.value);
                    const clamped = Math.min(max, Math.max(min, Number.isFinite(n) ? n : min));
                    if (clamped !== timing[key] || e.target.value === '') setTiming(key, clamped);
                  }}
                />
              </label>
            );
          })}
        </div>
      </details>
    </div>
  );
}
