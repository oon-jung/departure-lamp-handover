import { mkdirSync, writeFileSync } from 'node:fs';
import { DEFAULT_CONFIG, MOTION_CONSTANTS, SCENARIOS } from '@lamp/schema';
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
  // IDLE entered mid-motion: also sample the middle of the 400 ms ease to rest, so the vector
  // tells "truncate + ease" apart from "let the motion finish" (both are at rest 500 ms later).
  for (const s of tl.stateTransitions) {
    const k = tl.keyframes.find((x) => x.tMs === s.tMs);
    const atRest =
      k !== undefined &&
      k.pan === config.calibration.pan.rest &&
      k.tilt === config.calibration.tilt.rest &&
      k.led === config.idle.ledBrightness;
    if (s.state === 'IDLE' && !atRest) times.add(s.tMs + MOTION_CONSTANTS.returnMs / 2);
  }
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
for (const sid of ['PICKUP_DURING_ALERT', 'TWO_MISSING_REPEAT', 'PRESENCE_TIMEOUT_MID_MOTION'] as const) {
  vectors.push(makeVector(`${sid}__default`, structuredClone(DEFAULT_CONFIG), sid));
}
for (const v of vectors) {
  writeFileSync(new URL(`${v.id}.json`, outDir), JSON.stringify(v, null, 2) + '\n');
}
console.log(`wrote ${vectors.length} vectors`);
