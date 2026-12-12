import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';

const push = vi.fn();
vi.mock('next/navigation', () => ({
  usePathname: () => '/simulate',
  useRouter: () => ({ push, replace: vi.fn() }),
}));
vi.mock('next/dynamic', () => ({
  default: () =>
    function Scene(props: { overlay?: React.ReactNode; remaining?: boolean[]; oledText?: string }) {
      return <div data-testid="scene" data-pads={JSON.stringify(props.remaining)} data-oled={props.oledText}>{props.overlay}</div>;
    },
}));
vi.mock('@react-three/fiber', () => ({ Canvas: () => null, useFrame: () => {} }));

import { AppShell } from '@/components/AppShell';
import { SimulatePanel } from '@/features/simulate/components/SimulatePanel';
import { DEFAULT_CONFIG } from '@lamp/schema';
import { useLampStore } from '@/store/useLampStore';

beforeEach(() => {
  cleanup();
  push.mockClear();
  localStorage.clear();
  useLampStore.getState().setConfig(DEFAULT_CONFIG);
  vi.spyOn(useLampStore.persist, 'hasHydrated').mockReturnValue(true);
  useLampStore.getState().restartTutorial();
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
    for (const n of ['접근 감지', '지갑 누락', '지갑 챙기기', '모두 챙김', '문 열림 경고', '대기로 초기화']) {
      expect(screen.getByRole('button', { name: n })).toBeTruthy();
    }
    expect(screen.getByTestId('scene').textContent).toBe('대기 · 가상 미리보기');
  });

  it('shows technical information only when enabled', () => {
    render(<SimulatePanel />);
    expect(screen.queryByLabelText('기술 정보')).toBeNull();
    fireEvent.click(screen.getByRole('switch', { name: '기술 정보 표시' }));
    expect(screen.getByLabelText('기술 정보')).toBeTruthy();
    expect(screen.getByText('조명 밝기')).toBeTruthy();
    fireEvent.click(screen.getByRole('switch', { name: '기술 정보 표시' }));
    expect(screen.queryByLabelText('기술 정보')).toBeNull();
  });

  it('expands the same scenario with editable lamp controls', () => {
    render(<SimulatePanel />);
    expect(screen.queryByText('블렌더 애니메이션')).toBeNull();
    click('확대');
    expect(screen.getByRole('dialog', { name: '시뮬레이션 확대' })).toBeTruthy();
    fireEvent.change(screen.getByLabelText('좌우 각도'), {target:{value:'72'}});
    expect(useLampStore.getState().draft.calibration.pan.rest).toBe(72);
    click('문 열림 경고');
    click('축소');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByTestId('scene').textContent).toContain('경고');
  });

  it('inject updates the state label after time passes', () => {
    render(<SimulatePanel />);
    click('지갑 누락');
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
    expect(useLampStore.getState().config?.name).toBe('바뀐 이름');
    expect(save.disabled).toBe(true);
  });

  it('keeps the pad, preset name and OLED on the same configured item', () => {
    useLampStore.getState().setConfig({ ...DEFAULT_CONFIG, items: [
      { id: 'earbuds', label: '에어팟', oledLabel: 'AirPods', switchIndex: 0, enabled: true },
      { id: 'custom', label: '휴대폰', oledLabel: 'Phone', switchIndex: 1, enabled: true },
      { id: 'keys', label: '열쇠', oledLabel: 'Keys', switchIndex: 2, enabled: true },
    ] });
    render(<SimulatePanel />);
    const scene = screen.getByTestId('scene');
    for (const [slot, name, oled, pads] of [
      ['0', '에어팟', 'AirPods', '[true,false,false]'],
      ['2', '열쇠', 'Keys', '[false,false,true]'],
    ]) {
      fireEvent.change(screen.getByLabelText('테스트할 물건'), {target:{value:slot}});
      click('프리셋 재생');
      fireEvent.change(screen.getByLabelText('타임라인 위치'), {target:{value:'2700'}});
      expect(screen.getByText(`재생 중: ${name} 두고 가기`)).toBeTruthy();
      expect(scene.dataset.pads).toBe(pads);
      expect(scene.dataset.oled).toBe(`Missing:\n${oled}`);
    }
  });

  it('previews the chat proposal while the saved setup is different', () => {
    useLampStore.getState().setProposal({ ...DEFAULT_CONFIG, items: [{
      id: 'earbuds', label: '에어팟', oledLabel: 'AirPods', enabled: true, switchIndex: 2,
    }] });
    render(<SimulatePanel previewProposal />);
    expect(screen.getByRole('button', { name: '에어팟 누락' })).toBeTruthy();
    fireEvent.change(screen.getByLabelText('타임라인 위치'), {target:{value:'2700'}});
    expect(screen.getByTestId('scene').dataset.oled).toBe('Missing:\nAirPods');
    expect(useLampStore.getState().config).toEqual(DEFAULT_CONFIG);
    click('이 설정 적용');
    expect(useLampStore.getState().config?.items.map(i => i.label)).toEqual(['에어팟']);
  });

  it('preset picker plays a scenario', () => {
    render(<SimulatePanel />);
    fireEvent.change(screen.getByLabelText('프리셋 시나리오'), { target: { value: 'ALL_PACKED' } });
    click('프리셋 재생');
    expect(screen.getByText('재생 중: 모두 챙김')).toBeTruthy();
  });

  it('pause toggles the button label', () => {
    render(<SimulatePanel />);
    click('일시정지');
    expect(screen.queryByRole('button', { name: '일시정지' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '재생' }));
    expect(screen.getByRole('button', { name: '일시정지' })).toBeTruthy();
  });

  it('seeks timeline position via the range scrubber', () => {
    render(<SimulatePanel />);
    fireEvent.change(screen.getByLabelText('프리셋 시나리오'), { target: { value: 'ALL_PACKED' } });
    click('프리셋 재생');
    const slider = screen.getByLabelText('타임라인 위치') as HTMLInputElement;
    fireEvent.change(slider, { target: { value: '1500' } });
    expect(Number(slider.value)).toBe(1500);
  });
});

