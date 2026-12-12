import type { ItemId, LampConfig, Scenario, ScenarioEvent } from '@lamp/schema';
import { MOTION_CONSTANTS } from '@lamp/schema';
import { oledTextFor, restPose } from './gaze.js';
import { buildMotion, buildReturnToRest } from './motion.js';
import { LampStateMachine, remainingSlots } from './stateMachine.js';
import type { Keyframe, LampState, SensorSnapshot } from './types.js';

export interface Timeline {
  stateTransitions: { tMs: number; state: LampState; remaining: ItemId[] }[];
  keyframes: Keyframe[];
  endMs: number;
}

export interface Vector {
  id: string;
  config: LampConfig;
  scenario: Scenario;
  tolerance: { angleDeg: 2; timeMs: 40 };
  expected: {
    stateTransitions: Timeline['stateTransitions'];
    keyframes: Keyframe[];
  };
}

function applyEvent(snap: SensorSnapshot, e: ScenarioEvent): void {
  if (e.type === 'pir') snap.pir = e.value;
  else if (e.type === 'door') snap.door = e.open;
  else snap.remaining[e.index] = e.remaining;
}

export function buildTimeline(config: LampConfig, scenario: Scenario): Timeline {
  const step = MOTION_CONSTANTS.tickMs;
  const { endMs } = scenario;
  const count = Math.floor(endMs / step) + 1;
  const events = scenario.events
    .filter((e) => e.tMs <= endMs)
    .sort((a, b) => a.tMs - b.tMs);
  const snap: SensorSnapshot = {
    pir: false,
    remaining: [...scenario.initialRemaining] as [boolean, boolean, boolean],
    door: false,
  };
  const machine = new LampStateMachine(config);
  const rest = restPose(config);
  const stateTransitions: Timeline['stateTransitions'] = [];
  const motion: (Keyframe | null)[] = new Array<Keyframe | null>(count).fill(null);
  const stateAt: LampState[] = [];
  const missingTextAt: (string | null)[] = [];
  let next = 0;

  for (let i = 0; i < count; i++) {
    const t = i * step;
    while (next < events.length && (events[next] as ScenarioEvent).tMs <= t) {
      applyEvent(snap, events[next] as ScenarioEvent);
      next++;
    }
    const remaining = remainingSlots(config, snap.remaining);
    for (const ev of machine.tick(t, snap)) {
      if (ev.type === 'state') {
        stateTransitions.push({ tMs: ev.tMs, state: ev.state, remaining: ev.remaining });
        if (ev.state === 'IDLE') {
          // IDLE entry truncates whatever motion is running and eases to rest (README rule).
          // When the motion has already returned (ALL_READY/DOOR_WARNING end) this is a no-op.
          const from = motion[i] ?? {
            tMs: t,
            pan: rest.pan,
            tilt: rest.tilt,
            led: config.idle.ledBrightness,
            oledText: null,
          };
          const kfs = buildReturnToRest(config, from, t);
          for (let j = i; j < count; j++) motion[j] = kfs[j - i] ?? null;
        }
      } else {
        const prev = motion[i];
        const from = prev ? { pan: prev.pan, tilt: prev.tilt } : rest;
        const kfs = buildMotion(
          config,
          ev.situation,
          remaining.find(item => item.switchIndex === ev.gazeSlot) ?? null,
          t,
          oledTextFor(config, ev.situation, remaining),
          from,
        );
        for (let j = i; j < count; j++) motion[j] = kfs[j - i] ?? null;
      }
    }
    stateAt.push(machine.state);
    missingTextAt.push(oledTextFor(config, 'missingItem', remaining));
  }

  const keyframes: Keyframe[] = [];
  for (let i = 0; i < count; i++) {
    const t = i * step;
    const state = stateAt[i] as LampState;
    const m = motion[i];
    let oledText: string | null;
    if (state === 'MISSING') oledText = missingTextAt[i] as string | null;
    else if (state === 'IDLE') oledText = null;
    else oledText = m ? m.oledText : null;
    keyframes.push(
      m
        ? { ...m, oledText }
        : { tMs: t, pan: rest.pan, tilt: rest.tilt, led: config.idle.ledBrightness, oledText },
    );
  }
  return { stateTransitions, keyframes, endMs };
}
