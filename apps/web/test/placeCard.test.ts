import { describe, expect, it } from 'vitest';
import { placeCard } from '@/features/tutorial/lib/placeCard';

const VW = 1000;
const VH = 800;
const CARD_W = 384;
const CARD_H = 200;

describe('placeCard', () => {
  it('centers the card when there is no target', () => {
    expect(placeCard(null, VW, VH, CARD_W, CARD_H)).toEqual({ top: 300 });
  });

  it('keeps the card centered when the target is out of the way (sidebar link)', () => {
    expect(
      placeCard({ top: 100, left: 20, width: 180, height: 44 }, VW, VH, CARD_W, CARD_H),
    ).toEqual({ top: 300 });
  });

  it('moves below a target that sits in the middle of the screen', () => {
    const rect = { top: 350, left: 300, width: 400, height: 100 };
    expect(placeCard(rect, VW, VH, CARD_W, CARD_H)).toEqual({ top: 350 + 100 + 8 + 16 });
  });

  it('moves above when there is no room below', () => {
    const rect = { top: 400, left: 300, width: 400, height: 380 };
    expect(placeCard(rect, VW, VH, CARD_W, CARD_H)).toEqual({ top: 400 - 8 - 16 - CARD_H });
  });

  it('falls to the bottom edge when the target fills the screen', () => {
    const rect = { top: 10, left: 10, width: 980, height: 780 };
    expect(placeCard(rect, VW, VH, CARD_W, CARD_H)).toEqual({ bottom: 16 });
  });
});
