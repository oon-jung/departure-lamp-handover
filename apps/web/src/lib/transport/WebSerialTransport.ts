import {
  DeviceError,
  DeviceEventSchema,
  DeviceResponseSchema,
  isWebSerialSupported,
  type DeviceCommand,
  type DeviceEvent,
  type DeviceInfo,
  type DeviceResponse,
  type DeviceTransport,
} from './DeviceTransport';
import { LineSplitter, parseLine } from './ndjson';

const BOOT_WAIT_MS = 2500;
const SEND_TIMEOUT_MS = 3000;

interface Pending {
  resolve: (r: DeviceResponse) => void;
  reject: (e: DeviceError) => void;
  timer: ReturnType<typeof setTimeout>;
}

export class WebSerialTransport implements DeviceTransport {
  readonly kind = 'serial' as const;
  private port: SerialPort | null = null;
  private reader: ReadableStreamDefaultReader<Uint8Array> | null = null;
  private writer: WritableStreamDefaultWriter<Uint8Array> | null = null;
  private splitter = new LineSplitter();
  private listeners = new Set<(e: DeviceEvent) => void>();
  private connected = false;
  private pending: Pending | null = null;
  private queue: Array<() => void> = [];
  private bootEvent: Extract<DeviceEvent, { evt: 'boot' }> | null = null;
  private bootWaiters = new Set<() => void>();
  private deliberate = false;
  private readLoop: Promise<void> = Promise.resolve();

  constructor(private serial?: Serial) {}

  get droppedLines(): number {
    return this.splitter.droppedLines;
  }

  async connect(): Promise<DeviceInfo> {
    if (!isWebSerialSupported() && !this.serial) throw new DeviceError('unsupported');
    const serial = this.serial ?? navigator.serial;
    const port = await serial.requestPort();
    await port.open({ baudRate: 115200 });
    if (!port.readable || !port.writable) {
      await port.close().catch(() => undefined);
      throw new DeviceError('protocol', 'port has no streams');
    }
    this.port = port;
    this.splitter = new LineSplitter();
    this.bootEvent = null;
    this.deliberate = false;
    this.connected = true;
    this.reader = port.readable.getReader();
    this.writer = port.writable.getWriter();
    this.readLoop = this.runReadLoop(this.reader);

    await this.waitForBoot();
    try {
      const res = await this.send({ cmd: 'ping' });
      if (!res.ok) throw new DeviceError('protocol', res.error);
      const boot = this.bootEvent as Extract<DeviceEvent, { evt: 'boot' }> | null;
      return {
        fw: typeof res.fw === 'string' ? res.fw : (boot?.fw ?? 'unknown'),
        schemaVersion: typeof res.schemaVersion === 'number' ? res.schemaVersion : 0,
        configLoaded: boot ? (boot.configLoaded ?? null) : null,
      };
    } catch (e) {
      await this.disconnect();
      throw e;
    }
  }

  private waitForBoot(): Promise<void> {
    if (this.bootEvent) return Promise.resolve();
    return new Promise<void>((resolve) => {
      const done = () => {
        clearTimeout(timer);
        this.bootWaiters.delete(done);
        resolve();
      };
      const timer = setTimeout(done, BOOT_WAIT_MS);
      this.bootWaiters.add(done);
    });
  }

  private async runReadLoop(reader: ReadableStreamDefaultReader<Uint8Array>): Promise<void> {
    try {
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        if (value) {
          for (const line of this.splitter.feed(value)) this.handleLine(line);
        }
      }
    } catch {
      // read error is treated like the port going away
    }
    if (this.connected && !this.deliberate) {
      this.markDisconnected();
      this.emit({ evt: 'log', level: 'warn', msg: 'disconnected' });
    }
  }

  private handleLine(line: string): void {
    const obj = parseLine(line);
    if (!obj) return;
    const rec = obj as Record<string, unknown>;
    if ('ok' in rec) {
      const p = this.pending;
      if (!p) return; // late response after timeout, or unsolicited
      const parsed = DeviceResponseSchema.safeParse(obj);
      this.settle();
      if (parsed.success) p.resolve(parsed.data as DeviceResponse);
      else p.reject(new DeviceError('protocol', 'malformed response'));
      return;
    }
    if ('evt' in rec) {
      const ev = DeviceEventSchema.safeParse(obj);
      if (!ev.success) return;
      if (ev.data.evt === 'boot') {
        this.bootEvent = ev.data;
        for (const w of [...this.bootWaiters]) w();
      }
      this.emit(ev.data);
    }
  }

  private emit(e: DeviceEvent): void {
    for (const cb of [...this.listeners]) cb(e);
  }

  private settle(): void {
    if (this.pending) clearTimeout(this.pending.timer);
    this.pending = null;
    this.queue.shift()?.();
  }

  private markDisconnected(): void {
    this.connected = false;
    if (this.pending) {
      clearTimeout(this.pending.timer);
      const p = this.pending;
      this.pending = null;
      p.reject(new DeviceError('disconnected'));
    }
    const waiting = this.queue.splice(0);
    for (const start of waiting) start(); // each sees !connected and rejects
    for (const w of [...this.bootWaiters]) w();
  }

  send(cmd: DeviceCommand): Promise<DeviceResponse> {
    return new Promise<DeviceResponse>((resolve, reject) => {
      if (!this.connected) {
        reject(new DeviceError('disconnected'));
        return;
      }
      const start = () => {
        if (!this.connected || !this.writer) {
          reject(new DeviceError('disconnected'));
          return;
        }
        const timer = setTimeout(() => {
          if (this.pending?.timer === timer) {
            this.settle();
            reject(new DeviceError('timeout'));
          }
        }, SEND_TIMEOUT_MS);
        this.pending = { resolve, reject, timer };
        this.writer.write(new TextEncoder().encode(JSON.stringify(cmd) + '\n')).catch(() => {
          if (this.pending?.timer === timer) {
            this.settle();
            reject(new DeviceError('disconnected'));
          }
        });
      };
      if (this.pending || this.queue.length > 0) this.queue.push(start);
      else start();
    });
  }

  async disconnect(): Promise<void> {
    this.deliberate = true;
    const reader = this.reader;
    const writer = this.writer;
    const port = this.port;
    this.reader = null;
    this.writer = null;
    this.port = null;
    this.markDisconnected();
    try {
      await reader?.cancel();
    } catch {
      /* ignore */
    }
    await this.readLoop;
    try {
      reader?.releaseLock();
    } catch {
      /* ignore */
    }
    try {
      await writer?.close();
    } catch {
      /* ignore */
    }
    try {
      writer?.releaseLock();
    } catch {
      /* ignore */
    }
    try {
      await port?.close();
    } catch {
      /* ignore */
    }
  }

  onEvent(cb: (e: DeviceEvent) => void): () => void {
    this.listeners.add(cb);
    return () => {
      this.listeners.delete(cb);
    };
  }
}
