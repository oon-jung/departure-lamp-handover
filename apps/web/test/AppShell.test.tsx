import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { DEFAULT_CONFIG } from '@lamp/schema';

const push = vi.fn();
vi.mock('next/navigation', () => ({
  usePathname: () => '/customize/items',
  useRouter: () => ({ push }),
}));

import { AppShell } from '@/components/AppShell';
import { useLampStore } from '@/store/useLampStore';
import { useDeviceStore } from '@/store/useDeviceStore';
import { selectIsDirty } from '@/store/selectors';

describe('AppShell', () => {
  beforeEach(() => {
    cleanup();
    push.mockClear();
    localStorage.clear();
    useLampStore.getState().resetConfig();
    useDeviceStore.getState().reset();
  });

  it('renders the four sidebar items and marks the current section', () => {
    render(<AppShell title="나의 현관">x</AppShell>);
    const nav = screen.getAllByRole('navigation', { name: '주 메뉴' })[0];
    for (const label of ['홈', '대화창', '설정', '가상 시뮬레이션']) {
      expect(nav.textContent).toContain(label);
    }
    const current = nav.querySelector('[aria-current="page"]');
    expect(current?.textContent).toContain('설정');
    expect(screen.getByText('시뮬레이션 모드 · 기기 연결 안 됨')).toBeTruthy();
  });

  it('shows the device-differs hint when applied config differs', () => {
    useDeviceStore.getState().setStatus('connected');
    useDeviceStore.getState().setAppliedConfig({ ...DEFAULT_CONFIG, name: '다른' });
    render(<AppShell title="나의 현관">x</AppShell>);
    expect(screen.getByText('램프 연결됨 · 기기와 다름')).toBeTruthy();
  });

  it('sidebar blocks navigation while the draft is dirty', () => {
    useLampStore.getState().updateDraft((c) => ({ ...c, name: '수정' }));
    render(<AppShell title="나의 현관">x</AppShell>);
    fireEvent.click(screen.getAllByText('홈')[0]);
    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(screen.getByText('저장하지 않은 변경이 있어요')).toBeTruthy();
    expect(push).not.toHaveBeenCalled();

    fireEvent.click(screen.getByText('변경 버리기'));
    expect(push).toHaveBeenCalledWith('/');
    expect(selectIsDirty(useLampStore.getState())).toBe(false);
  });

  it('the brand link also guards unsaved changes', () => {
    useLampStore.getState().updateDraft(c => ({ ...c, name: '수정' }));
    render(<AppShell title="나의 현관">x</AppShell>);
    fireEvent.click(screen.getByRole('link', { name: '출발 도우미 홈' }));
    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(push).not.toHaveBeenCalled();
  });

  it('registers beforeunload only while the draft is dirty', () => {
    const blocked = (): boolean => {
      const e = new Event('beforeunload', { cancelable: true });
      window.dispatchEvent(e);
      return e.defaultPrevented;
    };
    render(<AppShell title="나의 현관">x</AppShell>);
    expect(blocked()).toBe(false);
    act(() => useLampStore.getState().updateDraft((c) => ({ ...c, name: '수정' })));
    expect(blocked()).toBe(true);
    act(() => useLampStore.getState().discardDraft());
    expect(blocked()).toBe(false);
  });

  it('keeps editing when the dialog is dismissed with 계속 수정', () => {
    useLampStore.getState().updateDraft((c) => ({ ...c, name: '수정' }));
    render(<AppShell title="나의 현관">x</AppShell>);
    fireEvent.click(screen.getAllByText('홈')[0]);
    fireEvent.click(screen.getByText('계속 수정'));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(push).not.toHaveBeenCalled();
    expect(selectIsDirty(useLampStore.getState())).toBe(true);
  });

  it('lets modifier-clicks through to the browser without opening the dialog', () => {
    useLampStore.getState().updateDraft((c) => ({ ...c, name: '수정' }));
    render(<AppShell title="나의 현관">x</AppShell>);
    const notPrevented = fireEvent.click(screen.getAllByText('홈')[0], { ctrlKey: true });
    expect(notPrevented).toBe(true);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(push).not.toHaveBeenCalled();
  });

  it('navigates directly when clean', () => {
    render(<AppShell title="나의 현관">x</AppShell>);
    fireEvent.click(screen.getAllByText('대화창')[0]);
    expect(push).toHaveBeenCalledWith('/chat');
  });
});
