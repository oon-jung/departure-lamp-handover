import type { ItemSlot } from '@lamp/schema';

export const MAX_ITEMS = 3;

/** 비어 있는 가장 작은 받침판 번호. 모두 쓰고 있으면 null. */
export function nextSwitchIndex(items: ItemSlot[]): 0 | 1 | 2 | null {
  for (const n of [0, 1, 2] as const) {
    if (!items.some((it) => it.switchIndex === n)) return n;
  }
  return null;
}

/** 직접 만든 물건을 끝에 붙인 새 배열. 받침판은 input.switchIndex가 비어 있으면 그것을, 아니면 가장 작은 빈 번호를 쓴다. 자리가 없으면 items를 그대로 돌려준다. */
export function addItem(
  items: ItemSlot[],
  input: { label: string; oledLabel: string; switchIndex?: 0 | 1 | 2 },
): ItemSlot[] {
  const wanted = input.switchIndex;
  const requestedFree = wanted !== undefined && !items.some((it) => it.switchIndex === wanted);
  const switchIndex = requestedFree ? wanted : nextSwitchIndex(items);
  if (switchIndex === null || items.length >= MAX_ITEMS) return items;
  return [...items, { id: 'custom', label: input.label, oledLabel: input.oledLabel, enabled: true, switchIndex }];
}

export function removeItem(items: ItemSlot[], index: number): ItemSlot[] {
  return items.filter((_, i) => i !== index);
}
