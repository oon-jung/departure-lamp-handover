'use client';

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { placeCard, SPOT_PAD, type SpotRect } from '../lib/placeCard';

function isVisible(el: HTMLElement): boolean {
  const h = el as HTMLElement & { checkVisibility?: () => boolean };
  return typeof h.checkVisibility === 'function' ? h.checkVisibility() : true;
}

/** `data-tutorial` 값 후보를 앞에서부터 찾아, 화면에 보이는 첫 요소를 돌려준다. */
export function findTutorialTarget(keys: string[]): { el: HTMLElement; key: string } | null {
  for (const key of keys) {
    const els = document.querySelectorAll<HTMLElement>(`[data-tutorial="${key}"]`);
    for (const el of els) if (isVisible(el)) return { el, key };
  }
  return null;
}

export interface TutorialTarget {
  key: string | null;
  rect: SpotRect | null;
}

/**
 * 비출 대상을 DOM에서 찾고 그 위치를 따라간다.
 * 추천 카드처럼 나중에 나타나는 요소도 잡도록 DOM 변화를 지켜보고, 스크롤·크기 변화마다 다시 잰다.
 */
export function useTutorialTarget(keys: string[]): TutorialTarget {
  const [el, setEl] = useState<HTMLElement | null>(null);
  const [key, setKey] = useState<string | null>(null);
  const [rect, setRect] = useState<SpotRect | null>(null);
  const joined = keys.join('|');

  useEffect(() => {
    const list = joined ? joined.split('|') : [];
    let raf = 0;
    const resolve = () => {
      const found = findTutorialTarget(list);
      setEl((prev) => (prev === (found?.el ?? null) ? prev : (found?.el ?? null)));
      setKey(found?.key ?? null);
    };
    raf = requestAnimationFrame(resolve);
    const observer = new MutationObserver(() => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(resolve);
    });
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['data-tutorial', 'class'],
    });
    return () => {
      observer.disconnect();
      cancelAnimationFrame(raf);
    };
  }, [joined]);

  useEffect(() => {
    if (!el) {
      const reset = requestAnimationFrame(() => setRect(null));
      return () => cancelAnimationFrame(reset);
    }
    const measure = () => {
      const r = el.getBoundingClientRect();
      setRect({ top: r.top, left: r.left, width: r.width, height: r.height });
    };
    const first = requestAnimationFrame(measure);
    if (typeof el.scrollIntoView === 'function')
      el.scrollIntoView({ block: 'center', behavior: 'smooth' });
    window.addEventListener('scroll', measure, { capture: true, passive: true });
    window.addEventListener('resize', measure);
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
    ro?.observe(el);
    return () => {
      cancelAnimationFrame(first);
      window.removeEventListener('scroll', measure, { capture: true });
      window.removeEventListener('resize', measure);
      ro?.disconnect();
    };
  }, [el]);

  return { key, rect };
}

export interface TutorialSpotlightProps {
  /** 비출 대상. null이면 화면 전체를 어둡게 하고 카드만 가운데 띄운다. */
  rect: SpotRect | null;
  children: ReactNode;
}

const DIM = 'fixed z-30 bg-ink/65';

/**
 * 게임 튜토리얼식 오버레이. 대상 주변 네 면을 어둡게 가려(클릭 차단) 대상만 밝게 남기고,
 * 그 둘레에 깜빡이는 테두리를 그린다. 카드는 화면 중앙에 두되 대상과 겹치면 비켜 선다.
 */
export function TutorialSpotlight({ rect, children }: TutorialSpotlightProps) {
  const cardRef = useRef<HTMLDivElement>(null);
  const [cardH, setCardH] = useState(240);
  const [viewport, setViewport] = useState({ w: 1024, h: 768 });

  useLayoutEffect(() => {
    const update = () => {
      setViewport({ w: window.innerWidth, h: window.innerHeight });
      if (cardRef.current) setCardH(cardRef.current.offsetHeight || 240);
    };
    update();
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, [children]);

  const cardW = Math.min(viewport.w - 32, 384);
  const pos = placeCard(rect, viewport.w, viewport.h, cardW, cardH);

  const hole = rect
    ? {
        top: Math.max(0, rect.top - SPOT_PAD),
        left: Math.max(0, rect.left - SPOT_PAD),
        right: Math.min(viewport.w, rect.left + rect.width + SPOT_PAD),
        bottom: Math.min(viewport.h, rect.top + rect.height + SPOT_PAD),
      }
    : null;

  return (
    <>
      {hole ? (
        <>
          <div
            aria-hidden="true"
            data-tutorial-overlay="blocker"
            className={DIM}
            style={{ top: 0, left: 0, right: 0, height: hole.top }}
          />
          <div
            aria-hidden="true"
            data-tutorial-overlay="blocker"
            className={DIM}
            style={{ top: hole.bottom, left: 0, right: 0, bottom: 0 }}
          />
          <div
            aria-hidden="true"
            data-tutorial-overlay="blocker"
            className={DIM}
            style={{ top: hole.top, left: 0, width: hole.left, height: hole.bottom - hole.top }}
          />
          <div
            aria-hidden="true"
            data-tutorial-overlay="blocker"
            className={DIM}
            style={{ top: hole.top, left: hole.right, right: 0, height: hole.bottom - hole.top }}
          />
          <div
            aria-hidden="true"
            data-tutorial-overlay="ring"
            className="pointer-events-none fixed z-30 animate-pulse rounded-card ring-4 ring-accent"
            style={{
              top: hole.top,
              left: hole.left,
              width: hole.right - hole.left,
              height: hole.bottom - hole.top,
            }}
          />
        </>
      ) : (
        <div aria-hidden="true" data-tutorial-overlay="blocker" className={`${DIM} inset-0`} />
      )}
      <div
        ref={cardRef}
        className="fixed left-1/2 z-40 w-[calc(100vw-2rem)] max-w-sm -translate-x-1/2"
        style={pos}
      >
        {children}
      </div>
    </>
  );
}
