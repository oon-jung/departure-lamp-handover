/** 뷰포트 기준 사각형(px). */
export interface SpotRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

/** 밝게 비추는 구멍이 대상보다 이만큼 넓다. */
export const SPOT_PAD = 8;
const GAP = 16;

export type CardPos = { top: number } | { bottom: number };

/**
 * 코치 카드 세로 위치. 기본은 화면 중앙. 중앙이 비추는 대상과 겹치면 대상 아래 → 위 순으로 피하고,
 * 그래도 자리가 없으면(대상이 화면을 거의 다 차지) 화면 아래에 둔다. 가로는 항상 중앙.
 */
export function placeCard(
  rect: SpotRect | null,
  vw: number,
  vh: number,
  cardW: number,
  cardH: number,
): CardPos {
  const centerTop = Math.max(GAP, (vh - cardH) / 2);
  if (!rect) return { top: centerTop };
  const r = {
    top: rect.top - SPOT_PAD,
    bottom: rect.top + rect.height + SPOT_PAD,
    left: rect.left - SPOT_PAD,
    right: rect.left + rect.width + SPOT_PAD,
  };
  const cardLeft = (vw - cardW) / 2;
  const overlapsX = cardLeft + cardW > r.left && cardLeft < r.right;
  const intersects = (top: number) => overlapsX && top + cardH > r.top && top < r.bottom;
  if (!intersects(centerTop)) return { top: centerTop };
  if (r.bottom + GAP + cardH <= vh) return { top: r.bottom + GAP };
  if (r.top - GAP - cardH >= 0) return { top: r.top - GAP - cardH };
  return { bottom: GAP };
}
