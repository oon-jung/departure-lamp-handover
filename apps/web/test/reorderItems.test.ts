import { describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG } from '@lamp/schema';
import { reorderItems } from '@/features/customize/lib/reorderItems';

const ids = (items: typeof DEFAULT_CONFIG.items) => items.map((i) => i.id);

describe('reorderItems', () => {
  it('moves an item and does not mutate the original', () => {
    const items = DEFAULT_CONFIG.items;
    const original = ids(items);
    const next = reorderItems(items, 0, 1);
    expect(ids(next)).toEqual(['keys', 'wallet', 'umbrella']);
    expect(ids(items)).toEqual(original);
    expect(next).not.toBe(items);
  });

  it('returns an unchanged copy for out-of-range or identical indexes', () => {
    const items = DEFAULT_CONFIG.items;
    expect(ids(reorderItems(items, 1, 1))).toEqual(ids(items));
    expect(ids(reorderItems(items, -1, 1))).toEqual(ids(items));
    expect(ids(reorderItems(items, 0, 3))).toEqual(ids(items));
  });
});
