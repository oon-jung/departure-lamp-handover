import { create } from 'zustand';
import type { LampConfig } from '@lamp/schema';
import type {
  ApplyResult,
  DeviceEvent,
  DeviceInfo,
  DeviceTransport,
  SensorSnapshot,
} from '@/lib/transport/DeviceTransport';

export type DeviceStatus = 'unsupported' | 'disconnected' | 'connecting' | 'connected';

const MAX_EVENTS = 50;

interface DeviceStore {
  status: DeviceStatus;
  info: DeviceInfo | null;
  armed: boolean;
  events: DeviceEvent[];
  lastResult: ApplyResult | null;
  transport: DeviceTransport | null;
  sensors: SensorSnapshot | null;
  appliedConfig: LampConfig | null;
  setStatus(s: DeviceStatus): void;
  setInfo(i: DeviceInfo | null): void;
  setArmed(a: boolean): void;
  pushEvent(e: DeviceEvent): void;
  setLastResult(r: ApplyResult | null): void;
  setTransport(t: DeviceTransport | null): void;
  setSensors(s: SensorSnapshot | null): void;
  setAppliedConfig(c: LampConfig | null): void;
  reset(): void;
}

const initial = {
  status: 'disconnected' as DeviceStatus,
  info: null,
  armed: false,
  events: [] as DeviceEvent[],
  lastResult: null,
  transport: null,
  sensors: null,
  appliedConfig: null,
};

export const useDeviceStore = create<DeviceStore>()((set) => ({
  ...initial,
  setStatus: (status) => set({ status }),
  setInfo: (info) => set({ info }),
  setArmed: (armed) => set({ armed }),
  pushEvent: (e) => set((s) => ({ events: [...s.events, e].slice(-MAX_EVENTS) })),
  setLastResult: (lastResult) => set({ lastResult }),
  setTransport: (transport) => set({ transport }),
  setSensors: (sensors) => set({ sensors }),
  setAppliedConfig: (appliedConfig) => set({ appliedConfig }),
  reset: () => set({ ...initial, events: [] }),
}));
