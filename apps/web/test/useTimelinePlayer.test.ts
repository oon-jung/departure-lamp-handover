import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { DEFAULT_CONFIG, SCENARIOS } from '@lamp/schema';
import { useTimelinePlayer } from '@/features/simulate/hooks/useTimelinePlayer';

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date', 'performance'] });
  vi.stubGlobal('requestAnimationFrame', (cb: (t: number) => void) =>
    setTimeout(() => cb(performance.now()), 16),
  );
  vi.stubGlobal('cancelAnimationFrame', (id: number) => clearTimeout(id));
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function advance(ms: number) {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
}

describe('useTimelinePlayer', () => {
  it('starts in the sandbox, playing, at IDLE', () => {
    const { result } = renderHook(() => useTimelinePlayer(DEFAULT_CONFIG));
    expect(result.current.tMs).toBe(0);
    expect(result.current.state).toBe('IDLE');
    expect(result.current.isSandbox).toBe(true);
    expect(result.current.playing).toBe(true);
    expect(result.current.ended).toBe(false);
  });

  it('advances tMs with time', () => {
    const { result } = renderHook(() => useTimelinePlayer(DEFAULT_CONFIG));
    advance(200);
    expect(result.current.tMs).toBeGreaterThanOrEqual(150);
  });

  it('inject approach then keysMissing yields a MISSING alert', () => {
    const { result } = renderHook(() => useTimelinePlayer(DEFAULT_CONFIG));
    act(() => result.current.inject('keysMissing'));
    act(() => result.current.inject('approach'));
    advance(3000);
    expect(result.current.state).toBe('MISSING');
    expect(result.current.frame.tilt).toBeGreaterThan(90);
  });

  it('extends endMs so the injected alert can finish', () => {
    const { result } = renderHook(() => useTimelinePlayer(DEFAULT_CONFIG));
    act(() => result.current.seek(29900));
    act(() => result.current.inject('approach'));
    expect(result.current.timeline.endMs).toBeGreaterThan(30000);
    advance(3000);
    expect(result.current.state).toBe('MISSING');
    expect(result.current.playing).toBe(true);
  });

  it('reset returns to the sandbox at 0', () => {
    const { result } = renderHook(() => useTimelinePlayer(DEFAULT_CONFIG));
    act(() => result.current.loadScenario(SCENARIOS.ALL_PACKED));
    advance(500);
    act(() => result.current.reset());
    expect(result.current.isSandbox).toBe(true);
    expect(result.current.tMs).toBe(0);
    expect(result.current.playing).toBe(true);
  });

  it('loadScenario plays a preset and stops at endMs', () => {
    const { result } = renderHook(() => useTimelinePlayer(DEFAULT_CONFIG));
    act(() => result.current.loadScenario(SCENARIOS.ALL_PACKED));
    expect(result.current.isSandbox).toBe(false);
    advance(7000);
    expect(result.current.ended).toBe(true);
    expect(result.current.playing).toBe(false);
    expect(result.current.tMs).toBe(6000);
  });

  it('loop option wraps around', () => {
    const { result } = renderHook(() =>
      useTimelinePlayer(DEFAULT_CONFIG, { initial: SCENARIOS.ALL_PACKED, loop: true }),
    );
    advance(7000);
    expect(result.current.ended).toBe(false);
    expect(result.current.playing).toBe(true);
    expect(result.current.tMs).toBeLessThan(6000);
  });

  it('pause stops advancing', () => {
    const { result } = renderHook(() => useTimelinePlayer(DEFAULT_CONFIG));
    advance(200);
    act(() => result.current.pause());
    const t = result.current.tMs;
    advance(500);
    expect(result.current.tMs).toBe(t);
    expect(result.current.playing).toBe(false);
  });
});
