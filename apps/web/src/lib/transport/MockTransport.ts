import { DEFAULT_CONFIG, LampConfigSchema, type LampConfig } from '@lamp/schema';
import {
  DeviceError,
  type DeviceCommand,
  type DeviceEvent,
  type DeviceInfo,
  type DeviceResponse,
  type DeviceTransport,
} from './DeviceTransport';

export interface MockOptions {
  failNvs?: boolean;
  latencyMs?: number;
}

export class MockTransport implements DeviceTransport {
  readonly kind = 'mock' as const;
  private connected = false;
  private config: LampConfig = DEFAULT_CONFIG;
  private pir = false;
  private remaining: [boolean, boolean, boolean] = [true, true, true];
  private door = false;
  private state = 'IDLE';
  private listeners = new Set<(e: DeviceEvent) => void>();

  constructor(private opts: MockOptions = {}) {}

  private emit(e: DeviceEvent): void {
    for (const cb of [...this.listeners]) cb(e);
  }

  private async delay(): Promise<void> {
    const ms = this.opts.latencyMs ?? 0;
    if (ms > 0) await new Promise<void>((r) => setTimeout(r, ms));
  }

  async connect(): Promise<DeviceInfo> {
    await this.delay();
    this.connected = true;
    this.emit({ evt: 'boot', fw: 'mock', configLoaded: true });
    return { fw: 'mock', schemaVersion: 1, configLoaded: true };
  }

  async disconnect(): Promise<void> {
    this.connected = false;
  }

  async send(cmd: DeviceCommand): Promise<DeviceResponse> {
    if (!this.connected) throw new DeviceError('disconnected');
    await this.delay();
    if (!this.connected) throw new DeviceError('disconnected');
    const name = (cmd as { cmd: string }).cmd;
    switch (cmd.cmd) {
      case 'ping':
        return { ok: true, cmd: 'ping', fw: 'mock', schemaVersion: 1 };
      case 'setConfig': {
        const parsed = LampConfigSchema.safeParse(cmd.config);
        if (!parsed.success) {
          const issue = parsed.error.issues[0];
          const path = issue?.path.join('.') ?? '';
          return {
            ok: false,
            cmd: 'setConfig',
            error: path ? `${path}: ${issue?.message}` : (issue?.message ?? 'invalid config'),
          };
        }
        this.config = parsed.data;
        return this.opts.failNvs
          ? { ok: true, cmd: 'setConfig', persisted: false, warning: 'nvs_save_failed' }
          : { ok: true, cmd: 'setConfig', persisted: true };
      }
      case 'getConfig':
        return { ok: true, cmd: 'getConfig', config: this.config };
      case 'getSensors':
        return {
          ok: true,
          cmd: 'getSensors',
          pir: this.pir,
          remaining: this.remaining,
          door: this.door,
          state: this.state,
        };
      case 'mock':
        this.pir = cmd.pir;
        this.remaining = [...cmd.remaining];
        this.door = cmd.door;
        this.emit({
          evt: 'sensors',
          pir: this.pir,
          remaining: [...this.remaining],
          door: this.door,
        });
        return { ok: true, cmd: 'mock' };
      case 'arm':
      case 'mode':
      case 'setServo':
      case 'test':
        return { ok: true, cmd: cmd.cmd };
      default:
        return { ok: false, cmd: name, error: 'unknown cmd' };
    }
  }

  onEvent(cb: (e: DeviceEvent) => void): () => void {
    this.listeners.add(cb);
    return () => {
      this.listeners.delete(cb);
    };
  }
}
