import { describe, expect, it } from 'vitest';
import { cardFitsAround, chooseSpot, placeCard } from '@/features/tutorial/lib/placeCard';

const VW = 1000;
const VH = 800;
const CARD_W = 384;
const CARD_H = 200;

describe('placeCard', () => {
  it('centers the card when there is no target', () => {
    expect(placeCard(null, VW, VH, CARD_W, CARD_H)).toEqual({ top: 300, left: 308 });
  });

  it('keeps the card centered when the target is out of the way (sidebar link)', () => {
    expect(
      placeCard({ top: 100, left: 20, width: 180, height: 44 }, VW, VH, CARD_W, CARD_H),
    ).toEqual({ top: 300, left: 308 });
  });

  it('places beside (right) a left-column target when room is available', () => {
    const rect = { top: 200, left: 260, width: 320, height: 220 };
    // r.right = 588; 588 + 16 + 384 = 988 > 984 (1000 - 16), let's use VW = 1200 for desktop 2-col
    expect(placeCard(rect, 1200, VH, CARD_W, CARD_H)).toEqual({
      top: 200 - 8,
      left: 260 + 320 + 8 + 16,
    });
  });

  it('places beside (left) a right-column target when right has no room', () => {
    const rect = { top: 200, left: 720, width: 420, height: 220 };
    expect(placeCard(rect, 1200, VH, CARD_W, CARD_H)).toEqual({
      top: 200 - 8,
      left: 720 - 8 - 16 - CARD_W,
    });
  });

  it('moves below a centered target and aligns horizontally with it', () => {
    const rect = { top: 350, left: 300, width: 400, height: 100 };
    expect(placeCard(rect, VW, VH, CARD_W, CARD_H)).toEqual({
      top: 350 + 100 + 8 + 16,
      left: 308,
    });
  });

  it('moves above when there is no room below or beside', () => {
    const rect = { top: 400, left: 200, width: 600, height: 380 };
    expect(placeCard(rect, VW, VH, CARD_W, CARD_H)).toEqual({
      top: 400 - 8 - 16 - CARD_H,
      left: 308,
    });
  });

  it('falls to the bottom edge when the target fills the screen', () => {
    const rect = { top: 10, left: 10, width: 980, height: 780 };
    expect(placeCard(rect, VW, VH, CARD_W, CARD_H)).toEqual({ bottom: 16, left: 308 });
  });
});

describe('chooseSpot', () => {
  const button = { top: 600, left: 40, width: 300, height: 44 };

  it('lights nothing without a target', () => {
    expect(chooseSpot(null, button, VW, VH, CARD_W, CARD_H)).toBeNull();
  });

  it('lights the whole target when the card can sit beside it without overlapping', () => {
    const card = { top: 100, left: 20, width: 340, height: 400 };
    expect(cardFitsAround(card, VW, VH, CARD_W, CARD_H)).toBe(true);
    expect(chooseSpot(card, button, VW, VH, CARD_W, CARD_H)).toBe('target');
  });

  it('lights only the button when the card would have to cover the target (phone, target centered)', () => {
    // 660px 화면에 361px 카드가 가운데 있으면 위(150px)·아래(142px) 어디에도 250px 카드가 못 들어간다.
    const card = { top: 150, left: 16, width: 358, height: 361 };
    expect(cardFitsAround(card, 390, 660, 358, 250)).toBe(false);
    expect(chooseSpot(card, button, 390, 660, 358, 250)).toBe('focus');
  });

  it('still lights the whole target when there is no button to fall back to', () => {
    const card = { top: 150, left: 16, width: 358, height: 361 };
    expect(chooseSpot(card, null, 390, 660, 358, 250)).toBe('target');
  });
});
