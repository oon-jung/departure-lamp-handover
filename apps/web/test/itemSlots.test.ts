import { describe, expect, it } from 'vitest';
import type { ItemSlot } from '@lamp/schema';
import { addItem, nextSwitchIndex, removeItem } from '@/features/customize/lib/itemSlots';

const slot = (switchIndex: 0 | 1 | 2, label = `물건${switchIndex}`): ItemSlot => ({
  id: 'custom',
  label,
  oledLabel: 'Item',
  enabled: true,
  switchIndex,
});

describe('nextSwitchIndex', () => {
  it('returns the smallest free index, or null when full', () => {
    expect(nextSwitchIndex([])).toBe(0);
    expect(nextSwitchIndex([slot(0), slot(2)])).toBe(1);
    expect(nextSwitchIndex([slot(0), slot(1), slot(2)])).toBeNull();
  });
});

describe('addItem', () => {
  it('appends a custom enabled item on the next free switch', () => {
    expect(addItem([], { label: '텀블러', oledLabel: 'Tumbler' })).toEqual([
      { id: 'custom', label: '텀블러', oledLabel: 'Tumbler', enabled: true, switchIndex: 0 },
    ]);
  });
  it('uses an explicit switchIndex when it is free', () => {
    const out = addItem([slot(0)], { label: '텀블러', oledLabel: 'Tumbler', switchIndex: 2 });
    expect(out[1].switchIndex).toBe(2);
  });
  it('falls back to the next free switch when the requested one is taken', () => {
    const out = addItem([slot(0), slot(2)], { label: '텀블러', oledLabel: 'Tumbler', switchIndex: 2 });
    expect(out[2].switchIndex).toBe(1);
  });
  it('returns the same items when full', () => {
    const full = [slot(0), slot(1), slot(2)];
    expect(addItem(full, { label: '넷째', oledLabel: 'Four' })).toBe(full);
  });
});

describe('removeItem', () => {
  it('removes the item at the index without mutating', () => {
    const items = [slot(0, 'a'), slot(1, 'b'), slot(2, 'c')];
    expect(removeItem(items, 1).map((i) => i.label)).toEqual(['a', 'c']);
    expect(items).toHaveLength(3);
  });
});
