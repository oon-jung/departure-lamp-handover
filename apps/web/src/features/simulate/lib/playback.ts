import type { Keyframe, LampState, Timeline } from '@lamp/behavior-engine';
import { MOTION_CONSTANTS, type Scenario } from '@lamp/schema';

export function keyframeAt(timeline: Timeline, tMs: number): Keyframe {
  const last = timeline.keyframes.length - 1;
  const index = Math.min(Math.max(Math.floor(tMs / MOTION_CONSTANTS.tickMs), 0), last);
  return timeline.keyframes[index];
}

export function stateAt(timeline: Timeline, tMs: number): LampState {
  let state: LampState = 'IDLE';
  for (const transition of timeline.stateTransitions) {
    if (transition.tMs > tMs) break;
    state = transition.state;
  }
  return state;
}

function sortedUpTo(scenario: Scenario, tMs: number) {
  return scenario.events
    .map((event, i) => ({ event, i }))
    .filter(({ event }) => event.tMs <= tMs)
    .sort((a, b) => a.event.tMs - b.event.tMs || a.i - b.i)
    .map(({ event }) => event);
}

export function remainingAt(scenario: Scenario, tMs: number): [boolean, boolean, boolean] {
  const remaining: [boolean, boolean, boolean] = [...scenario.initialRemaining];
  for (const event of sortedUpTo(scenario, tMs)) {
    if (event.type === 'switch') remaining[event.index] = event.remaining;
  }
  return remaining;
}

export function doorAt(scenario: Scenario, tMs: number): boolean {
  let open = false;
  for (const event of sortedUpTo(scenario, tMs)) {
    if (event.type === 'door') open = event.open;
  }
  return open;
}

export function pirAt(scenario: Scenario, tMs: number): boolean {
  let value = false;
  for (const event of sortedUpTo(scenario, tMs)) {
    if (event.type === 'pir') value = event.value;
  }
  return value;
}
