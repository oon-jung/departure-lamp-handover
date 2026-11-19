import { beforeEach, describe, expect, it } from 'vitest';
import { useDeviceStore } from '@/store/useDeviceStore';

describe('useDeviceStore', () => {
  beforeEach(() => useDeviceStore.getState().reset());

  it('starts disconnected', () => {
    expect(useDeviceStore.getState().status).toBe('disconnected');
    expect(useDeviceStore.getState().events).toEqual([]);
  });

  it('keeps only the latest 50 events', () => {
    for (let i = 0; i < 51; i++) {
      useDeviceStore.getState().pushEvent({ evt: 'log', level: 'info', msg: `m${i}` });
    }
    const { events } = useDeviceStore.getState();
    expect(events).toHaveLength(50);
    expect(events[0]).toMatchObject({ msg: 'm1' });
    expect(events[49]).toMatchObject({ msg: 'm50' });
  });
});
