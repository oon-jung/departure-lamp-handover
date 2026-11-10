import { describe, expect, it } from 'vitest';
import { SCENARIOS, ScenarioSchema } from '../src/index.js';

describe('SCENARIOS', () => {
  for (const [id, s] of Object.entries(SCENARIOS)) {
    it(`${id} parses with ascending events before endMs`, () => {
      expect(ScenarioSchema.safeParse(s).success).toBe(true);
      expect(s.id).toBe(id);
      const ts = s.events.map((e) => e.tMs);
      expect(ts).toEqual([...ts].sort((a, b) => a - b));
      for (const t of ts) expect(t).toBeLessThan(s.endMs);
    });
  }

  it('ITEM_MISSING_KEYS has only keys remaining', () =>
    expect(SCENARIOS.ITEM_MISSING_KEYS.initialRemaining).toEqual([false, true, false]));

  it('TWO_MISSING_REPEAT has two remaining', () =>
    expect(SCENARIOS.TWO_MISSING_REPEAT.initialRemaining).toEqual([true, true, false]));

  it('ALL_PACKED turns pir on @500 and off @3000', () =>
    expect(SCENARIOS.ALL_PACKED.events).toEqual([
      { tMs: 500, type: 'pir', value: true },
      { tMs: 3000, type: 'pir', value: false },
    ]));

  it('endMs values match the design table', () =>
    expect(Object.fromEntries(Object.entries(SCENARIOS).map(([k, s]) => [k, s.endMs]))).toEqual({
      ITEM_MISSING_KEYS: 8000,
      ALL_PACKED: 6000,
      DOOR_OPEN_WARNING: 12000,
      PICKUP_DURING_ALERT: 8000,
      TWO_MISSING_REPEAT: 24000,
      PRESENCE_TIMEOUT_MID_MOTION: 24000,
      PARTIAL_PICKUP_DURING_ALERT: 12000,
    }));
});
