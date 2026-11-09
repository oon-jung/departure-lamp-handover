import { describe, expect, it } from 'vitest';
import {
  DEFAULT_CONFIG,
  ItemSlotSchema,
  LampConfigSchema,
  LampPlanInputSchema,
  mergePlanIntoConfig,
} from '../src/index.js';

const parse = (c: unknown) => LampConfigSchema.safeParse(c).success;
const withMissing = (patch: object) => ({
  ...DEFAULT_CONFIG,
  behaviors: {
    ...DEFAULT_CONFIG.behaviors,
    missingItem: { ...DEFAULT_CONFIG.behaviors.missingItem, ...patch },
  },
});

describe('LampConfigSchema', () => {
  it('requires 20 ms multiples for durationMs', () => {
    expect(parse(withMissing({ durationMs: 4321 }))).toBe(false);
    expect(parse(withMissing({ durationMs: 4320 }))).toBe(true);
  });

  it('default config validates', () => expect(parse(DEFAULT_CONFIG)).toBe(true));

  it('bounds name to 20 characters (firmware buffer: 20 × 3 UTF-8 bytes + NUL)', () => {
    expect(parse({ ...DEFAULT_CONFIG, name: '가'.repeat(20) })).toBe(true);
    expect(parse({ ...DEFAULT_CONFIG, name: '가'.repeat(21) })).toBe(false);
  });

  it('bounds item label to 12 characters', () => {
    const slot = DEFAULT_CONFIG.items[0];
    expect(ItemSlotSchema.safeParse({ ...slot, label: '가'.repeat(12) }).success).toBe(true);
    expect(ItemSlotSchema.safeParse({ ...slot, label: '가'.repeat(13) }).success).toBe(false);
  });

  it('rejects non-ascii oledLabel', () =>
    expect(
      ItemSlotSchema.safeParse({ ...DEFAULT_CONFIG.items[0], oledLabel: '지갑' }).success,
    ).toBe(false));

  it('rejects oledLabel longer than 10', () =>
    expect(
      ItemSlotSchema.safeParse({ ...DEFAULT_CONFIG.items[0], oledLabel: 'ABCDEFGHIJK' }).success,
    ).toBe(false));

  it('rejects duplicate switchIndex', () =>
    expect(
      parse({
        ...DEFAULT_CONFIG,
        items: [DEFAULT_CONFIG.items[0], { ...DEFAULT_CONFIG.items[1], switchIndex: 0 }],
      }),
    ).toBe(false));

  it('rejects 4 items and 0 items', () => {
    const extra = { ...DEFAULT_CONFIG.items[0], id: 'earbuds' };
    expect(parse({ ...DEFAULT_CONFIG, items: [...DEFAULT_CONFIG.items, extra] })).toBe(false);
    expect(parse({ ...DEFAULT_CONFIG, items: [] })).toBe(false);
  });

  it('rejects out-of-range numbers', () => {
    expect(parse(withMissing({ durationMs: 499 }))).toBe(false);
    expect(parse(withMissing({ durationMs: 10001 }))).toBe(false);
    expect(parse(withMissing({ repeat: 0 }))).toBe(false);
    expect(parse(withMissing({ repeat: 6 }))).toBe(false);
    expect(parse({ ...DEFAULT_CONFIG, timing: { ...DEFAULT_CONFIG.timing, checkDelayMs: 3001 } })).toBe(false);
    expect(
      parse({
        ...DEFAULT_CONFIG,
        calibration: {
          ...DEFAULT_CONFIG.calibration,
          pan: { ...DEFAULT_CONFIG.calibration.pan, user: 181 },
        },
      }),
    ).toBe(false);
  });

  it('rejects unknown keys', () => expect(parse({ ...DEFAULT_CONFIG, extra: 1 })).toBe(false));
});

describe('LampPlanInputSchema', () => {
  it('has no calibration key', () =>
    expect(Object.keys(LampPlanInputSchema.shape)).not.toContain('calibration'));

  it('strips calibration and schemaVersion from a full config', () => {
    const plan = LampPlanInputSchema.parse(DEFAULT_CONFIG);
    expect(plan).not.toHaveProperty('calibration');
    expect(plan).not.toHaveProperty('schemaVersion');
  });
});

describe('mergePlanIntoConfig', () => {
  it('keeps current calibration', () => {
    const cur = {
      ...DEFAULT_CONFIG,
      calibration: {
        ...DEFAULT_CONFIG.calibration,
        pan: { ...DEFAULT_CONFIG.calibration.pan, user: 45 },
      },
    };
    const plan = LampPlanInputSchema.parse(DEFAULT_CONFIG);
    expect(mergePlanIntoConfig(plan, cur).calibration.pan.user).toBe(45);
  });

  it('falls back to default calibration when current is null', () => {
    const plan = LampPlanInputSchema.parse(DEFAULT_CONFIG);
    const merged = mergePlanIntoConfig(plan, null);
    expect(merged.calibration).toEqual(DEFAULT_CONFIG.calibration);
    expect(merged.schemaVersion).toBe(1);
  });
});
