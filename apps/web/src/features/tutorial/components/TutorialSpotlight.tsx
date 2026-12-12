'use client';

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { chooseSpot, placeCard, RING_RADIUS, SPOT_PAD, type SpotRect } from '../lib/placeCard';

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
  el: HTMLElement | null;
  rect: SpotRect | null;
  /** 대상 안의 눌러야 할 요소(단계의 `focus`). 대상이 화면에 다 안 들어갈 때 대신 비춘다. */
  focusEl: HTMLElement | null;
  focusRect: SpotRect | null;
}

function toRect(el: HTMLElement): SpotRect {
  const r = el.getBoundingClientRect();
  return { top: r.top, left: r.left, width: r.width, height: r.height };
}

/**
 * 비출 대상을 DOM에서 찾고 그 위치를 따라간다.
 * 추천 카드처럼 나중에 나타나는 요소도 잡도록 DOM 변화를 지켜보고, 스크롤·크기 변화마다 다시 잰다.
 * `focusKey`가 있으면 첫 번째 후보(`keys[0]`) 안에서 그 요소도 함께 찾는다.
 */
export function useTutorialTarget(keys: string[], focusKey?: string): TutorialTarget {
  const [found, setFound] = useState<{
    key: string;
    el: HTMLElement;
    focusEl: HTMLElement | null;
  } | null>(null);
  const [rects, setRects] = useState<{ rect: SpotRect | null; focusRect: SpotRect | null }>({
    rect: null,
    focusRect: null,
  });
  const joined = keys.join('|');

  useEffect(() => {
    const list = joined ? joined.split('|') : [];
    let raf = 0;
    const resolve = () => {
      const hit = findTutorialTarget(list);
      const focusEl =
        hit && focusKey && hit.key === list[0]
          ? hit.el.querySelector<HTMLElement>(`[data-tutorial="${focusKey}"]`)
          : null;
      setFound((prev) =>
        prev && hit && prev.el === hit.el && prev.focusEl === focusEl
          ? prev
          : hit
            ? { key: hit.key, el: hit.el, focusEl }
            : null,
      );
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
  }, [joined, focusKey]);

  useEffect(() => {
    if (!found) {
      const reset = requestAnimationFrame(() => setRects({ rect: null, focusRect: null }));
      return () => cancelAnimationFrame(reset);
    }
    const { el, focusEl } = found;
    const measure = () =>
      setRects({ rect: toRect(el), focusRect: focusEl ? toRect(focusEl) : null });
    const first = requestAnimationFrame(measure);
    // 대상을 찾았을 때 한 번만 스크롤한다. 눌러야 할 버튼이 있으면 그 버튼을 가운데로 가져와,
    // 대상이 화면보다 길어도 버튼은 항상 보이게 한다. 그 뒤 사용자가 스크롤해도 다시 끌어오지 않는다.
    const anchor = focusEl ?? el;
    if (typeof anchor.scrollIntoView === 'function')
      anchor.scrollIntoView({ block: 'center', behavior: 'smooth' });
    window.addEventListener('scroll', measure, { capture: true, passive: true });
    window.addEventListener('resize', measure);
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
    ro?.observe(el);
    if (focusEl) ro?.observe(focusEl);
    return () => {
      cancelAnimationFrame(first);
      window.removeEventListener('scroll', measure, { capture: true });
      window.removeEventListener('resize', measure);
      ro?.disconnect();
    };
  }, [found]);

  return {
    key: found?.key ?? null,
    el: found?.el ?? null,
    rect: rects.rect,
    focusEl: found?.focusEl ?? null,
    focusRect: rects.focusRect,
  };
}

export interface TutorialSpotlightProps {
  /** 비출 대상. null이면 화면 전체를 어둡게 하고 카드만 가운데 띄운다. */
  target: TutorialTarget | null;
  children: ReactNode;
}

const CLICK_BLOCKER = 'fixed z-30 bg-transparent';

/**
 * 게임 튜토리얼식 오버레이.
 * 대상 주변 네 면에 투명 클릭 차단막을 두어 대상 외 클릭을 막고,
 * 둥근 모서리의 컷아웃 그림자로 화면을 고르게 어둡힌 뒤 강조 테두리를 그린다.
 * 카드는 대상 옆 또는 위/아래에 정렬해 칸이 어긋나지 않게 배치한다.
 */
export function TutorialSpotlight({ target, children }: TutorialSpotlightProps) {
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
  const choice = chooseSpot(
    target?.rect ?? null,
    target?.focusRect ?? null,
    viewport.w,
    viewport.h,
    cardW,
    cardH,
  );
  const rect = choice === 'focus' ? target!.focusRect : choice === 'target' ? target!.rect : null;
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
            className={CLICK_BLOCKER}
            style={{ top: 0, left: 0, right: 0, height: hole.top }}
          />
          <div
            aria-hidden="true"
            data-tutorial-overlay="blocker"
            className={CLICK_BLOCKER}
            style={{ top: hole.bottom, left: 0, right: 0, bottom: 0 }}
          />
          <div
            aria-hidden="true"
            data-tutorial-overlay="blocker"
            className={CLICK_BLOCKER}
            style={{ top: hole.top, left: 0, width: hole.left, height: hole.bottom - hole.top }}
          />
          <div
            aria-hidden="true"
            data-tutorial-overlay="blocker"
            className={CLICK_BLOCKER}
            style={{ top: hole.top, left: hole.right, right: 0, height: hole.bottom - hole.top }}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none fixed z-30 transition-[top,left,width,height] duration-200 ease-out"
            style={{
              top: hole.top,
              left: hole.left,
              width: hole.right - hole.left,
              height: hole.bottom - hole.top,
              borderRadius: RING_RADIUS,
              boxShadow: '0 0 0 9999px rgba(24, 32, 29, 0.56)',
            }}
          />
          <div
            aria-hidden="true"
            data-tutorial-overlay="ring"
            data-tutorial-spot={choice ?? undefined}
            className="pointer-events-none fixed z-30 animate-tutorial-ring transition-[top,left,width,height] duration-200 ease-out"
            style={{
              top: hole.top,
              left: hole.left,
              width: hole.right - hole.left,
              height: hole.bottom - hole.top,
              borderRadius: RING_RADIUS,
            }}
          />
        </>
      ) : (
        <div
          aria-hidden="true"
          data-tutorial-overlay="blocker"
          className="fixed inset-0 z-30 bg-ink/58 backdrop-blur-[2px]"
        />
      )}
      <div
        ref={cardRef}
        className="fixed z-40 transition-[top,left] duration-200 ease-out"
        style={{ ...pos, width: cardW }}
      >
        {children}
      </div>
    </>
  );
}
