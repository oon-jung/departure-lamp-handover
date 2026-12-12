import { describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG, SCENARIOS } from '@lamp/schema';
import type { Scenario, ScenarioId } from '@lamp/schema';
import { buildMotion, buildTimeline } from '../src/index.js';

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

  it('a new alert preempts the running motion from its current pose (D3)', () => {
    const t = buildTimeline(DEFAULT_CONFIG, scenario('DOOR_OPEN_WARNING'));
    // missing-item pointing motion still holds pan 90 / tilt 110 on the tick before
    expect(at(t, 3980)).toMatchObject({ pan: 90, tilt: 110 });
    // preempting tick: same pose, door-warning LED (blink high -> 100) already on
    expect(at(t, 4000)).toMatchObject({ pan: 90, tilt: 110, led: 100 });
    // door-warning gaze is pan 90 / tilt 110 too, so the 400 ms gaze move is a no-op: no tilt jump
    expect(at(t, 4200)).toMatchObject({ pan: 90, tilt: 110 });
    expect(at(t, 4400)).toMatchObject({ pan: 90, tilt: 110 });
    expect(at(t, 4500).pan).toBe(125);
    expect(at(t, 5000).pan).toBe(77);
  });

  // Per-tick step bounds (deg per 20 ms): shaking high 2*35*sin(pi*20/384.6) ~= 11.4 (+1 rounding);
  // tilt: nodding high 28*pi*20/461 ~= 3.8, gaze move <= (118-90)/10 = 2.8 (+1 rounding).
  const MAX_PAN_STEP_DEG = 13;
  const MAX_TILT_STEP_DEG = 6;

  it('no single tick jumps more than the motion primitives allow (D1, D3)', () => {
    for (const s of Object.values(SCENARIOS)) {
      for (const motion of ['pointing', 'nodding', 'shaking'] as const) {
        const c = structuredClone(DEFAULT_CONFIG);
        c.behaviors.missingItem.motion = motion;
        const t = buildTimeline(c, s);
        t.keyframes.slice(1).forEach((k, i) => {
          const p = t.keyframes[i]!;
          expect(Math.abs(k.pan - p.pan), `${s.id}/${motion} pan @${k.tMs}`).toBeLessThanOrEqual(MAX_PAN_STEP_DEG);
          expect(Math.abs(k.tilt - p.tilt), `${s.id}/${motion} tilt @${k.tMs}`).toBeLessThanOrEqual(MAX_TILT_STEP_DEG);
        });
      }
    }
  });

  it('PICKUP_DURING_ALERT: all-ready overlay replaces the missing motion', () => {
    const t = buildTimeline(DEFAULT_CONFIG, scenario('PICKUP_DURING_ALERT'));
    expect(at(t, 2500)).toMatchObject({ led: 60, oledText: 'All set!' });
  });

  it('PRESENCE_TIMEOUT_MID_MOTION: IDLE entry cuts the alert and eases to rest within 400 ms', () => {
    const t = buildTimeline(DEFAULT_CONFIG, scenario('PRESENCE_TIMEOUT_MID_MOTION'));
    expect(trans(t)).toEqual([
      ['CHECKING', 500],
      ['MISSING', 700],
      ['IDLE', 20980],
    ]);
    const idleMs = 20980;
    // still mid-alert (gaze held on keys) on the entry tick
    expect(at(t, idleMs)).toMatchObject({ pan: 90, tilt: 110, oledText: null });
    const rest = { pan: 90, tilt: 90, led: DEFAULT_CONFIG.idle.ledBrightness, oledText: null };
    // rest pose and idle LED reached 400 ms after entry (exact ±1 tick) and held to the end
    for (let ms = idleMs + 400 + 20; ms <= t.endMs; ms += 20) expect(at(t, ms)).toMatchObject(rest);
    expect(at(t, idleMs + 400)).toMatchObject(rest);
    // the ease is monotonic: no frame after entry is further from rest than the entry frame
    for (let ms = idleMs; ms < idleMs + 400; ms += 20) {
      expect(at(t, ms + 20).tilt).toBeLessThanOrEqual(at(t, ms).tilt);
      expect(at(t, ms).oledText).toBeNull();
    }
  });

  it('PARTIAL_PICKUP_DURING_ALERT: gaze moves wallet→keys over 400 ms, OLED list shrinks, no jump', () => {
    const t = buildTimeline(DEFAULT_CONFIG, scenario('PARTIAL_PICKUP_DURING_ALERT'));
    expect(trans(t)).toEqual([['CHECKING', 500], ['MISSING', 700], ['MISSING', 2500]]);
    expect(at(t, 2480)).toMatchObject({ pan: 50, tilt: 110, oledText: 'Missing:\nWallet\nKeys' });
    expect(at(t, 2500)).toMatchObject({ pan: 50, tilt: 110, oledText: 'Missing:\nKeys' });
    expect(at(t, 2700).pan).toBe(70);
    expect(at(t, 2900)).toMatchObject({ pan: 90, tilt: 110 });
    expect(at(t, 7900)).toMatchObject({ pan: 90, tilt: 110 }); // pointing holds to 2900 + 5000
    expect(at(t, 8300)).toMatchObject({ pan: 90, tilt: 90 }); // returned to rest, still MISSING
    expect(at(t, 8300).oledText).toBe('Missing:\nKeys');
  });

  it('preempting mid-oscillation starts from the old motion frame on that tick (D3 convention)', () => {
    const MAX_PAN_STEP_DEG = 13;
    // missingItem shaking low x5: cycle 500/0.8 = 625 ms, 5 cycles end at 1100 + 3125 = 4225 > 4000
    const c = structuredClone(DEFAULT_CONFIG);
    c.behaviors.missingItem = { ...c.behaviors.missingItem, motion: 'shaking', intensity: 'low', repeat: 5 };
    const t = buildTimeline(c, scenario('DOOR_OPEN_WARNING'));
    const old = buildMotion(c, 'missingItem', 'keys', 700, null);
    const oldAt = (ms: number) => old.find((k) => k.tMs === ms)!;
    expect(oldAt(4000).pan).not.toBe(oldAt(3980).pan);
    expect(at(t, 3980)).toMatchObject({ pan: oldAt(3980).pan, tilt: oldAt(3980).tilt });
    expect(at(t, 4000)).toMatchObject({ pan: oldAt(4000).pan, tilt: oldAt(4000).tilt, led: 100 });
    expect(Math.abs(at(t, 4020).pan - at(t, 4000).pan)).toBeLessThanOrEqual(MAX_PAN_STEP_DEG);
    expect(at(t, 4400)).toMatchObject({ pan: 90, tilt: 110 });
  });
});

it('aims at the remaining pad when two custom items share an item type', () => {
  const config: typeof DEFAULT_CONFIG = {
    ...DEFAULT_CONFIG,
    items: [
      { id: 'custom', label: '휴대폰', oledLabel: 'Phone', switchIndex: 0, enabled: true },
      { id: 'custom', label: '출입증', oledLabel: 'Badge', switchIndex: 2, enabled: true },
    ],
  };
  const timeline = buildTimeline(config, {
    ...SCENARIOS.PARTIAL_PICKUP_DURING_ALERT,
    initialRemaining: [true, false, true],
  });
  const frame = timeline.keyframes.find(f => f.tMs === 3100)!;
  expect(frame.oledText).toBe('Missing:\nBadge');
  expect(frame.pan).toBe(config.calibration.pan.slots[2]);
});
