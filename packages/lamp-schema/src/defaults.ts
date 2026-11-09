import { LampConfigSchema, type LampConfig, type LampPlanInput } from './config.js';

export const DEFAULT_CONFIG: LampConfig = {
  schemaVersion: 1,
  name: '기본 설정',
  items: [
    { id: 'wallet', label: '지갑', oledLabel: 'Wallet', enabled: true, switchIndex: 0 },
    { id: 'keys', label: '열쇠', oledLabel: 'Keys', enabled: true, switchIndex: 1 },
    { id: 'umbrella', label: '우산', oledLabel: 'Umbrella', enabled: true, switchIndex: 2 },
  ],
  behaviors: {
    missingItem: {
      motion: 'pointing',
      intensity: 'medium',
      repeat: 2,
      durationMs: 5000,
      led: { brightness: 80, pattern: 'pulse' },
      showReasonOnOled: true,
    },
    allReady: {
      motion: 'nodding',
      intensity: 'medium',
      repeat: 2,
      durationMs: 2500,
      led: { brightness: 60, pattern: 'steady' },
      showReasonOnOled: true,
    },
    doorWarning: {
      motion: 'shaking',
      intensity: 'high',
      repeat: 3,
      durationMs: 4000,
      led: { brightness: 100, pattern: 'blink' },
      showReasonOnOled: true,
    },
  },
  timing: {
    checkDelayMs: 200,
    repeatIntervalMs: 15000,
    presenceTimeoutMs: 20000,
    pirCooldownMs: 3000,
  },
  idle: { ledBrightness: 30 },
  calibration: {
    pan: { rest: 90, user: 90, slots: [50, 90, 130] },
    tilt: { rest: 90, down: 110 },
  },
};

export function mergePlanIntoConfig(plan: LampPlanInput, current: LampConfig | null): LampConfig {
  return LampConfigSchema.parse({
    ...plan,
    schemaVersion: 1,
    calibration: current?.calibration ?? DEFAULT_CONFIG.calibration,
  });
}
