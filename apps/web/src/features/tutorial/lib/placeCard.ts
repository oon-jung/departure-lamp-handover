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

export type CardPos = { top: number; left: number } | { bottom: number; left: number };

const clamp = (v: number, min: number, max: number) => Math.min(Math.max(v, min), Math.max(min, max));

/**
 * 코치 카드 위치. 기본은 화면 중앙이며, 중앙이 대상과 겹치면
 * 대상 옆(오른쪽 → 왼쪽) → 아래 → 위 순으로 비켜 선다.
 * 아래/위로 배치할 때는 대상의 가로 중앙에 맞춰 칸 어긋남을 막고,
 * 자리가 전혀 없으면 화면 하단에 둔다.
 */
export function placeCard(
  rect: SpotRect | null,
  vw: number,
  vh: number,
  cardW: number,
  cardH: number,
): CardPos {
  const centerLeft = Math.max(GAP, (vw - cardW) / 2);
  const centerTop = Math.max(GAP, (vh - cardH) / 2);
  if (!rect) return { top: centerTop, left: centerLeft };

  const r = {
    top: rect.top - SPOT_PAD,
    bottom: rect.top + rect.height + SPOT_PAD,
    left: rect.left - SPOT_PAD,
    right: rect.left + rect.width + SPOT_PAD,
  };

  const overlapsCenter =
    centerLeft + cardW > r.left &&
    centerLeft < r.right &&
    centerTop + cardH > r.top &&
    centerTop < r.bottom;

  if (!overlapsCenter) return { top: centerTop, left: centerLeft };

  // 데스크톱 2열 레이아웃 등 좌/우 여백이 충분하면 대상 바로 옆 열에 맞춘다.
  const sideTop = clamp(r.top, GAP, vh - cardH - GAP);
  if (r.right + GAP + cardW <= vw - GAP) return { top: sideTop, left: r.right + GAP };
  if (r.left - GAP - cardW >= GAP) return { top: sideTop, left: r.left - GAP - cardW };

  // 위/아래로 배치할 때는 뷰포트 중앙이 아닌 대상의 가로 중심에 정렬한다.
  const alignedLeft = clamp(r.left + (r.right - r.left - cardW) / 2, GAP, vw - cardW - GAP);
  if (r.bottom + GAP + cardH <= vh - GAP) return { top: r.bottom + GAP, left: alignedLeft };
  if (r.top - GAP - cardH >= GAP) return { top: r.top - GAP - cardH, left: alignedLeft };

  return { bottom: GAP, left: centerLeft };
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
  if (focus && (rect.height > vh - GAP * 2 || !cardFitsAround(rect, vw, vh, cardW, cardH))) {
    return 'focus';
  }
  return 'target';
}
