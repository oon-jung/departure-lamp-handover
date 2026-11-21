import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, renderHook } from '@testing-library/react';
import { DEFAULT_CONFIG } from '@lamp/schema';
import { DeviceError, MockTransport } from '@/lib/transport';
import type { DeviceCommand, DeviceResponse, DeviceTransport } from '@/lib/transport';
import { useDevice } from '@/features/apply/hooks/useDevice';
import { useDeviceStore } from '@/store/useDeviceStore';
import { useLampStore } from '@/store/useLampStore';

const dev = () => useDeviceStore.getState();

beforeEach(() => {
  cleanup();
  localStorage.clear();
  useLampStore.getState().setConfig(DEFAULT_CONFIG);
  dev().reset();
});

afterEach(() => {
  vi.restoreAllMocks();
});

async function connected(t: DeviceTransport = new MockTransport()) {
  const hook = renderHook(() => useDevice(() => t));
  await act(async () => {
    await hook.result.current.connect();
  });
  return hook;
}

describe('useDevice', () => {
  it('connects through the mock and fills the store', async () => {
    const { result } = await connected();
    expect(result.current.status).toBe('connected');
    expect(result.current.info?.fw).toBe('mock');
    expect(dev().events.some((e) => e.evt === 'boot')).toBe(true);
  });

  it('applies the saved config and records it', async () => {
    const { result } = await connected();
    let r;
    await act(async () => {
      r = await result.current.apply();
    });
    expect(r).toEqual({ ok: true, persisted: true, warning: undefined });
    expect(dev().appliedConfig).toEqual(useLampStore.getState().config);
    expect(dev().lastResult?.ok).toBe(true);
  });

  it('sends the saved config, not the draft', async () => {
    const t = new MockTransport();
    const spy = vi.spyOn(t, 'send');
    const { result } = await connected(t);
    act(() => {
      useLampStore.getState().updateDraft((d) => ({ ...d, idle: { ...d.idle, ledBrightness: 7 } }));
    });
    await act(async () => {
      await result.current.apply();
    });
    const sent = spy.mock.calls.find(([c]) => c.cmd === 'setConfig')![0] as Extract<
      DeviceCommand,
      { cmd: 'setConfig' }
    >;
    expect(sent.config).toEqual(useLampStore.getState().config);
    expect(sent.config.idle.ledBrightness).not.toBe(7);
  });

  it('reports persisted:false with the warning when NVS fails', async () => {
    const { result } = await connected(new MockTransport({ failNvs: true }));
    let r;
    await act(async () => {
      r = await result.current.apply();
    });
    expect(r).toEqual({ ok: true, persisted: false, warning: 'nvs_save_failed' });
  });

  it('refuses an invalid saved config without sending', async () => {
    const t = new MockTransport();
    const spy = vi.spyOn(t, 'send');
    const { result } = await connected(t);
    useLampStore.setState({ config: { ...DEFAULT_CONFIG, items: [] } as never });
    await expect(result.current.apply()).rejects.toThrow('invalid_config');
    expect(spy.mock.calls.some(([c]) => c.cmd === 'setConfig')).toBe(false);
  });

  it('resends once after a timeout', async () => {
    const t = new MockTransport();
    const real = t.send.bind(t);
    let setConfigCalls = 0;
    vi.spyOn(t, 'send').mockImplementation(async (c: DeviceCommand): Promise<DeviceResponse> => {
      if (c.cmd === 'setConfig' && ++setConfigCalls === 1) throw new DeviceError('timeout');
      return real(c);
    });
    const { result } = await connected(t);
    let r;
    await act(async () => {
      r = await result.current.apply();
    });
    expect(setConfigCalls).toBe(2);
    expect(r).toMatchObject({ ok: true });
  });

  it('gives up after a second timeout', async () => {
    const t = new MockTransport();
    let n = 0;
    vi.spyOn(t, 'send').mockImplementation(async (c: DeviceCommand) => {
      if (c.cmd === 'setConfig') {
        n++;
        throw new DeviceError('timeout');
      }
      return { ok: true };
    });
    const { result } = await connected(t);
    let r;
    await act(async () => {
      r = await result.current.apply();
    });
    expect(n).toBe(2);
    expect(r).toEqual({ ok: false, error: 'timeout' });
    expect(dev().appliedConfig).toBeNull();
  });

  it('verify returns the parsed device config', async () => {
    const { result } = await connected();
    await act(async () => {
      await result.current.apply();
    });
    let cfg;
    await act(async () => {
      cfg = await result.current.verify();
    });
    expect(cfg).toEqual(useLampStore.getState().config);
  });

  it('refreshSensors fills sensors and mock commands update them by event', async () => {
    const t = new MockTransport();
    const { result } = await connected(t);
    await act(async () => {
      await result.current.refreshSensors();
    });
    expect(dev().sensors).toMatchObject({
      pir: false,
      remaining: [true, true, true],
      door: false,
      state: 'IDLE',
    });
    await act(async () => {
      await t.send({ cmd: 'mock', pir: true, remaining: [false, true, true], door: true });
    });
    expect(dev().sensors).toMatchObject({ pir: true, remaining: [false, true, true], door: true });
  });

  it('refreshSensors swallows errors', async () => {
    const t = new MockTransport();
    const { result } = await connected(t);
    await t.disconnect();
    await act(async () => {
      await expect(result.current.refreshSensors()).resolves.toBeUndefined();
    });
  });

  it('testMotion sends a test command, falling back when motion is none', async () => {
    const t = new MockTransport();
    const spy = vi.spyOn(t, 'send');
    const { result } = await connected(t);
    await act(async () => {
      await result.current.testMotion('missingItem');
    });
    const sent = spy.mock.calls.map(([c]) => c).find((c) => c.cmd === 'test');
    expect(sent).toMatchObject({ cmd: 'test' });
    expect((sent as { motion: string }).motion).not.toBe('none');
  });

  it('setArmed sends arm and records it', async () => {
    const { result } = await connected();
    await act(async () => {
      await result.current.setArmed(true);
    });
    expect(dev().armed).toBe(true);
  });

  it('marks disconnected when the transport reports an unplug', async () => {
    const t = new MockTransport();
    const { result } = await connected(t);
    act(() => {
      (t as unknown as { emit(e: unknown): void }).emit({ evt: 'log', level: 'warn', msg: 'disconnected' });
    });
    expect(dev().status).toBe('disconnected');
    expect(dev().transport).toBeNull();
    expect(result.current.status).toBe('disconnected');
  });

  it('connect failure sets status and rethrows', async () => {
    const t = new MockTransport();
    vi.spyOn(t, 'connect').mockRejectedValue(new DeviceError('unsupported'));
    const hook = renderHook(() => useDevice(() => t));
    await act(async () => {
      await expect(hook.result.current.connect()).rejects.toThrow();
    });
    expect(dev().status).toBe('unsupported');
  });

  it('reuses the live transport when connecting again while connected', async () => {
    const t = new MockTransport();
    const factory = vi.fn(() => t);
    const hook = renderHook(() => useDevice(factory));
    await act(async () => {
      await hook.result.current.connect();
      await hook.result.current.connect();
    });
    expect(factory).toHaveBeenCalledTimes(1);
    expect(dev().status).toBe('connected');
  });

  it('closes the previous transport before reconnecting after a drop', async () => {
    const first = new MockTransport();
    const second = new MockTransport();
    const queue = [first, second];
    const disconnectSpy = vi.spyOn(first, 'disconnect');
    const hook = renderHook(() => useDevice(() => queue.shift()!));
    await act(async () => {
      await hook.result.current.connect();
    });
    // status dropped but the store still holds the old transport
    act(() => dev().setStatus('disconnected'));
    await act(async () => {
      await hook.result.current.connect();
    });
    expect(disconnectSpy).toHaveBeenCalledTimes(1);
    expect(dev().transport).toBe(second);
    expect(dev().status).toBe('connected');
  });
});
