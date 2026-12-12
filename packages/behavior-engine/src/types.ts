import type { ItemId, ItemSlot, Situation } from '@lamp/schema';

export type LampState = 'IDLE' | 'CHECKING' | 'ALL_READY' | 'MISSING' | 'DOOR_WARNING';

/** remaining[i] === true: the item on switch i is still on its pad. */
export interface SensorSnapshot {
  pir: boolean;
  remaining: [boolean, boolean, boolean];
  door: boolean;
}

export type MachineEvent =
  | { type: 'state'; tMs: number; state: LampState; remaining: ItemId[] }
  | {
      type: 'alert';
      tMs: number;
      situation: Situation;
      remaining: ItemId[];
      gazeItem: ItemId | null;
      gazeSlot?: ItemSlot['switchIndex'] | null;
    };

export interface Keyframe {
  tMs: number;
  pan: number;
  tilt: number;
  led: number;
  oledText: string | null;
}
