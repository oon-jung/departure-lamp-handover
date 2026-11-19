import { afterEach, describe, expect, it, vi } from 'vitest';
import { isWebSerialSupported } from '@/lib/transport/DeviceTransport';

describe('isWebSerialSupported', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('is false when navigator has no serial', () => {
    vi.stubGlobal('navigator', {});
    expect(isWebSerialSupported()).toBe(false);
  });

  it('is true when navigator.serial exists', () => {
    vi.stubGlobal('navigator', { serial: {} });
    expect(isWebSerialSupported()).toBe(true);
  });

  it('is false when navigator is undefined (SSR)', () => {
    vi.stubGlobal('navigator', undefined);
    expect(isWebSerialSupported()).toBe(false);
  });
});
