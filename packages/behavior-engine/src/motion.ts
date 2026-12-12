import { INTENSITY_SCALE, MOTION_CONSTANTS } from '@lamp/schema';
import type { BehaviorSpec, ItemId, ItemSlot, LampConfig, Situation } from '@lamp/schema';
import { resolveGaze, restPose } from './gaze.js';
import type { Pose } from './gaze.js';
import { ledAt } from './led.js';
import { behaviorTotalMs } from './stateMachine.js';
import type { Keyframe } from './types.js';

export { oledTextFor } from './gaze.js';

const ease = (t: number): number => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
const lerp = (a: number, b: number, f: number): number => a + (b - a) * f;
const angle = (v: number): number => Math.min(180, Math.max(0, Math.round(v)));

/**
 * Whole-cycle truncation (design §11 decision): play min(repeat, floor(durationMs / cycleMs))
 * complete cycles so the oscillation always ends at the gaze pose, never mid-cycle. If not even
 * one cycle fits (durationMs < cycleMs), play ONE shortened cycle stretched to durationMs: the
 * motion stays visible and still ends at gaze. Returns the cycle length actually used and the
 * end of the oscillation (ms into main).
 */
function wholeCycles(
  repeat: number,
  durationMs: number,
  cycleMs: number,
): { cycle: number; end: number } {
  const cycles = Math.min(repeat, Math.floor(durationMs / cycleMs));
  if (cycles === 0) return { cycle: durationMs, end: durationMs };
  return { cycle: cycleMs, end: cycles * cycleMs };
}

/** Pan/tilt offset (degrees, before clamping) at tMain ms into the main segment. */
function oscillation(
  spec: BehaviorSpec,
  tMain: number,
  sign: number,
): { dPan: number; dTilt: number } {
  const k = MOTION_CONSTANTS;
  const { amp, speed } = INTENSITY_SCALE[spec.intensity];
  const zero = { dPan: 0, dTilt: 0 };
  switch (spec.motion) {
    case 'nodding': {
      const { cycle, end } = wholeCycles(spec.repeat, spec.durationMs, k.nodCycleMs / speed);
      if (tMain >= end) return zero;
      const dip = (1 - Math.cos((2 * Math.PI * tMain) / cycle)) / 2;
      return { dPan: 0, dTilt: k.nodDepthDeg * amp * sign * dip };
    }
    case 'shaking': {
      const { cycle, end } = wholeCycles(
        spec.repeat,
        spec.durationMs,
        (2 * k.shakeHalfCycleMs) / speed,
      );
      if (tMain >= end) return zero;
      return { dPan: k.shakeAmpDeg * amp * Math.sin((2 * Math.PI * tMain) / cycle), dTilt: 0 };
    }
    case 'pointing': {
      const interval = k.tapIntervalMs / speed;
      const n = Math.floor(tMain / interval);
      if (n < 1 || n > spec.repeat - 1) return zero;
      const u = tMain - n * interval;
      // a tap that would extend past durationMs is cut
      if (u >= k.tapMs || n * interval + k.tapMs > spec.durationMs) return zero;
      return { dPan: 0, dTilt: k.tapDeg * amp * sign * Math.sin((Math.PI * u) / k.tapMs) };
    }
    case 'none':
      return zero;
  }
}

/**
 * Alert motion keyframes (design §11.1 D3): frame 0 is the `from` pose (the previous tick's pose
 * when preempting a running motion, rest otherwise); LED follows `ledAt(spec, 0)` from t=0 (§3.3).
 */
export function buildMotion(
  config: LampConfig,
  situation: Situation,
  gazeItem: ItemId | ItemSlot | null,
  startMs: number,
  oledText: string | null,
  from: Pose = restPose(config),
): Keyframe[] {
  const spec = config.behaviors[situation];
  const k = MOTION_CONSTANTS;
  const rest: Pose = restPose(config);
  const gaze = resolveGaze(config, situation, gazeItem);
  const sign = config.calibration.tilt.down >= config.calibration.tilt.rest ? 1 : -1;
  const total = behaviorTotalMs(spec);
  const mainEnd = k.gazeMoveMs + spec.durationMs;
  const ledAtMainEnd = ledAt(spec, mainEnd);
  const out: Keyframe[] = [];

  for (let t = 0; t <= total; t += k.tickMs) {
    let pan: number;
    let tilt: number;
    let led: number;
    if (t < k.gazeMoveMs) {
      const f = ease(t / k.gazeMoveMs);
      pan = lerp(from.pan, gaze.pan, f);
      tilt = lerp(from.tilt, gaze.tilt, f);
      led = ledAt(spec, t);
    } else if (t < mainEnd) {
      const o = oscillation(spec, t - k.gazeMoveMs, sign);
      pan = gaze.pan + o.dPan;
      tilt = gaze.tilt + o.dTilt;
      led = ledAt(spec, t);
    } else {
      const f = ease((t - mainEnd) / k.returnMs);
      pan = lerp(gaze.pan, rest.pan, f);
      tilt = lerp(gaze.tilt, rest.tilt, f);
      led = lerp(ledAtMainEnd, config.idle.ledBrightness, f);
    }
    out.push({
      tMs: startMs + t,
      pan: angle(pan),
      tilt: angle(tilt),
      led: Math.min(100, Math.max(0, Math.round(led))),
      oledText,
    });
  }
  return out;
}

/**
 * IDLE-entry splice (design §11 decision, vectors README): the running motion is cut and the
 * lamp eases from `from` (the frame shown on the IDLE entry tick) to the rest pose and
 * `idle.ledBrightness` over `MOTION_CONSTANTS.returnMs`. Frame 0 is `from` itself; the last
 * frame (startMs + returnMs) is exactly rest. oledText is null throughout (IDLE clears the OLED).
 */
export function buildReturnToRest(config: LampConfig, from: Keyframe, startMs: number): Keyframe[] {
  const k = MOTION_CONSTANTS;
  const rest: Pose = restPose(config);
  const out: Keyframe[] = [];
  for (let t = 0; t <= k.returnMs; t += k.tickMs) {
    const f = ease(t / k.returnMs);
    out.push({
      tMs: startMs + t,
      pan: angle(lerp(from.pan, rest.pan, f)),
      tilt: angle(lerp(from.tilt, rest.tilt, f)),
      led: Math.min(100, Math.max(0, Math.round(lerp(from.led, config.idle.ledBrightness, f)))),
      oledText: null,
    });
  }
  return out;
}
