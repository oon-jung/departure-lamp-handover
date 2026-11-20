'use client';

import { useState } from 'react';
import { SCENARIOS, type Scenario, type ScenarioId } from '@lamp/schema';
import { Button } from '@/components/ui/Button';
import { SCENARIO_LABELS } from '@/lib/labels';

export interface ScenarioPickerProps {
  value: string | null;
  onPlay(scenario: Scenario): void;
}

export function ScenarioPicker({ value, onPlay }: ScenarioPickerProps) {
  const [selected, setSelected] = useState<ScenarioId>('ITEM_MISSING_KEYS');
  const ids = Object.keys(SCENARIOS) as ScenarioId[];
  const loaded = value && value in SCENARIO_LABELS ? SCENARIO_LABELS[value as ScenarioId] : null;
  return (
    <div className="flex flex-col gap-3">
      <div className="flex gap-2">
        <select
          aria-label="프리셋 시나리오"
          value={selected}
          onChange={(e) => setSelected(e.target.value as ScenarioId)}
          className="min-h-11 flex-1 rounded-card border border-line bg-surface px-3 text-sm"
        >
          {ids.map((id) => (
            <option key={id} value={id}>
              {SCENARIO_LABELS[id]}
            </option>
          ))}
        </select>
        <Button variant="primary" onClick={() => onPlay(SCENARIOS[selected])}>
          프리셋 재생
        </Button>
      </div>
      {loaded ? <p className="text-sm text-muted">재생 중: {loaded}</p> : null}
    </div>
  );
}
