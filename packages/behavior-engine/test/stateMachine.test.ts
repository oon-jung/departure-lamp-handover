import { describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG, SCENARIOS } from '@lamp/schema';
import type { LampConfig, Scenario, ScenarioEvent } from '@lamp/schema';
import { LampStateMachine } from '../src/index.js';
import type { MachineEvent, SensorSnapshot } from '../src/index.js';

function run(
  config: LampConfig,
  initialRemaining: [boolean, boolean, boolean],
  events: ScenarioEvent[],
  endMs: number,
  options?: { armed?: boolean },
): MachineEvent[] {
  const m = new LampStateMachine(config, options);
  const s: SensorSnapshot = { pir: false, remaining: [...initialRemaining], door: false };
  const out: MachineEvent[] = [];
  for (let t = 0; t <= endMs; t += 20) {
    for (const e of events) {
      if (e.tMs > t - 20 && e.tMs <= t) {
        if (e.type === 'pir') s.pir = e.value;
        else if (e.type === 'switch') s.remaining[e.index] = e.remaining;
        else s.door = e.open;
      }
    }
    out.push(...m.tick(t, { ...s, remaining: [...s.remaining] }));
  }
  return out;
}

const runScenario = (sc: Scenario, config: LampConfig = DEFAULT_CONFIG) =>
  run(config, sc.initialRemaining, sc.events, sc.endMs);

const near = (actual: number | undefined, expected: number) =>
  expect(Math.abs((actual ?? Infinity) - expected)).toBeLessThanOrEqual(20);

const stateAt = (ev: MachineEvent[], state: string, nth = 0) =>
  ev.filter((e) => e.type === 'state' && e.state === state)[nth]?.tMs;
const alerts = (ev: MachineEvent[], situation?: string) =>
  ev.filter(
    (e): e is Extract<MachineEvent, { type: 'alert' }> =>
      e.type === 'alert' && (!situation || e.situation === situation),
  );

describe('LampStateMachine', () => {
  it('missing keys: IDLE→CHECKING@500→MISSING@700 with gaze keys', () => {
    const ev = runScenario(SCENARIOS.ITEM_MISSING_KEYS);
    near(stateAt(ev, 'CHECKING'), 500);
    near(stateAt(ev, 'MISSING'), 700);
    const a = alerts(ev, 'missingItem')[0]!;
    near(a.tMs, 700);
    expect(a.gazeItem).toBe('keys');
    expect(a.remaining).toEqual(['keys']);
  });

  it('all packed: →ALL_READY@700 → IDLE after 400+2500+400', () => {
    const ev = runScenario(SCENARIOS.ALL_PACKED);
    near(stateAt(ev, 'ALL_READY'), 700);
    const a = alerts(ev, 'allReady')[0]!;
    expect(a.gazeItem).toBeNull();
    near(stateAt(ev, 'IDLE'), 4000);
  });

  it('door open during MISSING preempts to DOOR_WARNING then IDLE after 400+4000+400', () => {
    const ev = runScenario(SCENARIOS.DOOR_OPEN_WARNING);
    near(stateAt(ev, 'DOOR_WARNING'), 4000);
    const a = alerts(ev, 'doorWarning')[0]!;
    expect(a.gazeItem).toBe('keys');
    near(stateAt(ev, 'IDLE'), 8800);
  });

  it('pickup during alert: remaining→[] → ALL_READY alert at that tick', () => {
    const ev = runScenario(SCENARIOS.PICKUP_DURING_ALERT);
    near(stateAt(ev, 'ALL_READY'), 2500);
    near(alerts(ev, 'allReady')[0]?.tMs, 2500);
  });

  it('two missing: first alert gaze wallet, re-alert at 15000 gaze keys', () => {
    const ev = runScenario(SCENARIOS.TWO_MISSING_REPEAT);
    const a = alerts(ev, 'missingItem');
    expect(a[0]!.gazeItem).toBe('wallet');
    near(a[0]!.tMs, 700);
    expect(a[1]!.gazeItem).toBe('keys');
    near(a[1]!.tMs, 15700);
  });

  it('realert_waits_for_behavior_end', () => {
    const cfg: LampConfig = {
      ...DEFAULT_CONFIG,
      timing: { ...DEFAULT_CONFIG.timing, repeatIntervalMs: 1000 },
      behaviors: {
        ...DEFAULT_CONFIG.behaviors,
        missingItem: { ...DEFAULT_CONFIG.behaviors.missingItem, durationMs: 5000 },
      },
    };
    const ev = run(cfg, [false, true, false], [{ tMs: 500, type: 'pir', value: true }], 8000);
    const a = alerts(ev, 'missingItem');
    near(a[0]!.tMs, 700);
    near(a[1]!.tMs, 6500);
  });

  it('ignores_disabled_slots', () => {
    const cfg: LampConfig = {
      ...DEFAULT_CONFIG,
      items: DEFAULT_CONFIG.items.map((i) => (i.id === 'wallet' ? { ...i, enabled: false } : i)),
    };
    const ev = run(cfg, [true, false, false], [{ tMs: 500, type: 'pir', value: true }], 1500);
    near(stateAt(ev, 'ALL_READY'), 700);
    expect(alerts(ev, 'missingItem')).toHaveLength(0);
  });

  it('door_in_idle_with_remaining_warns', () => {
    const ev = run(
      DEFAULT_CONFIG,
      [false, true, false],
      [{ tMs: 1000, type: 'door', open: true }],
      2000,
    );
    near(stateAt(ev, 'DOOR_WARNING'), 1000);
    expect(alerts(ev, 'doorWarning')[0]!.gazeItem).toBe('keys');
  });

  it('door_with_nothing_remaining_ignored', () => {
    const ev = run(
      DEFAULT_CONFIG,
      [false, false, false],
      [{ tMs: 1000, type: 'door', open: true }],
      3000,
    );
    expect(ev).toEqual([]);
  });

  it('pir cooldown: second rising edge within 3000ms of returning to IDLE is ignored', () => {
    const ev = run(
      DEFAULT_CONFIG,
      [false, false, false],
      [
        { tMs: 500, type: 'pir', value: true },
        { tMs: 3000, type: 'pir', value: false },
        { tMs: 4500, type: 'pir', value: true }, // 500ms after IDLE@4000: ignored
        { tMs: 5000, type: 'pir', value: false },
        { tMs: 7500, type: 'pir', value: true }, // 3500ms after IDLE: accepted
      ],
      9000,
    );
    near(stateAt(ev, 'IDLE'), 4000);
    const checking = ev.filter((e) => e.type === 'state' && e.state === 'CHECKING');
    expect(checking).toHaveLength(2);
    near(checking[1]!.tMs, 7500);
  });

  it('presence timeout: MISSING → IDLE 20000ms after last pir true', () => {
    const ev = run(
      DEFAULT_CONFIG,
      [false, true, false],
      [
        { tMs: 500, type: 'pir', value: true },
        { tMs: 1000, type: 'pir', value: false },
      ],
      25000,
    );
    // last tick with pir true is t=980
    near(stateAt(ev, 'IDLE'), 980 + 20000);
  });

  it('disarmed machine emits nothing and stays IDLE', () => {
    const m = new LampStateMachine(DEFAULT_CONFIG, { armed: false });
    const out: MachineEvent[] = [];
    for (let t = 0; t <= 2000; t += 20) {
      out.push(...m.tick(t, { pir: t >= 500, remaining: [false, true, false], door: false }));
    }
    expect(out).toEqual([]);
    expect(m.state).toBe('IDLE');
  });

  it('gaze rotation continues from the last gazed item after the remaining list shrinks', () => {
    // alerts at 700 / 15700 / 30700 gaze wallet, keys, umbrella; wallet is taken at 31000.
    const ev = run(
      DEFAULT_CONFIG,
      [true, true, true],
      [
        { tMs: 500, type: 'pir', value: true },
        { tMs: 31000, type: 'switch', index: 0, remaining: false },
      ],
      61000,
    );
    const gaze = alerts(ev, 'missingItem').map((a) => a.gazeItem);
    // after umbrella the rotation wraps to keys, then umbrella: no repeat, no skip
    expect(gaze).toEqual(['wallet', 'keys', 'umbrella', 'keys', 'umbrella']);
  });
});

