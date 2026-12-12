import { describe, expect, it } from 'vitest';
import {
  SANDBOX_SCENARIO,
  SITUATION_BUTTONS,
  eventsFor,
  injectEvents,
} from '@/features/simulate/lib/sandbox';

describe('sandbox', () => {
  it('SANDBOX starts with all items at home and no events', () => {
    expect(SANDBOX_SCENARIO.initialRemaining).toEqual([true, true, true]);
    expect(SANDBOX_SCENARIO.events).toEqual([]);
    expect(SITUATION_BUTTONS.map((b) => b.label)).toEqual([
      '접근 감지', '열쇠 누락', '열쇠 챙기기', '모두 챙김', '문 열림 경고', '대기로 초기화',
    ]);
  });
  it('eventsFor maps each button to engine events', () => {
    expect(eventsFor('approach', 10)).toEqual([{ type: 'pir', value: true, tMs: 10 }]);
    expect(eventsFor('keysMissing', 10)).toEqual([{ type: 'switch', index: 1, remaining: true, tMs: 10 }]);
    expect(eventsFor('keysTaken', 10)).toEqual([{ type: 'switch', index: 1, remaining: false, tMs: 10 }]);
    expect(eventsFor('doorOpen', 10)).toEqual([{ type: 'door', open: true, tMs: 10 }]);
    const all = eventsFor('allPacked', 10);
    expect(all).toHaveLength(3);
    expect(all.map((e) => (e.type === 'switch' ? [e.index, e.remaining] : null))).toEqual([
      [0, false], [1, false], [2, false],
    ]);
  });
  it('injectEvents rounds tMs down to the tick and sorts', () => {
    const out = injectEvents(SANDBOX_SCENARIO, [
      { type: 'door', open: true, tMs: 2000 },
      { type: 'pir', value: true, tMs: 1234 },
    ]);
    expect(out.events.map((e) => e.tMs)).toEqual([1220, 2000]);
  });
  it('extends endMs so the injected alert can finish', () => {
    expect(injectEvents(SANDBOX_SCENARIO, eventsFor('approach', 29000)).endMs).toBe(44000);
    expect(injectEvents(SANDBOX_SCENARIO, eventsFor('approach', 100)).endMs).toBe(30000);
  });
  it('does not mutate the input scenario', () => {
    const events = [{ type: 'pir' as const, value: true, tMs: 100 }];
    const out = injectEvents(SANDBOX_SCENARIO, events);
    expect(SANDBOX_SCENARIO.events).toEqual([]);
    expect(SANDBOX_SCENARIO.endMs).toBe(30000);
    expect(out).not.toBe(SANDBOX_SCENARIO);
    expect(events).toHaveLength(1);
  });
});

it('injects the item button into the configured pad', () => {
  expect(eventsFor('keysTaken', 120, 0)).toEqual([{type: 'switch', index: 0, remaining: false, tMs: 120}]);
});
