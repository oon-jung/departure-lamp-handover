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
  cmd: string;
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
  // Replies still owed for timed-out commands (firmware answers in order); each credit expires.
  private orphans: Array<{ cmd: string; timer: ReturnType<typeof setTimeout> }> = [];
  private consecutiveTimeouts = 0;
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
    this.clearOrphans();
    this.consecutiveTimeouts = 0;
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
    await this.fail(false);
  }

  /** Unexpected termination (EOF, read/write error): disconnect, warn once, free resources. */
  private async fail(awaitLoop: boolean): Promise<void> {
    if (!this.connected || this.deliberate) return;
    this.markDisconnected();
    this.emit({ evt: 'log', level: 'warn', msg: 'disconnected' });
    await this.releaseResources(awaitLoop);
  }

  private async releaseResources(awaitLoop: boolean, graceful = false): Promise<void> {
    const { reader, writer, port } = this;
    this.reader = null;
    this.writer = null;
    this.port = null;
    try {
      await reader?.cancel();
    } catch {
      /* ignore */
    }
    if (awaitLoop) await this.readLoop;
    try {
      reader?.releaseLock();
    } catch {
      /* ignore */
    }
    if (writer) {
      if (graceful) {
        // bounded so a stalled write cannot hang a deliberate disconnect
        let timer: ReturnType<typeof setTimeout> | undefined;
        await Promise.race([
          writer.close().catch(() => undefined),
          new Promise<void>((r) => {
            timer = setTimeout(r, 500);
          }),
        ]);
        clearTimeout(timer);
      }
      // never await anything that depends on a possibly stalled write
      writer.abort(new Error('transport closed')).catch(() => undefined);
      try {
        writer.releaseLock();
      } catch {
        /* ignore */
      }
    }
    port?.close().catch(() => undefined);
  }

  private handleLine(line: string): void {
    const obj = parseLine(line);
    if (!obj) return;
    const rec = obj as Record<string, unknown>;
    if ('ok' in rec) {
      const p = this.pending;
      const replyCmd = typeof rec.cmd === 'string' ? rec.cmd : undefined;
      const orphan = this.orphans[0];
      if (orphan) {
        // A reply naming the pending command answers it. A same-name reply is taken as the answer
        // to the pending resend (the orphan's reply was most likely lost).
        const forPending = p !== null && replyCmd !== undefined && replyCmd === p.cmd;
        if (!forPending) {
          this.dropOrphan(0); // answer to a command that already timed out
          return;
        }
        if (replyCmd === orphan.cmd) this.dropOrphan(0);
      }
      if (!p) return; // unsolicited
      if (replyCmd !== undefined && replyCmd !== p.cmd) return; // stale reply for another command
      const parsed = DeviceResponseSchema.safeParse(obj);
      this.consecutiveTimeouts = 0;
      this.settle();
      if (parsed.success) p.resolve(parsed.data as DeviceResponse);
      else p.reject(new DeviceError('protocol', 'malformed response'));
      return;
    }
    if ('evt' in rec) {
      const ev = DeviceEventSchema.safeParse(obj);
      if (!ev.success) return;
      if (ev.data.evt === 'boot') {
        if (this.bootEvent !== null) {
          // the device restarted mid-session: it owes no replies for anything sent before
          this.clearOrphans();
          const p = this.pending;
          if (p) {
            this.settle();
            p.reject(new DeviceError('disconnected', 'device restarted'));
          }
        }
        this.bootEvent = ev.data;
        for (const w of [...this.bootWaiters]) w();
      }
      this.emit(ev.data);
    }
  }

  private emit(e: DeviceEvent): void {
    for (const cb of [...this.listeners]) cb(e);
  }

  private dropOrphan(i: number): void {
    const [o] = this.orphans.splice(i, 1);
    if (o) clearTimeout(o.timer);
  }

  private clearOrphans(): void {
    for (const o of this.orphans) clearTimeout(o.timer);
    this.orphans = [];
  }

  private settle(): void {
    if (this.pending) clearTimeout(this.pending.timer);
    this.pending = null;
    this.queue.shift()?.();
  }

  private markDisconnected(): void {
    this.connected = false;
    this.clearOrphans();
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
            const orphan = {
              cmd: cmd.cmd,
              timer: setTimeout(() => {
                const i = this.orphans.indexOf(orphan);
                if (i >= 0) this.orphans.splice(i, 1);
              }, SEND_TIMEOUT_MS),
            };
            this.orphans.push(orphan);
            this.consecutiveTimeouts += 1;
            this.settle();
            reject(new DeviceError('timeout'));
            // two silent commands in a row: the link is no longer trustworthy
            if (this.consecutiveTimeouts >= 2) void this.fail(true);
          }
        }, SEND_TIMEOUT_MS);
        this.pending = { cmd: cmd.cmd, resolve, reject, timer };
        this.writer.write(new TextEncoder().encode(JSON.stringify(cmd) + '\n')).catch(() => {
          void this.fail(true);
        });
      };
      if (this.pending || this.queue.length > 0) this.queue.push(start);
      else start();
    });
  }

  async disconnect(): Promise<void> {
    this.deliberate = true;
    this.markDisconnected();
    await this.releaseResources(true, true);
  }

  onEvent(cb: (e: DeviceEvent) => void): () => void {
    this.listeners.add(cb);
    return () => {
      this.listeners.delete(cb);
    };
  }
}