describe('partial pickup during MISSING (D4)', () => {
  const kinds = (ev: MachineEvent[], tMs: number) =>
    ev.filter((e) => e.tMs === tMs).map((e) => (e.type === 'state' ? e.state : e.situation));

  it('PARTIAL_PICKUP_DURING_ALERT: picking up the gazed item re-alerts toward the next item at that tick (D4)', () => {
    const ev = runScenario(SCENARIOS.PARTIAL_PICKUP_DURING_ALERT);
    const a = alerts(ev, 'missingItem');
    expect(a.map((x) => [x.gazeItem, x.tMs])).toEqual([['wallet', 700], ['keys', 2500], ['keys', 17500]]);
    // D4 resets the repeat timer: no alert at the old 15700
    expect(a.some((x) => x.tMs === 15700)).toBe(false);
    expect(a[1]!.remaining).toEqual(['keys']);
    const states = ev.filter(
      (e): e is Extract<MachineEvent, { type: 'state' }> => e.type === 'state' && e.state === 'MISSING',
    );
    expect(states.map((e) => [e.tMs, e.remaining])).toEqual([[700, ['wallet', 'keys']], [2500, ['keys']]]);
    // event order on the pickup tick: state first, then alert
    expect(ev.filter((e) => e.tMs === 2500).map((e) => e.type)).toEqual(['state', 'alert']);
  });

  it('picking up a non-gazed item keeps the running alert (OLED only)', () => {
    const ev = run(DEFAULT_CONFIG, [true, true, false], [
      { tMs: 500, type: 'pir', value: true },
      { tMs: 2500, type: 'switch', index: 1, remaining: false },
    ], 16000);
    const a = alerts(ev, 'missingItem');
    expect(a.map((x) => [x.gazeItem, x.tMs])).toEqual([['wallet', 700], ['wallet', 15700]]);
    expect(ev.find((e) => e.type === 'state' && e.tMs === 2500)).toMatchObject({ state: 'MISSING', remaining: ['wallet'] });
  });

  it('partial pickup after the motion ended re-alerts from rest and resets the timer', () => {
    const ev = run(DEFAULT_CONFIG, [true, true, false], [
      { tMs: 500, type: 'pir', value: true },
      { tMs: 8000, type: 'switch', index: 0, remaining: false },
    ], 24000);
    const a = alerts(ev, 'missingItem');
    expect(a.map((x) => [x.gazeItem, x.tMs])).toEqual([['wallet', 700], ['keys', 8000], ['keys', 23000]]);
  });

  it('door rise on the same tick as a partial pickup wins', () => {
    const ev = run(DEFAULT_CONFIG, [true, true, false], [
      { tMs: 500, type: 'pir', value: true },
      { tMs: 2500, type: 'switch', index: 0, remaining: false },
      { tMs: 2500, type: 'door', open: true },
    ], 4000);
    expect(kinds(ev, 2500)).toEqual(['DOOR_WARNING', 'doorWarning']);
    expect(alerts(ev, 'doorWarning')[0]!.gazeItem).toBe('keys');
  });
});
