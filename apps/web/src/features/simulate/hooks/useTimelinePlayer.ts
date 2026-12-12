import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { buildTimeline, type Keyframe, type LampState, type Timeline } from '@lamp/behavior-engine';
import type { LampConfig, Scenario } from '@lamp/schema';
import { doorAt, keyframeAt, remainingAt, stateAt } from '../lib/playback';
import { SANDBOX_SCENARIO, eventsFor, injectEvents, type SituationButtonId } from '../lib/sandbox';

export interface TimelinePlayer {
  scenario: Scenario;
  timeline: Timeline;
  tMs: number;
  playing: boolean;
  frame: Keyframe;
  state: LampState;
  remaining: [boolean, boolean, boolean];
  doorOpen: boolean;
  isSandbox: boolean;
  ended: boolean;
  play(): void;
  pause(): void;
  toggle(): void;
  seek(tMs: number): void;
  loadScenario(s: Scenario): void;
  inject(id: Exclude<SituationButtonId, 'reset'>, itemSlot?: 0 | 1 | 2): void;
  reset(): void;
}

export interface TimelinePlayerOptions {
  initial?: Scenario;
  loop?: boolean;
  autoplay?: boolean;
}

const MAX_STEP_MS = 250;

export function useTimelinePlayer(
  config: LampConfig,
  options: TimelinePlayerOptions = {},
): TimelinePlayer {
  const { initial = SANDBOX_SCENARIO, loop = false, autoplay = true } = options;
  const [scenario, setScenario] = useState<Scenario>(initial);
  const [rawT, setRawT] = useState(0);
  const [playing, setPlaying] = useState(autoplay);

  const timeline = useMemo(() => buildTimeline(config, scenario), [config, scenario]);
  const endMs = timeline.endMs;
  const tMs = Math.min(rawT, endMs);
  const ended = !loop && tMs >= endMs;

  // Mutable mirrors read by the rAF loop and the actions.
  const tRef = useRef(0);
  const endRef = useRef(endMs);
  const scenarioRef = useRef(scenario);
  useEffect(() => {
    endRef.current = endMs;
    scenarioRef.current = scenario;
  }, [endMs, scenario]);

  const setT = useCallback((t: number) => {
    tRef.current = t;
    setRawT(t);
  }, []);

  useEffect(() => {
    if (!playing) return;
    let last: number | null = null;
    let id = 0;
    const tick = (now: number) => {
      if (last === null) last = now;
      const dt = Math.min(Math.max(now - last, 0), MAX_STEP_MS);
      last = now;
      const end = endRef.current;
      let t = Math.min(tRef.current, end) + dt;
      let keepGoing = true;
      if (t >= end) {
        if (loop && end > 0) {
          t = t % end;
        } else {
          t = end;
          keepGoing = false;
          setPlaying(false);
        }
      }
      setT(t);
      if (keepGoing) id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [playing, loop, setT]);

  const play = useCallback(() => {
    if (tRef.current >= endRef.current && !loop) setT(0);
    setPlaying(true);
  }, [loop, setT]);
  const pause = useCallback(() => setPlaying(false), []);
  const toggle = useCallback(() => {
    if (playing) setPlaying(false);
    else play();
  }, [playing, play]);

  const seek = useCallback(
    (t: number) => {
      setT(Math.min(Math.max(t, 0), endRef.current));
    },
    [setT],
  );

  const loadScenario = useCallback(
    (s: Scenario) => {
      endRef.current = s.endMs;
      scenarioRef.current = s;
      setScenario(s);
      setT(0);
      setPlaying(true);
    },
    [setT],
  );

  const inject = useCallback(
    (id: Exclude<SituationButtonId, 'reset'>, itemSlot?: 0 | 1 | 2) => {
      const t = Math.min(tRef.current, endRef.current);
      const next = injectEvents(scenarioRef.current, eventsFor(id, t, itemSlot));
      scenarioRef.current = next;
      endRef.current = next.endMs;
      setScenario(next);
      setT(t);
      setPlaying(true);
    },
    [setT],
  );

  const reset = useCallback(() => loadScenario(SANDBOX_SCENARIO), [loadScenario]);

  const frame = useMemo(() => keyframeAt(timeline, tMs), [timeline, tMs]);
  const state = useMemo(() => stateAt(timeline, tMs), [timeline, tMs]);
  const remaining = useMemo(() => remainingAt(scenario, tMs), [scenario, tMs]);
  const doorOpen = useMemo(() => doorAt(scenario, tMs), [scenario, tMs]);

  return {
    scenario,
    timeline,
    tMs,
    playing,
    frame,
    state,
    remaining,
    doorOpen,
    isSandbox: scenario.id === SANDBOX_SCENARIO.id,
    ended,
    play,
    pause,
    toggle,
    seek,
    loadScenario,
    inject,
    reset,
  };
}
