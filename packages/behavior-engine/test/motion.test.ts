import { describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG, MOTION_CONSTANTS } from '@lamp/schema';
import type { BehaviorSpec, LampConfig, Situation } from '@lamp/schema';
import {
  behaviorTotalMs,
  buildMotion,
  ledAt,
  oledTextFor,
  resolveGaze,
  restPose,
} from '../src/index.js';

const C = MOTION_CONSTANTS;
const clone = (): LampConfig => structuredClone(DEFAULT_CONFIG);
const at = (kf: ReturnType<typeof buildMotion>, t: number) => {
  const k = kf.find((x) => x.tMs === t);
  if (!k) throw new Error(`no keyframe at ${t}`);
  return k;
};
function withSpec(sit: Situation, over: Partial<BehaviorSpec>): LampConfig {
  const c = clone();
  c.behaviors[sit] = { ...c.behaviors[sit], ...over };
  return c;
}

describe('gaze', () => {
  it('restPose and resolveGaze follow calibration', () => {
    const c = clone();
    expect(restPose(c)).toEqual({ pan: 90, tilt: 90 });
    expect(resolveGaze(c, 'allReady', null)).toEqual({ pan: 90, tilt: 90 });
    expect(resolveGaze(c, 'missingItem', null)).toEqual({ pan: 90, tilt: 110 });
    const keys = c.items.find((i) => i.id === 'keys')!;
    expect(resolveGaze(c, 'doorWarning', 'keys')).toEqual({
      pan: c.calibration.pan.slots[keys.switchIndex],
      tilt: 110,
    });
  });
});

describe('oledTextFor', () => {
  it('formats missing, all set, and null', () => {
    const c = clone();
    c.behaviors.missingItem.showReasonOnOled = true;
    c.behaviors.allReady.showReasonOnOled = true;
    c.behaviors.doorWarning.showReasonOnOled = false;
    const [a, b] = c.items.map((i) => i.id);
    const la = c.items.find((i) => i.id === a)!.oledLabel;
    const lb = c.items.find((i) => i.id === b)!.oledLabel;
    expect(oledTextFor(c, 'missingItem', [a!, b!])).toBe(`Missing:\n${la}\n${lb}`);
    expect(oledTextFor(c, 'allReady', [])).toBe('All set!');
    expect(oledTextFor(c, 'doorWarning', [a!])).toBeNull();
    c.behaviors.allReady.showReasonOnOled = false;
    expect(oledTextFor(c, 'allReady', [])).toBeNull();
  });
});

