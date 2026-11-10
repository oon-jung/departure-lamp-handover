import { mkdirSync, writeFileSync } from 'node:fs';
import { MOTION_CONSTANTS, SCENARIOS } from '@lamp/schema';
import type { LampConfig, ScenarioId } from '@lamp/schema';
import { buildTimeline } from '../src/timeline.js';
import type { Vector } from '../src/timeline.js';
import { VECTOR_IDS, vectorConfig, vectorScenarioId } from '../src/vectorConfig.js';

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
for (const id of VECTOR_IDS) vectors.push(makeVector(id, vectorConfig(id), vectorScenarioId(id)));
for (const v of vectors) {
  writeFileSync(new URL(`${v.id}.json`, outDir), JSON.stringify(v, null, 2) + '\n');
}
console.log(`wrote ${vectors.length} vectors`);
