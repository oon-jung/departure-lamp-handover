/** 뷰포트 기준 사각형(px). */
export interface SpotRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

/** 밝게 비추는 구멍이 대상보다 이만큼 넓다. */
export const SPOT_PAD = 8;
/** 구멍 테두리의 모서리 반지름. 카드(`--radius-card` 12px)와 동심이 되도록 여백만큼 더 크다. */
export const RING_RADIUS = 12 + SPOT_PAD;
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

/** 코치 카드가 지금 위치의 대상과 겹치지 않게 놓일 수 있는지. (`placeCard`의 마지막 선택지만 겹친다.) */
export function cardFitsAround(
  rect: SpotRect,
  vw: number,
  vh: number,
  cardW: number,
  cardH: number,
): boolean {
  return !('bottom' in placeCard(rect, vw, vh, cardW, cardH));
}

/**
 * 실제로 비출 사각형. 대상 전체를 비추고도 카드가 겹치지 않게 놓이면 대상을, 아니면(휴대폰에서
 * 추천 카드처럼 화면을 거의 다 차지할 때) 눌러야 할 버튼(`focus`)만 비춘다. 그래야 카드가 버튼을 덮지 않는다.
 */
export function chooseSpot(
  rect: SpotRect | null,
  focus: SpotRect | null,
  vw: number,
  vh: number,
  cardW: number,
  cardH: number,
): 'target' | 'focus' | null {
  if (!rect) return null;
  if (focus && !cardFitsAround(rect, vw, vh, cardW, cardH)) return 'focus';
  return 'target';
}
