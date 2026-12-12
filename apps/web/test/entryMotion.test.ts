import { expect, it } from 'vitest';
import { entryMotionAt } from '@/features/simulate/lib/entryMotion';
import { SANDBOX_SCENARIO } from '@/features/simulate/lib/sandbox';
import type { Scenario } from '@lamp/schema';

it('samples Blender approach and door actions at the scenario time, including interrupted motion', () => {
  const scenario: Scenario = {
    ...SANDBOX_SCENARIO,
    events: [
      { type: 'pir', value: true, tMs: 100 },
      { type: 'door', open: true, tMs: 2100 },
      { type: 'door', open: false, tMs: 2400 },
    ],
  };
  const sample = (t: number) => entryMotionAt(scenario, t);
  expect(sample(0).personSec).toBe(1 / 30);
  expect(sample(900).personSec).toBe(58 / 30);
  expect(sample(2100).personSec).toBe(82 / 30);
  expect(sample(2300).doorSec).toBeCloseTo(938 / 30);
  expect(sample(2400).doorSec).toBeCloseTo(1309.5 / 30);
  expect(sample(2800).doorSec).toBe(1320 / 30);
  expect(sample(900).personSec).toBe(58 / 30);
});
