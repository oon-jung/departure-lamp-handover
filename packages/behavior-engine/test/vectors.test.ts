import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG, SCENARIOS } from '@lamp/schema';
import type { LampConfig, MotionType, ScenarioId } from '@lamp/schema';
import { buildTimeline } from '../src/index.js';
import type { Vector } from '../src/index.js';

const dir = new URL('../../lamp-schema/vectors/', import.meta.url);
const files = readdirSync(dir).filter((f) => f.endsWith('.json'));

/** Mirrors scripts/gen-vectors.ts: `<scenario>__<motion>` overrides missingItem.motion, `__default` keeps it. */
function expectedConfig(id: string): LampConfig {
  const config = structuredClone(DEFAULT_CONFIG);
  const suffix = id.split('__')[1];
  if (suffix !== undefined && suffix !== 'default') {
    config.behaviors.missingItem.motion = suffix as MotionType;
  }
  return config;
}

describe('golden vectors', () => {
  it('has 12 vector files', () => expect(files).toHaveLength(12));

  for (const f of files) {
    it(`${f} matches rebuilt timeline`, () => {
      const v = JSON.parse(readFileSync(new URL(f, dir), 'utf8')) as Vector;
      expect(`${v.id}.json`).toBe(f);
      // Drift guards: a changed preset or default without `pnpm gen` must fail here.
      expect(v.scenario).toEqual(SCENARIOS[v.scenario.id as ScenarioId]);
      expect(v.config).toEqual(expectedConfig(v.id));
      expect(v.expected.keyframes.length).toBeGreaterThan(0);

      const tl = buildTimeline(v.config, v.scenario);
      expect(tl.stateTransitions).toEqual(v.expected.stateTransitions);
      for (const e of v.expected.keyframes) {
        const k = tl.keyframes.find((x) => x.tMs === e.tMs);
        expect(k, `keyframe at ${e.tMs}`).toBeDefined();
        expect(Math.abs((k?.pan ?? 1e9) - e.pan)).toBeLessThanOrEqual(v.tolerance.angleDeg);
        expect(Math.abs((k?.tilt ?? 1e9) - e.tilt)).toBeLessThanOrEqual(v.tolerance.angleDeg);
        expect(k?.led).toBe(e.led);
        expect(k?.oledText).toBe(e.oledText);
      }
    });
  }
});
