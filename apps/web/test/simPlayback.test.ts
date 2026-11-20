import { describe, expect, it } from 'vitest';
import { buildTimeline } from '@lamp/behavior-engine';
import { DEFAULT_CONFIG, SCENARIOS } from '@lamp/schema';
import { doorAt, keyframeAt, pirAt, remainingAt, stateAt } from '@/features/simulate/lib/playback';

const tl = buildTimeline(DEFAULT_CONFIG, SCENARIOS.ITEM_MISSING_KEYS);

describe('playback lookup', () => {
  it('keyframeAt clamps to the first and last keyframe', () => {
    expect(keyframeAt(tl, -5)).toBe(tl.keyframes[0]);
    expect(keyframeAt(tl, 99999)).toBe(tl.keyframes[tl.keyframes.length - 1]);
  });
  it('keyframeAt picks the tick floor', () => {
    expect(keyframeAt(tl, 1010)).toBe(tl.keyframes[50]);
  });
  it('stateAt is IDLE before the first transition and MISSING after the alert', () => {
    expect(stateAt(tl, 0)).toBe('IDLE');
    expect(stateAt(tl, 2000)).toBe('MISSING');
  });
  it('remainingAt/doorAt/pirAt follow scenario events', () => {
    expect(doorAt(SCENARIOS.DOOR_OPEN_WARNING, 3999)).toBe(false);
    expect(doorAt(SCENARIOS.DOOR_OPEN_WARNING, 4000)).toBe(true);
    expect(remainingAt(SCENARIOS.PICKUP_DURING_ALERT, 2500)).toEqual([false, false, false]);
    expect(remainingAt(SCENARIOS.PICKUP_DURING_ALERT, 2499)).toEqual([false, true, false]);
    expect(pirAt(SCENARIOS.ITEM_MISSING_KEYS, 499)).toBe(false);
    expect(pirAt(SCENARIOS.ITEM_MISSING_KEYS, 500)).toBe(true);
  });
});
