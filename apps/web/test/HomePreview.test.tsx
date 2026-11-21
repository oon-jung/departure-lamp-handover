import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen } from '@testing-library/react';
import { DEFAULT_CONFIG } from '@lamp/schema';

vi.mock('next/dynamic', () => ({
  default: () =>
    function Scene(props: { overlay?: React.ReactNode }) {
      return <div data-testid="scene">{props.overlay}</div>;
    },
}));
vi.mock('@react-three/fiber', () => ({ Canvas: () => null, useFrame: () => {} }));

import { HomePreview } from '@/features/home/components/HomePreview';
import { useLampStore } from '@/store/useLampStore';

beforeEach(() => {
  cleanup();
  localStorage.clear();
  useLampStore.getState().setConfig(DEFAULT_CONFIG);
  vi.spyOn(useLampStore.persist, 'hasHydrated').mockReturnValue(true);
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date', 'performance'] });
  vi.stubGlobal('requestAnimationFrame', (cb: (t: number) => void) =>
    setTimeout(() => cb(performance.now()), 16),
  );
  vi.stubGlobal('cancelAnimationFrame', (id: number) => clearTimeout(id));
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('HomePreview', () => {
  it('renders the scene with the zoom link', () => {
    render(<HomePreview />);
    expect(screen.getByTestId('scene')).toBeTruthy();
    expect(screen.getByRole('link', { name: '미리보기 확대' }).getAttribute('href')).toBe('/simulate');
  });

  it('shows the MISSING caption while the keys alert plays', () => {
    render(<HomePreview />);
    act(() => {
      vi.advanceTimersByTime(3000);
    });
    expect(screen.getByText('두고 가는 물건을 알려 주고 있어요.')).toBeTruthy();
    expect(screen.getByText('램프를 연결하면 실제 상태를 확인할 수 있어요.')).toBeTruthy();
  });

  it('renders the idle scene with 설정 전 overlay when unconfigured', () => {
    useLampStore.getState().resetConfig();
    render(<HomePreview />);
    expect(screen.getByTestId('scene')).toBeTruthy();
    expect(screen.getByText(/설정 전/)).toBeTruthy();
    expect(screen.getByText('설정하면 램프 동작을 미리 볼 수 있어요.')).toBeTruthy();
    expect(screen.queryByRole('link', { name: '미리보기 확대' })).toBeNull();
  });

  it('renders only a skeleton before hydration', () => {
    vi.spyOn(useLampStore.persist, 'hasHydrated').mockReturnValue(false);
    useLampStore.getState().resetConfig();
    const { container } = render(<HomePreview />);
    expect(screen.queryByText(/설정 전/)).toBeNull();
    expect(screen.queryByTestId('scene')).toBeNull();
    expect(container.querySelector('.bg-soft')).toBeTruthy();
  });
});
