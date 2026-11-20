import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';

vi.mock('next/navigation', () => ({
  usePathname: () => '/simulate',
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));
vi.mock('next/dynamic', () => ({
  default: () =>
    function Scene(props: { overlay?: React.ReactNode }) {
      return <div data-testid="scene">{props.overlay}</div>;
    },
}));
vi.mock('@react-three/fiber', () => ({ Canvas: () => null, useFrame: () => {} }));

import { SimulatePanel } from '@/features/simulate/components/SimulatePanel';
import { useLampStore } from '@/store/useLampStore';

beforeEach(() => {
  cleanup();
  localStorage.clear();
  useLampStore.getState().resetConfig();
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date', 'performance'] });
  vi.stubGlobal('requestAnimationFrame', (cb: (t: number) => void) =>
    setTimeout(() => cb(performance.now()), 16),
  );
  vi.stubGlobal('cancelAnimationFrame', (id: number) => clearTimeout(id));
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

describe('SimulatePanel', () => {
  it('renders the six situation buttons and the state label', () => {
    render(<SimulatePanel />);
    for (const n of ['접근 감지', '열쇠 누락', '열쇠 챙기기', '모두 챙김', '문 열림 경고', '대기로 초기화']) {
      expect(screen.getByRole('button', { name: n })).toBeTruthy();
    }
    expect(screen.getByTestId('scene').textContent).toBe('대기 · 가상 미리보기');
  });

  it('inject updates the state label after time passes', () => {
    render(<SimulatePanel />);
    click('열쇠 누락');
    click('접근 감지');
    act(() => {
      vi.advanceTimersByTime(3000);
    });
    expect(screen.getByTestId('scene').textContent).toBe('안내 중 · 가상 미리보기');
  });

  it('save button calls saveDraft and is disabled when clean', () => {
    render(<SimulatePanel />);
    const save = screen.getByRole('button', { name: '설정 저장' }) as HTMLButtonElement;
    expect(save.disabled).toBe(true);
    act(() => useLampStore.getState().updateDraft((c) => ({ ...c, name: '바뀐 이름' })));
    expect(save.disabled).toBe(false);
    fireEvent.click(save);
    expect(useLampStore.getState().config.name).toBe('바뀐 이름');
    expect(save.disabled).toBe(true);
  });

  it('preset picker plays a scenario', () => {
    render(<SimulatePanel />);
    fireEvent.change(screen.getByLabelText('프리셋 시나리오'), { target: { value: 'ALL_PACKED' } });
    fireEvent.click(screen.getAllByRole('button', { name: '재생' }).at(-1)!);
    expect(screen.getByText('재생 중: 모두 챙김')).toBeTruthy();
  });

  it('pause toggles the button label', () => {
    render(<SimulatePanel />);
    click('일시정지');
    // '재생' 버튼은 플레이어와 프리셋 선택기에 하나씩 있다.
    expect(screen.queryByRole('button', { name: '일시정지' })).toBeNull();
    expect(screen.getAllByRole('button', { name: '재생' })).toHaveLength(2);
    fireEvent.click(screen.getAllByRole('button', { name: '재생' })[0]);
    expect(screen.getByRole('button', { name: '일시정지' })).toBeTruthy();
  });
});
