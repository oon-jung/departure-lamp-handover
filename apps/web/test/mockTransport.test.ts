// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG } from '@lamp/schema';
import { MockTransport } from '@/lib/transport/MockTransport';
import { createTransport } from '@/lib/transport';
import { DeviceError, type DeviceEvent } from '@/lib/transport/DeviceTransport';

describe('MockTransport', () => {
  it('connects and reports boot info', async () => {
    const t = new MockTransport();
    const events: DeviceEvent[] = [];
    t.onEvent((e) => events.push(e));
    expect(await t.connect()).toEqual({ fw: 'mock', schemaVersion: 1, configLoaded: true });
    expect(events[0]).toMatchObject({ evt: 'boot', fw: 'mock' });
  });

  it('rejects send before connect', async () => {
    await expect(new MockTransport().send({ cmd: 'ping' })).rejects.toMatchObject({
      code: 'disconnected',
    });
  });

  it('round-trips ping/setConfig/getConfig/getSensors/unknown', async () => {
    const t = new MockTransport();
    await t.connect();
    expect(await t.send({ cmd: 'ping' })).toMatchObject({ ok: true, cmd: 'ping' });
    const r = await t.send({ cmd: 'setConfig', config: DEFAULT_CONFIG });
    expect(r).toEqual({ ok: true, cmd: 'setConfig', persisted: true });
    expect(await t.send({ cmd: 'getConfig' })).toMatchObject({
      ok: true,
      cmd: 'getConfig',
      config: DEFAULT_CONFIG,
    });
    expect(await t.send({ cmd: 'getSensors' })).toEqual({
      ok: true,
      cmd: 'getSensors',
      pir: false,
      remaining: [true, true, true],
      door: false,
      state: 'IDLE',
    });
    expect(await t.send({ cmd: 'bogus' } as never)).toEqual({
      ok: false,
      cmd: 'bogus',
      error: 'unknown cmd',
    });
    expect(await t.send({ cmd: 'arm', armed: true })).toEqual({ ok: true, cmd: 'arm' });
  });

  it('rejects invalid config', async () => {
    const t = new MockTransport();
    await t.connect();
    const r = await t.send({ cmd: 'setConfig', config: { nope: 1 } as never });
    expect(r).toMatchObject({ ok: false, cmd: 'setConfig' });
  });

  it('reports nvs failure with failNvs', async () => {
    const t = new MockTransport({ failNvs: true });
    await t.connect();
    expect(await t.send({ cmd: 'setConfig', config: DEFAULT_CONFIG })).toEqual({
      ok: true,
      cmd: 'setConfig',
      persisted: false,
      warning: 'nvs_save_failed',
    });
  });

  it('mock command updates sensors and emits evt:sensors', async () => {
    const t = new MockTransport();
    const events: DeviceEvent[] = [];
    await t.connect();
    const off = t.onEvent((e) => events.push(e));
    await t.send({ cmd: 'mock', pir: true, remaining: [true, false, true], door: true });
    expect(events).toContainEqual(
      expect.objectContaining({ evt: 'sensors', pir: true, remaining: [true, false, true], door: true }),
    );
    expect(await t.send({ cmd: 'getSensors' })).toMatchObject({ pir: true, door: true });
    off();
    events.length = 0;
    await t.send({ cmd: 'mock', pir: false, remaining: [true, true, true], door: false });
    expect(events).toEqual([]);
  });

  it('disconnect makes send reject', async () => {
    const t = new MockTransport();
    await t.connect();
    await t.disconnect();
    await expect(t.send({ cmd: 'ping' })).rejects.toBeInstanceOf(DeviceError);
  });
});

describe('createTransport', () => {
  it('creates by kind', () => {
    expect(createTransport('mock').kind).toBe('mock');
    expect(createTransport('serial').kind).toBe('serial');
  });
  it('serial connect throws unsupported without Web Serial', async () => {
    await expect(createTransport('serial').connect()).rejects.toMatchObject({ code: 'unsupported' });
  });
});
