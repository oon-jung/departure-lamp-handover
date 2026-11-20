import { describe, expect, it } from 'vitest';
import { doorToRad, ledToIntensity, panToRad, tiltToRad } from '@/features/simulate/lib/pose';

describe('pose mapping', () => {
  it('maps servo degrees to radians', () => {
    expect(panToRad(90)).toBe(0);
    expect(panToRad(50)).toBeCloseTo(0.6981, 3);
    expect(tiltToRad(110)).toBeCloseTo(0.3491, 3);
    expect(doorToRad(true)).toBeCloseTo(1.2217, 3);
    expect(doorToRad(false)).toBe(0);
    expect(ledToIntensity(80)).toBe(0.8);
  });
});
