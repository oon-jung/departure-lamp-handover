'use client';

import { useCallback, useSyncExternalStore } from 'react';
import { DEFAULT_CONFIG, LampConfigSchema, type LampConfig, type Situation } from '@lamp/schema';
import {
  DeviceError,
  createTransport,
  isWebSerialSupported,
  type ApplyResult,
  type DeviceResponse,
  type DeviceTransport,
} from '@/lib/transport';
import { useDeviceStore } from '@/store/useDeviceStore';
import { useLampStore } from '@/store/useLampStore';
import { selectConfigIssues } from '@/store/selectors';

// Only one subscription lives at a time (module level; the transport is shared via the store).
let unsubscribe: (() => void) | null = null;

// Incremented on every connect/disconnect/unplug so stale async completions can detect a new session.
let sessionCounter = 0;
const currentSession = () => sessionCounter;

// Wall-clock arrival time of each event (the store keeps events as received, without timestamps).
const eventTimes = new WeakMap<object, number>();
export const eventTime = (e: object): number | undefined => eventTimes.get(e);

const subscribeNever = () => () => {};
const clientSupported = () =>
  isWebSerialSupported() || process.env.NEXT_PUBLIC_DEFAULT_TRANSPORT === 'mock';

function clearSubscription() {
  unsubscribe?.();
  unsubscribe = null;
}

function requireTransport(): DeviceTransport {
  const t = useDeviceStore.getState().transport;
  if (!t) throw new DeviceError('disconnected');
  return t;
}

async function sendSetConfig(t: DeviceTransport, config: LampConfig): Promise<DeviceResponse> {
  try {
    return await t.send({ cmd: 'setConfig', config });
  } catch (e) {
    if (e instanceof DeviceError && e.code === 'timeout') {
      return t.send({ cmd: 'setConfig', config }); // resend exactly once
    }
    throw e;
  }
}

/** `factory` is injectable so tests can pass a MockTransport instance. */
export function useDevice(factory: () => DeviceTransport = createTransport) {
  const status = useDeviceStore((s) => s.status);
  const info = useDeviceStore((s) => s.info);
  const armed = useDeviceStore((s) => s.armed);
  const events = useDeviceStore((s) => s.events);
  const lastResult = useDeviceStore((s) => s.lastResult);
  const sensors = useDeviceStore((s) => s.sensors);
  const appliedConfig = useDeviceStore((s) => s.appliedConfig);

  // Server snapshot is true so SSR and hydration agree; the client value follows.
  const supported = useSyncExternalStore(subscribeNever, clientSupported, () => true);

  const connect = useCallback(async () => {
    const d = useDeviceStore.getState();
    const old = d.transport;
    if (old && d.status === 'connected' && d.info) return; // reuse the live transport
    sessionCounter++;
    clearSubscription();
    if (old) {
      d.setTransport(null);
      await old.disconnect().catch(() => {});
    }
    d.setStatus('connecting');
    const transport = factory();
    try {
      d.setTransport(transport);
      unsubscribe = transport.onEvent((e) => {
        const s = useDeviceStore.getState();
        eventTimes.set(e, Date.now());
        s.pushEvent(e);
        if (e.evt === 'sensors') {
          s.setSensors({ pir: e.pir, remaining: e.remaining, door: e.door, state: s.sensors?.state, tMs: e.tMs ?? Date.now() });
        } else if (e.evt === 'state' && s.sensors) {
          s.setSensors({ ...s.sensors, state: e.state });
        } else if (e.evt === 'log' && e.level === 'warn' && e.msg === 'disconnected') {
          sessionCounter++;
          clearSubscription();
          s.setStatus('disconnected');
          s.setTransport(null);
          s.setSensors(null);
        }
      });
      const result = await transport.connect();
      const s = useDeviceStore.getState();
      s.setInfo(result);
      s.setStatus('connected');
    } catch (e) {
      clearSubscription();
      const s = useDeviceStore.getState();
      s.setTransport(null);
      s.setStatus(e instanceof DeviceError && e.code === 'unsupported' ? 'unsupported' : 'disconnected');
      throw e;
    }
  }, [factory]);

  const disconnect = useCallback(async () => {
    const s = useDeviceStore.getState();
    const t = s.transport;
    sessionCounter++;
    clearSubscription();
    s.setTransport(null);
    s.setSensors(null);
    s.setInfo(null);
    s.setStatus('disconnected');
    try {
      await t?.disconnect();
    } catch {
      // already gone
    }
  }, []);

  const apply = useCallback(async (): Promise<ApplyResult> => {
    const config = useLampStore.getState().config;
    if (config === null || selectConfigIssues(config).length > 0) throw new Error('invalid_config');
    const store = useDeviceStore.getState();
    let result: ApplyResult;
    try {
      const res = await sendSetConfig(requireTransport(), config);
      result = res.ok
        ? { ok: true, persisted: res.persisted as boolean | undefined, warning: res.warning as string | undefined }
        : { ok: false, error: res.error };
    } catch (e) {
      result = { ok: false, error: e instanceof DeviceError ? e.code : 'protocol' };
    }
    store.setLastResult(result);
    if (result.ok) store.setAppliedConfig(config);
    return result;
  }, []);

  const verify = useCallback(async (): Promise<LampConfig | null> => {
    try {
      const res = await requireTransport().send({ cmd: 'getConfig' });
      if (!res.ok) return null;
      const parsed = LampConfigSchema.safeParse(res.config);
      return parsed.success ? parsed.data : null;
    } catch {
      return null;
    }
  }, []);

  const refreshSensors = useCallback(async () => {
    try {
      const res = await requireTransport().send({ cmd: 'getSensors' });
      if (!res.ok) return;
      useDeviceStore.getState().setSensors({
        pir: res.pir as boolean | null,
        remaining: res.remaining as [boolean | null, boolean | null, boolean | null],
        door: res.door as boolean | null,
        state: res.state as string | undefined,
        tMs: Date.now(),
      });
    } catch {
      // polling must never throw
    }
  }, []);

  /** Resolves true when the lamp accepted the command. */
  const setArmed = useCallback(async (b: boolean): Promise<boolean> => {
    try {
      const res = await requireTransport().send({ cmd: 'arm', armed: b });
      if (res.ok) useDeviceStore.getState().setArmed(b);
      return res.ok;
    } catch {
      return false; // keep the previous value
    }
  }, []);

  const testMotion = useCallback(async (situation: Situation): Promise<boolean> => {
    const b = (useLampStore.getState().config ?? DEFAULT_CONFIG).behaviors[situation];
    const motion = b.motion === 'none' ? DEFAULT_CONFIG.behaviors[situation].motion : b.motion;
    try {
      const res = await requireTransport().send({ cmd: 'test', motion, intensity: b.intensity, repeat: b.repeat });
      return res.ok;
    } catch {
      return false; // the event log shows disconnects
    }
  }, []);

  return {
    status,
    info,
    armed,
    events,
    lastResult,
    sensors,
    appliedConfig,
    supported,
    session: currentSession,
    connect,
    disconnect,
    apply,
    verify,
    refreshSensors,
    setArmed,
    testMotion,
  };
}
