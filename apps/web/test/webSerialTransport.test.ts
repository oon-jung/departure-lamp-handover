// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { WebSerialTransport } from '@/lib/transport/WebSerialTransport';
import type { DeviceEvent } from '@/lib/transport/DeviceTransport';

const enc = (s: string) => new TextEncoder().encode(s);
const dec = new TextDecoder();

function makeFake() {
  let controller!: ReadableStreamDefaultController<Uint8Array>;
  const written: string[] = [];
  const port = {
    readable: new ReadableStream<Uint8Array>({
      start(c) {
        controller = c;
      },
    }),
    writable: new WritableStream<Uint8Array>({
      write(chunk) {
        written.push(dec.decode(chunk));
      },
    }),
    open: vi.fn().mockResolvedValue(undefined),
    close: vi.fn().mockResolvedValue(undefined),
  };
  const serial = { requestPort: vi.fn().mockResolvedValue(port) };
  return {
    port,
    serial: serial as unknown as Serial,
    written,
    push: (s: string) => controller.enqueue(enc(s)),
    close: () => controller.close(),
  };
}

const flush = () => vi.advanceTimersByTimeAsync(0);

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

async function connected(fake = makeFake()) {
  const t = new WebSerialTransport(fake.serial);
  const p = t.connect();
  await flush();
  fake.push('{"evt":"boot","fw":"1.2.0","configLoaded":true}\n');
  await flush();
  expect(fake.written.join('')).toContain('{"cmd":"ping"}\n');
  fake.push('{"ok":true,"cmd":"ping","fw":"1.2.0","schemaVersion":1}\n');
  const info = await p;
  return { t, fake, info };
}

describe('WebSerialTransport', () => {
  it('opens at 115200, pings after boot and returns DeviceInfo', async () => {
    const { info, fake } = await connected();
    expect(fake.port.open).toHaveBeenCalledWith({ baudRate: 115200 });
    expect(info).toEqual({ fw: '1.2.0', schemaVersion: 1, configLoaded: true });
  });

  it('pings after 2.5 s without boot and reports configLoaded null', async () => {
    const fake = makeFake();
    const t = new WebSerialTransport(fake.serial);
    const p = t.connect();
    await flush();
    fake.push('ets Jun 8 rst:0x1 (POWERON_RESET)\n');
    await vi.advanceTimersByTimeAsync(2400);
    expect(fake.written).toEqual([]);
    await vi.advanceTimersByTimeAsync(200);
    expect(fake.written.join('')).toContain('"cmd":"ping"');
    fake.push('{"ok":true,"cmd":"ping","fw":"0.9","schemaVersion":1}\n');
    expect(await p).toEqual({ fw: '0.9', schemaVersion: 1, configLoaded: null });
  });

  it('ignores non-JSON lines and keeps parsing', async () => {
    const { t, fake } = await connected();
    const p = t.send({ cmd: 'getConfig' });
    await flush();
    fake.push('garbage line\n{"ok":true,"cmd":"getConfig","config":{}}\n');
    expect(await p).toMatchObject({ ok: true, cmd: 'getConfig' });
  });

  it('serializes sends, resolving in order', async () => {
    const { t, fake } = await connected();
    const before = fake.written.length;
    const a = t.send({ cmd: 'arm', armed: true });
    const b = t.send({ cmd: 'getSensors' });
    await flush();
    expect(fake.written.length).toBe(before + 1);
    fake.push('{"ok":true,"cmd":"arm"}\n');
    expect(await a).toMatchObject({ cmd: 'arm' });
    await flush();
    expect(fake.written.length).toBe(before + 2);
    fake.push('{"ok":true,"cmd":"getSensors","pir":false}\n');
    expect(await b).toMatchObject({ cmd: 'getSensors' });
  });

  it('times out after 3 s and drops the late response', async () => {
    const { t, fake } = await connected();
    const p = t.send({ cmd: 'getConfig' });
    const assertion = expect(p).rejects.toMatchObject({ code: 'timeout' });
    await vi.advanceTimersByTimeAsync(3000);
    await assertion;
    const next = t.send({ cmd: 'arm', armed: false });
    await flush();
    fake.push('{"ok":true,"cmd":"arm"}\n');
    expect(await next).toMatchObject({ cmd: 'arm' });
  });

  it('send rejects when the port closes mid-request', async () => {
    const { t, fake } = await connected();
    const events: DeviceEvent[] = [];
    t.onEvent((e) => events.push(e));
    const p = t.send({ cmd: 'getConfig' });
    const queued = t.send({ cmd: 'ping' });
    const a1 = expect(p).rejects.toMatchObject({ code: 'disconnected' });
    const a2 = expect(queued).rejects.toMatchObject({ code: 'disconnected' });
    await flush();
    fake.close();
    await flush();
    await a1;
    await a2;
    expect(events).toContainEqual({ evt: 'log', level: 'warn', msg: 'disconnected' });
    await expect(t.send({ cmd: 'ping' })).rejects.toMatchObject({ code: 'disconnected' });
  });

  it('delivers events, supports unsubscribe, parses evt:sensors', async () => {
    const { t, fake } = await connected();
    const events: DeviceEvent[] = [];
    const off = t.onEvent((e) => events.push(e));
    fake.push('{"evt":"sensors","pir":true,"remaining":[true,false,null],"door":false}\n');
    fake.push('{"evt":"bogus"}\n');
    await flush();
    expect(events).toEqual([
      { evt: 'sensors', pir: true, remaining: [true, false, null], door: false },
    ]);
    off();
    fake.push('{"evt":"log","level":"info","msg":"x"}\n');
    await flush();
    expect(events.length).toBe(1);
  });

  it('rejects a malformed ok line as protocol error', async () => {
    const { t, fake } = await connected();
    const p = t.send({ cmd: 'getConfig' });
    const a = expect(p).rejects.toMatchObject({ code: 'protocol' });
    await flush();
    fake.push('{"ok":false}\n');
    await a;
  });

  it('disconnect closes the port without a synthetic warn event', async () => {
    const { t, fake } = await connected();
    const events: DeviceEvent[] = [];
    t.onEvent((e) => events.push(e));
    await t.disconnect();
    expect(fake.port.close).toHaveBeenCalled();
    expect(events).toEqual([]);
    await expect(t.send({ cmd: 'ping' })).rejects.toMatchObject({ code: 'disconnected' });
  });
});
