import { useEffect, useMemo } from 'react';
import { CanvasTexture, LinearFilter, SRGBColorSpace } from 'three';

// 한국어 라벨을 캔버스에 그려 스프라이트로 띄운다. drei Html은 React 19에서 별도 루트를
// 동기 언마운트하다 실패해 아무것도 그리지 않으므로 쓰지 않는다. 글꼴은 페이지 CSS와 같다.
const FONT = '600 28px Pretendard, "Apple SD Gothic Neo", "Noto Sans KR", sans-serif';
const CHIP_H = 44;
const PAD_X = 16;
const RADIUS = 10;
const DPR = 2;
const COLOR_CHIP = 'rgba(247, 246, 242, 0.92)'; // --color-bg
const COLOR_TEXT = '#252D2A'; // --color-ink

export interface TextSpriteProps {
  text: string;
  position: [number, number, number];
  /** 월드 단위 높이(m). */
  height?: number;
}

interface Drawn {
  texture: CanvasTexture<OffscreenCanvas>;
  aspect: number;
}

/** OffscreenCanvas가 있는 브라우저에서만 그린다(SSR·jsdom에서는 null). */
function draw(text: string): Drawn | null {
  if (typeof OffscreenCanvas === 'undefined') return null;
  const probe = new OffscreenCanvas(1, 1).getContext('2d');
  if (!probe) return null;
  probe.font = FONT;
  const w = Math.ceil(probe.measureText(text).width) + PAD_X * 2;
  const canvas = new OffscreenCanvas(w * DPR, CHIP_H * DPR);
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.scale(DPR, DPR);
  ctx.fillStyle = COLOR_CHIP;
  if (typeof ctx.roundRect === 'function') {
    ctx.beginPath();
    ctx.roundRect(0, 0, w, CHIP_H, RADIUS);
    ctx.fill();
  } else {
    ctx.fillRect(0, 0, w, CHIP_H);
  }
  ctx.font = FONT;
  ctx.fillStyle = COLOR_TEXT;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, w / 2, CHIP_H / 2);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.minFilter = LinearFilter;
  return { texture, aspect: w / CHIP_H };
}

/** 항상 카메라를 향하는 텍스트 칩. */
export function TextSprite({ text, position, height = 0.05 }: TextSpriteProps) {
  const drawn = useMemo(() => draw(text), [text]);
  useEffect(() => () => drawn?.texture.dispose(), [drawn]);
  if (!drawn) return null;
  return (
    <sprite position={position} scale={[height * drawn.aspect, height, 1]} renderOrder={10}>
      <spriteMaterial map={drawn.texture} transparent depthTest={false} />
    </sprite>
  );
}
