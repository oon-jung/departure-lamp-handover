import { describe, expect, it } from 'vitest';
import type { BehaviorSpec } from '@lamp/schema';
import { ledAt } from '../src/index.js';

const spec = (over: Partial<BehaviorSpec> & { pattern?: 'steady' | 'pulse' | 'blink'; brightness?: number }): BehaviorSpec => ({
  motion: 'none',
  intensity: over.intensity ?? 'medium',
  repeat: 1,
  durationMs: 2000,
  led: { brightness: over.brightness ?? 80, pattern: over.pattern ?? 'steady' },
  showReasonOnOled: false,
});

describe('ledAt', () => {
  it('steady returns brightness*ledScale', () => {
    expect(ledAt(spec({ pattern: 'steady' }), 500)).toBe(80);
    expect(ledAt(spec({ pattern: 'steady', intensity: 'high' }), 500)).toBe(80);
  });
  it('low intensity scales 80 to 56', () => {
    expect(ledAt(spec({ pattern: 'steady', intensity: 'low' }), 0)).toBe(56);
  });
  it('pulse is max at t=0 and pulseMinPct at half period', () => {
    const s = spec({ pattern: 'pulse' });
    expect(ledAt(s, 0)).toBe(80);
    expect(ledAt(s, 600)).toBe(20);
    expect(ledAt(s, 1200)).toBe(80);
  });
  it('blink medium toggles every 300 ms', () => {
    const s = spec({ pattern: 'blink' });
    expect(ledAt(s, 0)).toBe(80);
    expect(ledAt(s, 299)).toBe(80);
    expect(ledAt(s, 300)).toBe(0);
    expect(ledAt(s, 600)).toBe(80);
  });
  it('blink high toggles every 150 ms', () => {
    const s = spec({ pattern: 'blink', intensity: 'high' });
    expect(ledAt(s, 0)).toBe(80);
    expect(ledAt(s, 150)).toBe(0);
    expect(ledAt(s, 300)).toBe(80);
  });
  it('output is an integer within 0..100', () => {
    const v = ledAt(spec({ pattern: 'pulse', intensity: 'low', brightness: 77 }), 123);
    expect(Number.isInteger(v)).toBe(true);
    expect(v).toBeGreaterThanOrEqual(0);
    expect(v).toBeLessThanOrEqual(100);
  });
});
