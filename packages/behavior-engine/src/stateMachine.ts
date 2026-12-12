import { MOTION_CONSTANTS } from '@lamp/schema';
import type { BehaviorSpec, ItemId, ItemSlot, LampConfig, Situation } from '@lamp/schema';
import type { LampState, MachineEvent, SensorSnapshot } from './types.js';

export function behaviorTotalMs(spec: BehaviorSpec): number {
  return MOTION_CONSTANTS.gazeMoveMs + spec.durationMs + MOTION_CONSTANTS.returnMs;
}

export function remainingItems(
  config: LampConfig,
  remaining: [boolean, boolean, boolean],
): ItemId[] {
  return remainingSlots(config, remaining).map(item => item.id);
}

export function remainingSlots(config: LampConfig, remaining: SensorSnapshot['remaining']): ItemSlot[] {
  return config.items.filter(item => item.enabled && remaining[item.switchIndex]);
}

function sameList(a: ItemSlot[], b: ItemSlot[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

export class LampStateMachine {
  private _state: LampState = 'IDLE';
  private armed: boolean;
  private stateEnteredMs = 0;
  private lastAlertStartMs = 0;
  private lastPirTrueMs = 0;
  private lastIdleEntryMs: number | null = null;
  private prevPir = false;
  private prevDoor = false;
  /** Item gazed at by the latest missing-item alert; rotation continues from it even if the list shrank. */
  private lastGazeItem: ItemSlot | null = null;
  private lastRemaining: ItemSlot[] = [];

  constructor(
    private readonly config: LampConfig,
    options?: { armed?: boolean },
  ) {
    this.armed = options?.armed ?? true;
  }

  get state(): LampState {
    return this._state;
  }

  setArmed(armed: boolean): void {
    this.armed = armed;
  }

  tick(nowMs: number, sensors: SensorSnapshot): MachineEvent[] {
    const pirRise = sensors.pir && !this.prevPir;
    const doorRise = sensors.door && !this.prevDoor;
    // Edge history is updated even while disarmed so arming never fires stale edges.
    this.prevPir = sensors.pir;
    this.prevDoor = sensors.door;
    if (!this.armed) return [];
    if (sensors.pir) this.lastPirTrueMs = nowMs;

    const events: MachineEvent[] = [];
    const rem = remainingSlots(this.config, sensors.remaining);

    if (doorRise && rem.length > 0 && this._state !== 'DOOR_WARNING') {
      this.enter('DOOR_WARNING', nowMs, rem, events);
      this.alert('doorWarning', nowMs, rem, rem[0] ?? null, events);
      return events;
    }

    switch (this._state) {
      case 'IDLE': {
        const cooled =
          this.lastIdleEntryMs === null ||
          nowMs - this.lastIdleEntryMs >= this.config.timing.pirCooldownMs;
        if (pirRise && cooled) this.enter('CHECKING', nowMs, rem, events);
        break;
      }
      case 'CHECKING':
        if (nowMs - this.stateEnteredMs >= this.config.timing.checkDelayMs) {
          if (rem.length === 0) {
            this.enter('ALL_READY', nowMs, rem, events);
            this.alert('allReady', nowMs, rem, null, events);
          } else {
            this.enter('MISSING', nowMs, rem, events);
            this.lastGazeItem = rem[0] ?? null;
            this.alert('missingItem', nowMs, rem, this.lastGazeItem, events);
          }
        }
        break;
      case 'ALL_READY':
        if (nowMs - this.lastAlertStartMs >= behaviorTotalMs(this.config.behaviors.allReady)) {
          this.enter('IDLE', nowMs, rem, events);
        }
        break;
      case 'DOOR_WARNING':
        if (nowMs - this.lastAlertStartMs >= behaviorTotalMs(this.config.behaviors.doorWarning)) {
          this.enter('IDLE', nowMs, rem, events);
        }
        break;
      case 'MISSING':
        this.tickMissing(nowMs, rem, events);
        break;
    }
    return events;
  }

  private tickMissing(nowMs: number, rem: ItemSlot[], events: MachineEvent[]): void {
    if (nowMs - this.lastPirTrueMs >= this.config.timing.presenceTimeoutMs) {
      this.enter('IDLE', nowMs, rem, events);
      return;
    }
    if (rem.length === 0) {
      this.enter('ALL_READY', nowMs, rem, events);
      this.alert('allReady', nowMs, rem, null, events);
      return;
    }
    if (!sameList(rem, this.lastRemaining)) {
      this.lastRemaining = rem;
      events.push({ type: 'state', tMs: nowMs, state: 'MISSING', remaining: rem.map(item => item.id) });
      // design §3.4 / D4: the gazed item was picked up → re-alert toward the next item now
      // (alert() resets lastAlertStartMs, so the repeat timer restarts too)
      if (this.lastGazeItem !== null && !rem.includes(this.lastGazeItem)) {
        this.lastGazeItem = rem[0] ?? null;
        this.alert('missingItem', nowMs, rem, this.lastGazeItem, events);
        return;
      }
    }
    const spec = this.config.behaviors.missingItem;
    const next =
      this.lastAlertStartMs +
      Math.max(this.config.timing.repeatIntervalMs, behaviorTotalMs(spec));
    if (nowMs >= next) {
      // last gazed item was taken (indexOf === -1) → restart at the head of the list
      const last = this.lastGazeItem === null ? -1 : rem.indexOf(this.lastGazeItem);
      this.lastGazeItem = rem[(last + 1) % rem.length] ?? null;
      this.alert('missingItem', nowMs, rem, this.lastGazeItem, events);
    }
  }

  private enter(next: LampState, nowMs: number, rem: ItemSlot[], events: MachineEvent[]): void {
    if (next === 'IDLE' && this._state !== 'IDLE') this.lastIdleEntryMs = nowMs;
    this._state = next;
    this.stateEnteredMs = nowMs;
    this.lastRemaining = rem;
    events.push({ type: 'state', tMs: nowMs, state: next, remaining: rem.map(item => item.id) });
  }

  private alert(
    situation: Situation,
    nowMs: number,
    rem: ItemSlot[],
    gazeItem: ItemSlot | null,
    events: MachineEvent[],
  ): void {
    this.lastAlertStartMs = nowMs;
    events.push({ type: 'alert', tMs: nowMs, situation, remaining: rem.map(item => item.id), gazeItem: gazeItem?.id ?? null, gazeSlot: gazeItem?.switchIndex ?? null });
  }
}
