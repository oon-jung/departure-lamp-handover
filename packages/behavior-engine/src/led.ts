import { INTENSITY_SCALE, MOTION_CONSTANTS } from '@lamp/schema';
import type { BehaviorSpec } from '@lamp/schema';

const clampPct = (v: number): number => Math.min(100, Math.max(0, Math.round(v)));

export function ledAt(spec: BehaviorSpec, tSinceStartMs: number): number {
  const scale = INTENSITY_SCALE[spec.intensity];
  const max = spec.led.brightness * scale.led;
  switch (spec.led.pattern) {
    case 'steady':
      return clampPct(max);
    case 'pulse': {
      const min = Math.min(MOTION_CONSTANTS.pulseMinPct, max);
      const phase = (2 * Math.PI * tSinceStartMs) / MOTION_CONSTANTS.pulsePeriodMs;
      return clampPct(min + ((max - min) * (1 + Math.cos(phase))) / 2);
    }
    case 'blink': {
      const half = spec.intensity === 'high' ? MOTION_CONSTANTS.blinkHighMs : MOTION_CONSTANTS.blinkMs;
      return Math.floor(tSinceStartMs / half) % 2 === 0 ? clampPct(max) : 0;
    }
  }
}
