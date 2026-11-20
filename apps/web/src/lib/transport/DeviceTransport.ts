import { z } from 'zod';
import type { Intensity, LampConfig, MotionType } from '@lamp/schema';

// 구현(WebSerialTransport, MockTransport)은 Task 7. 여기에는 타입과 zod만 둔다.

export interface DeviceInfo {
  fw: string;
  schemaVersion: number;
  configLoaded: boolean | null;
}

const Tri = z.boolean().nullable();
const RemainingSchema = z.tuple([Tri, Tri, Tri]);

export type DeviceCommand =
  | { cmd: 'ping' }
  | { cmd: 'setConfig'; config: LampConfig }
  | { cmd: 'getConfig' }
  | { cmd: 'test'; motion: MotionType; intensity: Intensity; repeat: number }
  | { cmd: 'setServo'; pan: number; tilt: number }
  | { cmd: 'mock'; pir: boolean; remaining: [boolean, boolean, boolean]; door: boolean }
  | { cmd: 'mode'; mode: 'live' | 'mock' }
  | { cmd: 'arm'; armed: boolean }
  | { cmd: 'getSensors' };

export const DeviceResponseSchema = z.union([
  z.object({ ok: z.literal(true), cmd: z.string().optional() }).passthrough(),
  z.object({ ok: z.literal(false), cmd: z.string().optional(), error: z.string() }).passthrough(),
]);
export type DeviceResponse =
  | { ok: true; cmd?: string; [k: string]: unknown }
  | { ok: false; cmd?: string; error: string };

export const DeviceEventSchema = z.discriminatedUnion('evt', [
  z.object({ evt: z.literal('boot'), fw: z.string(), configLoaded: z.boolean().optional() }),
  z.object({
    evt: z.literal('state'),
    state: z.string(),
    remaining: z.array(z.string()).optional(),
    tMs: z.number().optional(),
  }),
  z.object({
    evt: z.literal('keyframe'),
    tMs: z.number(),
    pan: z.number(),
    tilt: z.number(),
    led: z.number(),
  }),
  z.object({
    evt: z.literal('sensors'),
    pir: Tri,
    remaining: RemainingSchema,
    door: Tri,
    tMs: z.number().optional(),
  }),
  z.object({ evt: z.literal('log'), level: z.string(), msg: z.string() }),
]);
export type DeviceEvent = z.infer<typeof DeviceEventSchema>;

export type SensorSnapshot = {
  pir: boolean | null;
  remaining: [boolean | null, boolean | null, boolean | null];
  door: boolean | null;
  state?: string;
  tMs?: number;
};

export type ApplyResult = { ok: boolean; persisted?: boolean; warning?: string; error?: string };

export class DeviceError extends Error {
  code: 'unsupported' | 'disconnected' | 'timeout' | 'protocol';
  constructor(code: DeviceError['code'], message?: string) {
    super(message ?? code);
    this.name = 'DeviceError';
    this.code = code;
  }
}

export function isWebSerialSupported(): boolean {
  return typeof navigator !== 'undefined' && 'serial' in navigator;
}

export interface DeviceTransport {
  readonly kind: 'serial' | 'mock';
  connect(): Promise<DeviceInfo>;
  disconnect(): Promise<void>;
  send(cmd: DeviceCommand): Promise<DeviceResponse>;
  onEvent(cb: (e: DeviceEvent) => void): () => void;
}
