import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { DEFAULT_CONFIG } from '@lamp/schema';

const push = vi.fn();
let pathname = '/';
vi.mock('next/navigation', () => ({
  usePathname: () => pathname,
  useRouter: () => ({ push }),
}));

import {
  DONE_TITLE,
  TutorialCoach,
  TutorialRestart,
  WELCOME_TITLE,
} from '@/features/tutorial/components/TutorialCoach';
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
const blockers = () => document.querySelectorAll('[data-tutorial-overlay="blocker"]');
const ring = () => document.querySelector('[data-tutorial-overlay="ring"]');
const started = () => useLampStore.setState({ tutorial: { ...INITIAL_TUTORIAL, started: true } });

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

  it('spotlights the step target when it is on the page: four dimmed sides, a ring, no navigation button', async () => {
    started();
    render(
      <>
        <form data-tutorial="chat-composer" />
        <a data-tutorial="nav:/chat">대화창</a>
        <TutorialCoach />
      </>,
    );
    await waitFor(() => expect(blockers()).toHaveLength(4));
    expect(ring()).not.toBeNull();
    expect(coach().textContent).toContain('자주 두고 가는 물건을 적어');
    expect(coach().textContent).toContain('밝게 표시된 곳에서 해 주세요');
    expect(screen.queryByRole('button', { name: '대화창 열기' })).toBeNull();
  });

  it('lights only the apply button when the proposal card is taller than the screen', async () => {
    useLampStore.setState({
      proposal: DEFAULT_CONFIG,
      tutorial: { ...INITIAL_TUTORIAL, started: true },
    });
    pathname = '/chat';
    render(
      <>
        <div data-tutorial="proposal-card">
          <button type="button" data-tutorial="proposal-apply">
            이 설정 적용
          </button>
        </div>
        <TutorialCoach />
      </>,
    );
    const card = document.querySelector<HTMLElement>('[data-tutorial="proposal-card"]')!;
    const button = screen.getByRole('button', { name: '이 설정 적용' });
    const box = (top: number, height: number) =>
      ({
        top,
        left: 16,
        width: 358,
        height,
        right: 374,
        bottom: top + height,
        x: 16,
        y: top,
        toJSON() {},
      }) as DOMRect;
    // 화면(768px)보다 긴 카드가 위로 스크롤된 상태, 버튼은 화면 아래쪽에 보인다.
    card.getBoundingClientRect = () => box(-500, 1200);
    button.getBoundingClientRect = () => box(640, 44);
    window.dispatchEvent(new Event('resize'));

    await waitFor(() => expect(ring()?.getAttribute('data-tutorial-spot')).toBe('focus'));
    const style = (ring() as HTMLElement).style;
    expect(style.top).toBe(`${640 - 8}px`);
    expect(style.height).toBe(`${44 + 16}px`);
    expect(coach().textContent).toContain('튜토리얼 2 / 4');
  });

  it('spotlights the menu link with a navigation hint when the target is on another page', async () => {
    started();
    pathname = '/customize';
    render(
      <>
        <a data-tutorial="nav:/chat">대화창</a>
        <TutorialCoach />
      </>,
    );
    await waitFor(() => expect(blockers()).toHaveLength(4));
    expect(coach().textContent).toContain('메뉴에서 "대화창"을 눌러 주세요');
    expect(screen.queryByRole('button', { name: '대화창 열기' })).toBeNull();
  });

  it('dims the whole screen and offers the navigation button when nothing can be spotlighted', () => {
    started();
    pathname = '/customize';
    render(<TutorialCoach />);
    expect(blockers()).toHaveLength(1);
    expect(ring()).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '대화창 열기' }));
    expect(push).toHaveBeenCalledWith('/chat');
  });

  it('picks up a target that appears later, e.g. the proposal card arriving', async () => {
    started();
    pathname = '/chat';
    const { rerender } = render(<TutorialCoach />);
    expect(blockers()).toHaveLength(1);
    act(() => useLampStore.getState().setProposal(DEFAULT_CONFIG));
    expect(coach().textContent).toContain('2 / 4');
    rerender(
      <>
        <div data-tutorial="proposal-card" />
        <TutorialCoach />
      </>,
    );
    await waitFor(() => expect(blockers()).toHaveLength(4));
  });

  it('has no 다음 button: the step only advances when the real action happened', () => {
    started();
    pathname = '/chat';
    render(<TutorialCoach />);
    expect(screen.queryByRole('button', { name: /다음/ })).toBeNull();
    expect(screen.queryByRole('button', { name: '대화창 열기' })).toBeNull();
    expect(coach().textContent).toContain('1 / 4');
    act(() => useLampStore.getState().setProposal(DEFAULT_CONFIG));
    expect(coach().textContent).toContain('2 / 4');
    expect(coach().textContent).toContain('추천 설정 적용하기');
    act(() => useLampStore.getState().acceptProposal());
    expect(coach().textContent).toContain('3 / 4');
    fireEvent.click(screen.getByRole('button', { name: '미리보기 열기' }));
    expect(push).toHaveBeenCalledWith('/simulate');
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
    expect(blockers()).toHaveLength(1);
    expect(screen.queryByText('튜토리얼 다시 보기')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '닫기' }));
    expect(screen.queryByRole('dialog', { name: '튜토리얼' })).toBeNull();
    expect(blockers()).toHaveLength(0);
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
