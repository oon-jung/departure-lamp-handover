import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { hydrateRoot } from 'react-dom/client';
import { DEFAULT_CONFIG } from '@lamp/schema';
import { EMPTY_DRAFT, INITIAL_TUTORIAL } from '@/store/useLampStore';

vi.mock('next/link', () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

describe('store hydration', () => {
  beforeEach(() => {
    vi.resetModules();
    localStorage.clear();
  });

  it('first client render matches the server HTML for a returning visitor, then rehydrates', async () => {
    const saved = {
      ...DEFAULT_CONFIG,
      items: DEFAULT_CONFIG.items.map((it, i) => (i === 0 ? { ...it, label: '저장된물건' } : it)),
    };
    // 보관소는 페이지 수명 메모리라, 같은 모듈 인스턴스의 lampStorage에 심어야 StoreHydrator가 읽는다.
    const { useLampStore, lampStorage } = await import('@/store/useLampStore');
    lampStorage.setItem(
      'lamp-config-v1',
      JSON.stringify({
        state: {
          config: saved,
          draft: saved,
          messages: [],
          proposal: null,
          tutorial: INITIAL_TUTORIAL,
        },
        version: 4,
      }),
    );
    const { StoreHydrator } = await import('@/store/StoreHydrator');
    const { ItemsCard } = await import('@/features/home/components/ItemsCard');

    const App = ({ hydrate }: { hydrate: boolean }) => (
      <>
        {hydrate ? <StoreHydrator /> : null}
        <ItemsCard />
      </>
    );
    const html = renderToString(<App hydrate={false} />);
    expect(html).not.toContain('저장된물건');
    expect(html).not.toContain('아직 챙길 물건이 없어요');

    const container = document.createElement('div');
    container.innerHTML = html;
    document.body.appendChild(container);
    const errors: unknown[] = [];
    let root!: ReturnType<typeof hydrateRoot>;
    await act(async () => {
      root = hydrateRoot(container, <App hydrate={false} />, {
        onRecoverableError: (e) => errors.push(e),
      });
    });
    expect(errors).toEqual([]);
    expect(container.textContent).not.toContain('저장된물건');

    await act(async () => {
      root.render(<App hydrate />);
    });
    expect(useLampStore.getState().config?.items[0].label).toBe('저장된물건');
    expect(container.textContent).toContain('저장된물건');
    expect(errors).toEqual([]);
  });

  it('shows the empty state after hydration when nothing is persisted', async () => {
    const { StoreHydrator } = await import('@/store/StoreHydrator');
    const { ItemsCard } = await import('@/features/home/components/ItemsCard');
    const container = document.createElement('div');
    document.body.appendChild(container);
    let root!: ReturnType<typeof hydrateRoot>;
    const App = ({ hydrate }: { hydrate: boolean }) => (
      <>
        {hydrate ? <StoreHydrator /> : null}
        <ItemsCard />
      </>
    );
    container.innerHTML = renderToString(<App hydrate={false} />);
    await act(async () => {
      root = hydrateRoot(container, <App hydrate={false} />);
    });
    expect(container.textContent).not.toContain('아직 챙길 물건이 없어요');
    await act(async () => {
      root.render(<App hydrate />);
    });
    expect(container.textContent).toContain('아직 챙길 물건이 없어요');
  });

  it('falls back to unconfigured when the persisted config is invalid', async () => {
    const { useLampStore, lampStorage } = await import('@/store/useLampStore');
    lampStorage.setItem(
      'lamp-config-v1',
      JSON.stringify({
        state: {
          config: { bogus: true },
          draft: { bogus: true },
          messages: [],
          proposal: null,
          tutorial: INITIAL_TUTORIAL,
        },
        version: 4,
      }),
    );
    await useLampStore.persist.rehydrate();
    expect(useLampStore.getState().config).toBeNull();
    expect(useLampStore.getState().draft).toEqual(EMPTY_DRAFT);
  });
});
