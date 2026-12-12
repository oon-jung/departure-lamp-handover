import { MOTION_CONSTANTS, type Scenario, type ScenarioEvent } from '@lamp/schema';

export const SANDBOX_ENDMS = 30000;

export const SANDBOX_SCENARIO: Scenario = {
  id: 'SANDBOX',
  label: '대기',
  initialRemaining: [true, true, true],
  events: [],
  endMs: SANDBOX_ENDMS,
};

export type SituationButtonId =
  'approach' | 'keysMissing' | 'keysTaken' | 'allPacked' | 'doorOpen' | 'reset';

export const SITUATION_BUTTONS: { id: SituationButtonId; label: string }[] = [
  { id: 'approach', label: '접근 감지' },
  { id: 'keysMissing', label: '열쇠 누락' },
  { id: 'keysTaken', label: '열쇠 챙기기' },
  { id: 'allPacked', label: '모두 챙김' },
  { id: 'doorOpen', label: '문 열림 경고' },
  { id: 'reset', label: '대기로 초기화' },
];

export function eventsFor(id: Exclude<SituationButtonId, 'reset'>, tMs: number, itemSlot: 0 | 1 | 2 = 1): ScenarioEvent[] {
  switch (id) {
    case 'approach':
      return [{ type: 'pir', value: true, tMs }];
    case 'keysMissing':
      return [{ type: 'switch', index: itemSlot, remaining: true, tMs }];
    case 'keysTaken':
      return [{ type: 'switch', index: itemSlot, remaining: false, tMs }];
    case 'allPacked':
      return [
        { type: 'switch', index: 0, remaining: false, tMs },
        { type: 'switch', index: 1, remaining: false, tMs },
        { type: 'switch', index: 2, remaining: false, tMs },
      ];
    case 'doorOpen':
      return [{ type: 'door', open: true, tMs }];
  }
}

export function injectEvents(scenario: Scenario, events: ScenarioEvent[]): Scenario {
  const { tickMs } = MOTION_CONSTANTS;
  const injected = events.map((e) => ({ ...e, tMs: Math.floor(e.tMs / tickMs) * tickMs }));
  const merged = [...scenario.events, ...injected]
    .map((event, i) => ({ event, i }))
    .sort((a, b) => a.event.tMs - b.event.tMs || a.i - b.i)
    .map(({ event }) => event);
  const maxInjected = injected.reduce((m, e) => Math.max(m, e.tMs), -Infinity);
  return {
    ...scenario,
    initialRemaining: [...scenario.initialRemaining],
    events: merged,
    endMs: Math.max(scenario.endMs, maxInjected + 15000),
  };
}
