import { mkdirSync, writeFileSync } from 'node:fs';
import { DEFAULT_CONFIG, SCENARIOS } from '@lamp/schema';
import type { LampConfig, ScenarioId } from '@lamp/schema';
import { buildTimeline } from '../src/timeline.js';
import type { Vector } from '../src/timeline.js';

const outDir = new URL('../../lamp-schema/vectors/', import.meta.url);
mkdirSync(outDir, { recursive: true });

function makeVector(id: string, config: LampConfig, scenarioId: ScenarioId): Vector {
  const scenario = SCENARIOS[scenarioId];
  const tl = buildTimeline(config, scenario);
  const times = new Set<number>();
  for (let t = 0; t <= scenario.endMs; t += 500) times.add(t);
  for (const s of tl.stateTransitions) times.add(s.tMs);
  const keyframes = tl.keyframes.filter((k) => times.has(k.tMs));
  return {
    id,
    config,
    scenario,
    tolerance: { angleDeg: 2, timeMs: 40 },
    expected: { stateTransitions: tl.stateTransitions, keyframes },
  };
}

const vectors: Vector[] = [];
for (const sid of ['ITEM_MISSING_KEYS', 'ALL_PACKED', 'DOOR_OPEN_WARNING'] as const) {
  for (const motion of ['pointing', 'nodding', 'shaking'] as const) {
    const config = structuredClone(DEFAULT_CONFIG);
    config.behaviors.missingItem.motion = motion;
    vectors.push(makeVector(`${sid}__${motion}`, config, sid));
  }
}
for (const sid of ['PICKUP_DURING_ALERT', 'TWO_MISSING_REPEAT'] as const) {
  vectors.push(makeVector(`${sid}__default`, structuredClone(DEFAULT_CONFIG), sid));
}
for (const v of vectors) {
  writeFileSync(new URL(`${v.id}.json`, outDir), JSON.stringify(v, null, 2) + '\n');
}
console.log(`wrote ${vectors.length} vectors`);
