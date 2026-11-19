import type { ItemSlot } from '@lamp/schema';

/** from 위치의 물건을 to 위치로 옮긴 새 배열을 돌려준다. 원본은 바꾸지 않는다. */
export function reorderItems(items: ItemSlot[], from: number, to: number): ItemSlot[] {
  const next = items.slice();
  const inRange = (i: number) => Number.isInteger(i) && i >= 0 && i < items.length;
  if (from === to || !inRange(from) || !inRange(to)) return next;
  const [moved] = next.splice(from, 1);
  next.splice(to, 0, moved);
  return next;
}