describe('SimulatePanel unconfigured', () => {
  it('shows 먼저 설정을 만들어 주세요 when the draft has no items', () => {
    useLampStore.getState().resetConfig();
    render(<SimulatePanel />);
    expect(screen.getByText('먼저 설정을 만들어 주세요')).toBeTruthy();
    expect(screen.getByRole('link', { name: '대화로 정하기' }).getAttribute('href')).toBe('/chat');
    expect(screen.getByRole('link', { name: '직접 설정' }).getAttribute('href')).toBe('/customize/items');
    expect(screen.queryByRole('button', { name: '설정 저장' })).toBeNull();
    expect(useLampStore.getState().tutorial.simulateVisited).toBe(false);
  });

  it('shows a skeleton instead of the empty copy before hydration', () => {
    useLampStore.getState().resetConfig();
    vi.spyOn(useLampStore.persist, 'hasHydrated').mockReturnValue(false);
    const { container } = render(<SimulatePanel />);
    expect(screen.queryByText(/먼저 설정을/)).toBeNull();
    expect(screen.queryByText('상황 테스트')).toBeNull();
    expect(container.querySelector('.bg-soft')).not.toBeNull();
  });

  it('points to the chat proposal when unconfigured with a pending proposal', () => {
    useLampStore.getState().resetConfig();
    useLampStore.getState().setProposal(DEFAULT_CONFIG);
    render(<SimulatePanel />);
    expect(screen.getByText('추천 설정을 먼저 적용해 주세요')).toBeTruthy();
    expect(screen.getByRole('link', { name: '추천 보기' }).getAttribute('href')).toBe('/chat');
    expect(screen.queryByText('먼저 설정을 만들어 주세요')).toBeNull();
  });

  it('marks simulateVisited only when the user plays or injects, not on render', () => {
    render(<SimulatePanel />);
    expect(useLampStore.getState().tutorial.simulateVisited).toBe(false);
    act(() => click('지갑 누락'));
    expect(useLampStore.getState().tutorial.simulateVisited).toBe(true);
  });
});

describe('설정 수정 navigation guard', () => {
  // The tutorial coach is also a dialog; these tests look for the unsaved-changes one.
  beforeEach(() => useLampStore.getState().dismissTutorial());

  const renderShell = () => {
    render(
      <AppShell title="나의 현관">
        <SimulatePanel />
      </AppShell>,
    );
  };

  it('dirty draft opens the unsaved-changes dialog instead of navigating', () => {
    renderShell();
    act(() => useLampStore.getState().updateDraft((c) => ({ ...c, name: '바뀐 이름' })));
    fireEvent.click(screen.getByText('설정 수정'));
    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(screen.getByRole('button', { name: '계속 수정' })).toBeTruthy();
    expect(push).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: '변경 버리기' }));
    expect(push).toHaveBeenCalledWith('/customize');
    const { draft, config } = useLampStore.getState();
    expect(draft).toEqual(config);
  });

  it('clean draft navigates immediately', () => {
    renderShell();
    fireEvent.click(screen.getByText('설정 수정'));
    expect(push).toHaveBeenCalledWith('/customize');
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('modifier-click bypasses the guard', () => {
    renderShell();
    act(() => useLampStore.getState().updateDraft((c) => ({ ...c, name: '바뀐 이름' })));
    fireEvent.click(screen.getByText('설정 수정'), { metaKey: true });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(push).not.toHaveBeenCalled();
  });
});
