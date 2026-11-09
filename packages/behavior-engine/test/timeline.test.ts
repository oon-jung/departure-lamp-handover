import { describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG, SCENARIOS } from '@lamp/schema';
import type { Scenario, ScenarioId } from '@lamp/schema';
import { buildTimeline } from '../src/index.js';

const scenario = (id: string): Scenario => {
  return SCENARIOS[id as ScenarioId];
};
const at = (t: ReturnType<typeof buildTimeline>, ms: number) => {
  const k = t.keyframes.find((x) => x.tMs === ms);
  if (!k) throw new Error(`no keyframe at ${ms}`);
  return k;
};
const trans = (t: ReturnType<typeof buildTimeline>) =>
  t.stateTransitions.map((x) => [x.state, x.tMs]);

describe('buildTimeline', () => {
  it('ITEM_MISSING_KEYS: transitions, gaze pose and persistent oled', () => {
    const t = buildTimeline(DEFAULT_CONFIG, scenario('ITEM_MISSING_KEYS'));
    expect(trans(t)).toEqual([
      ['CHECKING', 500],
      ['MISSING', 700],
    ]);
    expect(at(t, 1100)).toMatchObject({ pan: 90, tilt: 110 });
    expect(at(t, 7000).oledText).toBe('Missing:\nKeys');
  });

  it('DOOR_OPEN_WARNING: DOOR_WARNING@4000, IDLE@8800, oled null after 8800', () => {
    const t = buildTimeline(DEFAULT_CONFIG, scenario('DOOR_OPEN_WARNING'));
    expect(t.stateTransitions.find((x) => x.state === 'DOOR_WARNING')?.tMs).toBe(4000);
    expect(t.stateTransitions.find((x) => x.state === 'IDLE')?.tMs).toBe(8800);
    for (const k of t.keyframes.filter((x) => x.tMs >= 8800)) expect(k.oledText).toBeNull();
  });

  it('ALL_PACKED: oled "All set!" during ALL_READY, null after IDLE', () => {
    const t = buildTimeline(DEFAULT_CONFIG, scenario('ALL_PACKED'));
    expect(at(t, 700).oledText).toBe('All set!');
    expect(at(t, 2000).oledText).toBe('All set!');
    expect(at(t, 3980).oledText).toBe('All set!');
    expect(at(t, 5000).oledText).toBeNull();
  });

  it('sorts_out_of_order_events', () => {
    const s = scenario('DOOR_OPEN_WARNING');
    const rev: Scenario = { ...s, events: [...s.events].reverse() };
    expect(buildTimeline(DEFAULT_CONFIG, rev)).toEqual(buildTimeline(DEFAULT_CONFIG, s));
  });

  it('ignores events after endMs', () => {
    const s = scenario('ITEM_MISSING_KEYS');
    const late: Scenario = {
      ...s,
      events: [...s.events, { tMs: s.endMs + 20, type: 'door', open: true }],
    };
    expect(buildTimeline(DEFAULT_CONFIG, late)).toEqual(buildTimeline(DEFAULT_CONFIG, s));
  });

  it('keyframes length === endMs/20 + 1 and tMs strictly increasing', () => {
    for (const s of Object.values(SCENARIOS)) {
      const t = buildTimeline(DEFAULT_CONFIG, s);
      expect(t.keyframes).toHaveLength(s.endMs / 20 + 1);
      t.keyframes.forEach((k, i) => expect(k.tMs).toBe(i * 20));
    }
  });

  it('a new alert preempts the running motion (door warning over missing-item)', () => {
    const t = buildTimeline(DEFAULT_CONFIG, scenario('DOOR_OPEN_WARNING'));
    // missing-item pointing motion would still hold pan 90 / tilt 110 here
    expect(at(t, 3980)).toMatchObject({ pan: 90, tilt: 110 });
    expect(at(t, 4000)).toMatchObject({ pan: 90, tilt: 90, led: 100 });
    expect(at(t, 4500).pan).toBe(125);
    expect(at(t, 5000).pan).toBe(77);
  });

  it('PICKUP_DURING_ALERT: all-ready overlay replaces the missing motion', () => {
    const t = buildTimeline(DEFAULT_CONFIG, scenario('PICKUP_DURING_ALERT'));
    expect(at(t, 2500)).toMatchObject({ led: 60, oledText: 'All set!' });
  });
});