describe('buildMotion', () => {
  it('pointing at keys reaches slots[1]=90 and tilt down=110 at t=400 and holds until duration end', () => {
    const c = withSpec('missingItem', { motion: 'pointing', repeat: 1, intensity: 'medium' });
    const kf = buildMotion(c, 'missingItem', 'keys', 0, null);
    const slot = c.calibration.pan.slots[c.items.find((i) => i.id === 'keys')!.switchIndex];
    expect(at(kf, 0)).toMatchObject({ pan: 90, tilt: 90 });
    expect(at(kf, 200).tilt).toBeGreaterThan(90);
    expect(at(kf, 200).tilt).toBeLessThan(110);
    for (let t = 400; t <= 400 + c.behaviors.missingItem.durationMs; t += 20) {
      expect(at(kf, t)).toMatchObject({ pan: slot, tilt: 110 });
    }
  });

  it('pointing taps: repeat-1 taps at tapIntervalMs/speed, tapDeg*amp', () => {
    const c = withSpec('missingItem', { motion: 'pointing', repeat: 3, durationMs: 4000, intensity: 'medium' });
    const kf = buildMotion(c, 'missingItem', 'keys', 0, null);
    const tapMid = 400 + C.tapIntervalMs + C.tapMs / 2;
    expect(at(kf, tapMid).tilt).toBe(110 + C.tapDeg);
    expect(at(kf, tapMid + 400).tilt).toBe(110); // between taps
    expect(at(kf, 400 + 2 * C.tapIntervalMs + C.tapMs / 2).tilt).toBe(110 + C.tapDeg);
    expect(at(kf, 400 + 3 * C.tapIntervalMs + C.tapMs / 2).tilt).toBe(110); // no third tap
  });

  it('nodding on allReady: pan=user, tilt dips to rest+20*sign(down-rest)=110 at half-cycle (t=400+300)', () => {
    const c = withSpec('allReady', { motion: 'nodding', repeat: 2, durationMs: 1200, intensity: 'medium' });
    const kf = buildMotion(c, 'allReady', null, 0, null);
    expect(at(kf, 400)).toMatchObject({ pan: 90, tilt: 90 });
    expect(at(kf, 400 + 300)).toMatchObject({ pan: 90, tilt: 90 + C.nodDepthDeg });
    expect(at(kf, 400 + 600).tilt).toBe(90);
  });

  it('nodding sign flips when down < rest', () => {
    const c = withSpec('allReady', { motion: 'nodding', repeat: 2, durationMs: 1200, intensity: 'medium' });
    c.calibration.tilt = { rest: 90, down: 70 };
    const kf = buildMotion(c, 'allReady', null, 0, null);
    expect(at(kf, 700).tilt).toBe(70);
  });

  it('nodding intensity: amp scales depth, speed divides cycle', () => {
    const c = withSpec('allReady', { motion: 'nodding', repeat: 2, durationMs: 1200, intensity: 'low' });
    const kf = buildMotion(c, 'allReady', null, 0, null);
    const half = C.nodCycleMs / 0.8 / 2; // 375
    const near = at(kf, 400 + 380); // nearest tick to half-cycle 375
    expect(Math.abs(near.tilt - (90 + Math.round(C.nodDepthDeg * 0.6)))).toBeLessThanOrEqual(1);
    expect(Math.max(...kf.map((k) => k.tilt))).toBe(90 + Math.round(C.nodDepthDeg * 0.6));
    expect(half).toBe(375);
  });

  it('shaking high: amplitude 25*1.4=35 around gaze pan, half-cycle 250/1.3≈192ms', () => {
    const c = withSpec('missingItem', { motion: 'shaking', repeat: 2, durationMs: 2000, intensity: 'high' });
    const kf = buildMotion(c, 'missingItem', 'keys', 0, null);
    const main = kf.filter((k) => k.tMs >= 400 && k.tMs <= 2400);
    const max = main.reduce((a, b) => (b.pan > a.pan ? b : a));
    const min = main.reduce((a, b) => (b.pan < a.pan ? b : a));
    const half = C.shakeHalfCycleMs / 1.3;
    expect(Math.abs(max.pan - (90 + 35))).toBeLessThanOrEqual(1);
    expect(Math.abs(min.pan - (90 - 35))).toBeLessThanOrEqual(1);
    expect(Math.abs(max.tMs - (400 + half / 2))).toBeLessThanOrEqual(20);
    expect(Math.abs(min.tMs - (400 + (3 * half) / 2))).toBeLessThanOrEqual(20);
    // 2 full cycles = 4 half-cycles ≈ 768ms; afterwards holds gaze
    expect(at(kf, 400 + 1200).pan).toBe(90);
  });

  it('clamps_servo_angles', () => {
    const c = withSpec('missingItem', { motion: 'shaking', repeat: 2, durationMs: 2000, intensity: 'high' });
    c.calibration.pan.slots = [50, 170, 130];
    const kf = buildMotion(c, 'missingItem', 'keys', 0, null);
    expect(Math.max(...kf.map((k) => k.pan))).toBe(180);
    expect(Math.min(...kf.map((k) => k.pan))).toBeGreaterThanOrEqual(0);
    const d = clone();
    d.calibration.tilt = { rest: 90, down: 175 };
    d.behaviors.missingItem = { ...d.behaviors.missingItem, motion: 'nodding', intensity: 'high', repeat: 2 };
    const kf2 = buildMotion(d, 'missingItem', 'keys', 0, null);
    expect(Math.max(...kf2.map((k) => k.tilt))).toBe(180);
    for (const k of [...kf, ...kf2]) {
      expect(Number.isInteger(k.pan) && Number.isInteger(k.tilt) && Number.isInteger(k.led)).toBe(true);
    }
  });

  it('returns to rest pose and idle led by the last keyframe', () => {
    const c = clone();
    const kf = buildMotion(c, 'missingItem', 'keys', 1000, 'hi');
    const last = kf[kf.length - 1]!;
    expect(last).toMatchObject({ pan: 90, tilt: 90, led: c.idle.ledBrightness });
  });

  it('keyframes are exactly every 20ms from startMs to startMs+totalMs', () => {
    const c = clone();
    const total = behaviorTotalMs(c.behaviors.allReady);
    const kf = buildMotion(c, 'allReady', null, 1000, 'x');
    expect(kf[0]!.tMs).toBe(1000);
    expect(kf[kf.length - 1]!.tMs).toBe(1000 + total);
    expect(kf).toHaveLength(total / 20 + 1);
    kf.forEach((k, i) => {
      expect(k.tMs).toBe(1000 + i * 20);
      expect(k.oledText).toBe('x');
    });
  });

  it('led follows ledAt from t=0 through main, then eases to idle', () => {
    const c = withSpec('missingItem', { intensity: 'medium' });
    c.behaviors.missingItem.led = { brightness: 80, pattern: 'pulse' };
    const kf = buildMotion(c, 'missingItem', 'keys', 500, null);
    for (const rel of [0, 200, 600, 1000]) {
      expect(at(kf, 500 + rel).led).toBe(ledAt(c.behaviors.missingItem, rel));
    }
    const total = behaviorTotalMs(c.behaviors.missingItem);
    expect(at(kf, 500 + total).led).toBe(c.idle.ledBrightness);
  });

  const maxStep = (kf: ReturnType<typeof buildMotion>, axis: 'pan' | 'tilt') =>
    Math.max(...kf.slice(1).map((k, i) => Math.abs(k[axis] - kf[i]![axis])));

  it('repeat count exceeding durationMs is truncated to whole cycles (no mid-cycle step)', () => {
    // nod per-tick speed at medium: depth·π/cycle·tick = 20·π/600·20 ≈ 2.1°
    const nodTick = (C.nodDepthDeg * Math.PI * C.tickMs) / C.nodCycleMs;
    for (const durationMs of [500, 1000, 1500]) {
      const c = withSpec('allReady', { motion: 'nodding', repeat: 5, durationMs, intensity: 'medium' });
      const kf = buildMotion(c, 'allReady', null, 0, null);
      expect(maxStep(kf, 'tilt'), `durationMs ${durationMs}`).toBeLessThanOrEqual(2 * nodTick);
      // oscillation is over before main ends: tilt back at gaze (90) for the last main tick
      expect(at(kf, C.gazeMoveMs + durationMs - C.tickMs).tilt).toBe(90);
      expect(kf[kf.length - 1]!.tMs).toBe(behaviorTotalMs(c.behaviors.allReady));
    }
  });

  it('nodding shorter than one cycle plays one shortened cycle ending at gaze', () => {
    const c = withSpec('allReady', { motion: 'nodding', repeat: 5, durationMs: 500, intensity: 'medium' });
    const kf = buildMotion(c, 'allReady', null, 0, null);
    // the dip is visible (one compressed 500 ms nod), peak depth 20° at 250 ms into main
    expect(at(kf, C.gazeMoveMs + 260).tilt).toBeGreaterThanOrEqual(108);
    expect(at(kf, C.gazeMoveMs + 500).tilt).toBe(90);
  });

  it('shaking truncated to whole cycles has no step larger than twice its own speed', () => {
    const shakeTick = (C.shakeAmpDeg * 2 * Math.PI * C.tickMs) / (2 * C.shakeHalfCycleMs);
    const c = withSpec('doorWarning', { motion: 'shaking', repeat: 5, durationMs: 600, intensity: 'medium' });
    const kf = buildMotion(c, 'doorWarning', 'keys', 0, null);
    expect(maxStep(kf, 'pan')).toBeLessThanOrEqual(2 * shakeTick);
  });

  it('none holds gaze', () => {
    const c = withSpec('missingItem', { motion: 'none' });
    const kf = buildMotion(c, 'missingItem', 'keys', 0, null);
    expect(at(kf, 800)).toMatchObject({ pan: 90, tilt: 110 });
  });
});

describe('buildMotion from (D3)', () => {
  it('buildMotion from a non-rest pose starts there and reaches gaze at gazeMoveMs', () => {
    const c = withSpec('doorWarning', { motion: 'none' });
    const kf = buildMotion(c, 'doorWarning', 'keys', 1000, null, { pan: 50, tilt: 118 });
    expect(at(kf, 1000)).toMatchObject({ pan: 50, tilt: 118 });
    expect(at(kf, 1200)).toMatchObject({ pan: 70, tilt: 114 }); // ease(0.5) = 0.5
    expect(at(kf, 1400)).toMatchObject({ pan: 90, tilt: 110 });
    // LED follows the new spec from t=0 (design §3.3), not the previous frame
    expect(at(kf, 1000).led).toBe(ledAt(c.behaviors.doorWarning, 0));
  });

  it('buildMotion default from is the rest pose', () => {
    const c = clone();
    expect(buildMotion(c, 'missingItem', 'keys', 0, null)).toEqual(
      buildMotion(c, 'missingItem', 'keys', 0, null, restPose(c)),
    );
  });
});
