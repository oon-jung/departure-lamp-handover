export const MOTION_CONSTANTS = {
  tickMs: 20,
  gazeMoveMs: 400,
  returnMs: 400,
  nodDepthDeg: 20,
  nodCycleMs: 600,
  shakeAmpDeg: 25,
  shakeHalfCycleMs: 250,
  tapDeg: 8,
  tapMs: 200,
  tapIntervalMs: 1000,
  pulsePeriodMs: 1200,
  pulseMinPct: 20,
  blinkMs: 300,
  blinkHighMs: 150,
  debounceMs: 30,
} as const;

export const INTENSITY_SCALE = {
  low: { amp: 0.6, speed: 0.8, led: 0.7 },
  medium: { amp: 1.0, speed: 1.0, led: 1.0 },
  high: { amp: 1.4, speed: 1.3, led: 1.0 },
} as const;
