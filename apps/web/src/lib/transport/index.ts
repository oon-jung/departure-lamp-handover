import type { DeviceTransport } from './DeviceTransport';
import { MockTransport } from './MockTransport';
import { WebSerialTransport } from './WebSerialTransport';

export * from './DeviceTransport';
export { MockTransport } from './MockTransport';
export { WebSerialTransport } from './WebSerialTransport';

export function createTransport(
  kind: string = process.env.NEXT_PUBLIC_DEFAULT_TRANSPORT ?? 'serial',
): DeviceTransport {
  return kind === 'mock' ? new MockTransport() : new WebSerialTransport();
}
