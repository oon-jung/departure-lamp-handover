import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { DEFAULT_CONFIG } from '@lamp/schema';

vi.mock('next/link', () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

import { FirstRunGuide, TutorialRestart } from '@/features/home/components/FirstRunGuide';
import { INITIAL_TUTORIAL, useLampStore } from '@/store/useLampStore';

const TITLE = '처음 오셨네요. 네 단계면 끝나요';

beforeEach(() => {
  cleanup();
  localStorage.clear();
  useLampStore.setState({ config: null, messages: [], tutorial: INITIAL_TUTORIAL });
  vi.spyOn(useLampStore.persist, 'hasHydrated').mockReturnValue(true);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('FirstRunGuide', () => {
  it('shows four steps with the first as current and a 대화 시작 link', () => {
    render(<FirstRunGuide />);
    expect(screen.getByText(TITLE)).toBeTruthy();
    const items = screen.getAllByRole('listitem');
    expect(items).toHaveLength(4);
    expect(items[0].getAttribute('aria-current')).toBe('step');
    expect(items[1].getAttribute('aria-current')).toBeNull();
    expect(screen.getByRole('link', { name: '대화 시작' }).getAttribute('href')).toBe('/chat');
    expect(screen.getAllByRole('link')).toHaveLength(1);
  });

  it('marks done steps and moves the action to the next one', () => {
    useLampStore.setState({
      messages: [{ id: '1', role: 'user', content: '에어팟', createdAtMs: 0 }],
      config: DEFAULT_CONFIG,
    });
    render(<FirstRunGuide />);
    const items = screen.getAllByRole('listitem');
    expect(items[0].textContent).toContain('✓');
    expect(items[1].textContent).toContain('✓');
    expect(items[2].getAttribute('aria-current')).toBe('step');
    expect(screen.getByRole('link', { name: '미리보기 열기' }).getAttribute('href')).toBe('/simulate');
    expect(screen.queryByRole('link', { name: '대화 시작' })).toBeNull();
  });

  it('renders nothing before hydration', () => {
    vi.spyOn(useLampStore.persist, 'hasHydrated').mockReturnValue(false);
    const { container } = render(<FirstRunGuide />);
    expect(container.innerHTML).toBe('');
  });

  it('건너뛰기 hides the guide and shows 튜토리얼 다시 보기, which brings it back', () => {
    render(
      <>
        <FirstRunGuide />
        <TutorialRestart />
      </>,
    );
    expect(screen.queryByText('튜토리얼 다시 보기')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '건너뛰기' }));
    expect(screen.queryByText(TITLE)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '튜토리얼 다시 보기' }));
    expect(screen.getByText(TITLE)).toBeTruthy();
    expect(screen.queryByText('튜토리얼 다시 보기')).toBeNull();
  });
});
