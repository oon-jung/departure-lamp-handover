import { describe, expect, it } from 'vitest';
import type { ItemSlot } from '@lamp/schema';
import { configuredPreset } from '@/features/simulate/lib/configuredPreset';

const items: ItemSlot[] = [
  { id: 'earbuds', label: '에어팟', oledLabel: 'AirPods', switchIndex: 0, enabled: true },
  { id: 'custom', label: '휴대폰', oledLabel: 'Phone', switchIndex: 1, enabled: true },
  { id: 'keys', label: '열쇠', oledLabel: 'Keys', switchIndex: 2, enabled: true },
];

describe('configured presets', () => {
  it('leaves only the selected item on its assigned pad', () => {
    expect(configuredPreset('ITEM_MISSING_KEYS', items, items[0])).toMatchObject({
      label: '에어팟 두고 가기', initialRemaining: [true, false, false],
    });
    expect(configuredPreset('PICKUP_DURING_ALERT', items, items[2])).toMatchObject({
      initialRemaining: [false, false, true],
      events: [{type: 'pir'}, {type: 'switch', index: 2, remaining: false}],
    });
  });
  it('uses priority order for partial pickup even with sparse pad assignments', () => {
    expect(configuredPreset('PARTIAL_PICKUP_DURING_ALERT', [items[2], items[0]], items[2])).toMatchObject({
      initialRemaining: [true, false, true],
      events: [{type:'pir'}, {type:'switch',index:2}],
    });
  });
});
