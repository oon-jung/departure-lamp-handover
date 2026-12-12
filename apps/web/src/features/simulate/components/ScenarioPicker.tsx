'use client';

import { useState } from 'react';
import { SCENARIOS, type Scenario, type ScenarioId, type ItemSlot } from '@lamp/schema';
import { PlayIcon } from '@/components/Icons';
import { Button } from '@/components/ui/Button';
import { configuredPreset, needsTwoItems, presetLabel } from '../lib/configuredPreset';

export interface ScenarioPickerProps {
  loaded: string | null;
  items: ItemSlot[];
  target?: ItemSlot;
  onPlay(scenario: Scenario): void;
}

export function ScenarioPicker({ loaded, items, target, onPlay }: ScenarioPickerProps) {
  const [selected, setSelected] = useState<ScenarioId>('ITEM_MISSING_KEYS');
  const ids = Object.keys(SCENARIOS) as ScenarioId[];
  const available = ids.filter(id => id === 'ALL_PACKED' || (target && (!needsTwoItems(id) || items.length >= 2)));
  const choice = available.includes(selected) ? selected : available[0];
  return (
    <div className="flex flex-col gap-3">
      <div className="flex gap-2">
        <select
          aria-label="프리셋 시나리오"
          value={choice}
          onChange={(e) => setSelected(e.target.value as ScenarioId)}
          className="min-h-11 min-w-0 flex-1 rounded-card border border-line bg-surface px-3 text-sm transition focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/15"
        >
          {available.map((id) => (
            <option key={id} value={id}>
              {presetLabel(id, target)}
            </option>
          ))}
        </select>
        <Button variant="primary" onClick={() => onPlay(configuredPreset(choice, items, target))}>
          <PlayIcon size={14} />
          프리셋 재생
        </Button>
      </div>
      {loaded ? (
        <p className="inline-flex items-center gap-2 rounded-lg bg-soft/70 px-3 py-1.5 text-xs font-medium text-accent">
          <span aria-hidden="true" className="h-1.5 w-1.5 animate-pulse rounded-full bg-accent" />
          재생 중: {loaded}
        </p>
      ) : null}
    </div>
  );
}
