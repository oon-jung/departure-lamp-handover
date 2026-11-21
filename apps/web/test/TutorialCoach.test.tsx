import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { DEFAULT_CONFIG } from '@lamp/schema';

const push = vi.fn();
let pathname = '/';
vi.mock('next/navigation', () => ({
  usePathname: () => pathname,
  useRouter: () => ({ push }),
}));

import { DONE_TITLE, TutorialCoach, TutorialRestart, WELCOME_TITLE } from '@/features/tutorial/components/TutorialCoach';
import { INITIAL_TUTORIAL, useLampStore } from '@/store/useLampStore';

beforeEach(() => {
  cleanup();
  push.mockClear();
  pathname = '/';
  localStorage.clear();
  useLampStore.setState({ config: null, proposal: null, messages: [], tutorial: INITIAL_TUTORIAL });
  vi.spyOn(useLampStore.persist, 'hasHydrated').mockReturnValue(true);
});

afterEach(() => {
  vi.restoreAllMocks();
});

const coach = () => screen.getByRole('dialog', { name: '튜토리얼' });

describe('TutorialCoach', () => {
  it('renders nothing before hydration', () => {
    vi.spyOn(useLampStore.persist, 'hasHydrated').mockReturnValue(false);
    const { container } = render(<TutorialCoach />);
    expect(container.innerHTML).toBe('');
  });

  it('first visit: welcome popup lists the four steps; 시작하기 opens the chat and shows step 1', () => {
    render(<TutorialCoach />);
    expect(screen.getByText(WELCOME_TITLE)).toBeTruthy();
    expect(screen.getAllByRole('listitem')).toHaveLength(4);
    fireEvent.click(screen.getByRole('button', { name: '시작하기' }));
    expect(push).toHaveBeenCalledWith('/chat');
    expect(useLampStore.getState().tutorial.started).toBe(true);
    expect(screen.queryByText(WELCOME_TITLE)).toBeNull();
    expect(coach().textContent).toContain('튜토리얼 1 / 4');
    expect(coach().textContent).toContain('자주 잊는 물건 말하기');
  });

  it('has no 다음 button: the step only advances when the real action happened', () => {
    useLampStore.setState({ tutorial: { ...INITIAL_TUTORIAL, started: true } });
    pathname = '/chat';
    render(<TutorialCoach />);
    expect(screen.queryByRole('button', { name: /다음/ })).toBeNull();
    // On the step's own page there is no navigation button either.
    expect(screen.queryByRole('button', { name: '대화창 열기' })).toBeNull();
    expect(coach().textContent).toContain('1 / 4');
    // A proposal arriving (the real action) moves to step 2.
    act(() => useLampStore.getState().setProposal(DEFAULT_CONFIG));
    expect(coach().textContent).toContain('2 / 4');
    expect(coach().textContent).toContain('추천 설정 적용하기');
    // Applying it (the real action) moves to step 3 and points to the preview page.
    act(() => useLampStore.getState().acceptProposal());
    expect(coach().textContent).toContain('3 / 4');
    fireEvent.click(screen.getByRole('button', { name: '미리보기 열기' }));
    expect(push).toHaveBeenCalledWith('/simulate');
  });

  it('shows the navigation button only when away from the step page', () => {
    useLampStore.setState({ tutorial: { ...INITIAL_TUTORIAL, started: true } });
    pathname = '/customize';
    render(<TutorialCoach />);
    fireEvent.click(screen.getByRole('button', { name: '대화창 열기' }));
    expect(push).toHaveBeenCalledWith('/chat');
  });

  it('step 4 offers 여기서 마치기; all done shows the completion card and 닫기 dismisses', () => {
    useLampStore.setState({
      config: DEFAULT_CONFIG,
      tutorial: { ...INITIAL_TUTORIAL, started: true, simulateVisited: true },
    });
    pathname = '/apply';
    render(
      <>
        <TutorialCoach />
        <TutorialRestart />
      </>,
    );
    expect(coach().textContent).toContain('4 / 4');
    expect(screen.getByRole('button', { name: '여기서 마치기' })).toBeTruthy();
    act(() => useLampStore.getState().markApplied());
    expect(screen.getByText(DONE_TITLE)).toBeTruthy();
    expect(screen.queryByText('튜토리얼 다시 보기')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '닫기' }));
    expect(screen.queryByRole('dialog', { name: '튜토리얼' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '튜토리얼 다시 보기' }));
    expect(screen.getByText(WELCOME_TITLE)).toBeTruthy();
  });

  it('건너뛰기 in the welcome popup hides everything; hidden on /login', () => {
    render(<TutorialCoach />);
    fireEvent.click(screen.getByRole('button', { name: '건너뛰기' }));
    expect(screen.queryByText(WELCOME_TITLE)).toBeNull();
    expect(useLampStore.getState().tutorial.dismissed).toBe(true);
    cleanup();
    useLampStore.setState({ tutorial: INITIAL_TUTORIAL });
    pathname = '/login';
    const { container } = render(<TutorialCoach />);
    expect(container.innerHTML).toBe('');
  });
});
