import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { DEFAULT_CONFIG } from '@lamp/schema';

vi.mock('next/dynamic', () => ({ default: () => () => null }));

const push = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }), usePathname: () => '/' }));

import { PlanCard } from '@/features/chat/components/PlanCard';
import { ChatPanel } from '@/features/chat/components/ChatPanel';
import { useLampStore } from '@/store/useLampStore';

describe('PlanCard', () => {
  beforeEach(cleanup);

  it('renders order, intensity, repeat rows and fires onAccept', () => {
    const onAccept = vi.fn();
    render(<PlanCard config={DEFAULT_CONFIG} quote="우산부터" onAccept={onAccept} />);
    expect(screen.getByText('지갑 → 열쇠 → 우산')).toBeTruthy();
    expect(screen.getByText('안내 순서')).toBeTruthy();
    expect(screen.getByText('움직임')).toBeTruthy();
    expect(screen.getByText('재알림')).toBeTruthy();
    expect(screen.getByText(`${DEFAULT_CONFIG.timing.repeatIntervalMs / 1000}초 후`)).toBeTruthy();
    expect(screen.getByText(/우산부터/)).toBeTruthy();
    expect(screen.getByText('확인 후 적용하면 설정에 저장됩니다.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '이 설정 적용' }));
    expect(onAccept).toHaveBeenCalledOnce();
  });
});

describe('PlanCard link', () => {
  it('links to the simulator', () => {
    cleanup();
    render(<PlanCard config={DEFAULT_CONFIG} onAccept={() => {}} />);
    const link = screen.getByRole('link', { name: '미리보기에서 확인' });
    expect(link.getAttribute('href')).toBe('/simulate?source=proposal');
    expect(link.className).toContain('min-h-11');
  });
});

describe('ChatPanel compact', () => {
  beforeEach(() => {
    cleanup();
    localStorage.clear();
    useLampStore.getState().resetConfig();
    useLampStore.getState().clearChat();
  });

  it('shows the default greeting when there are no messages', () => {
    render(<ChatPanel variant="compact" />);
    expect(screen.getByText('오늘은 어떤 걸 챙겨드릴까요?')).toBeTruthy();
    expect(screen.getByText('자주 잊는 물건을 말해 주세요.')).toBeTruthy();
    expect(screen.getByPlaceholderText('메시지를 입력하세요')).toBeTruthy();
  });

  it('renders only the last assistant message until expanded', () => {
    const s = useLampStore.getState();
    s.addMessage({ role: 'user', content: '첫 질문' });
    s.addMessage({ role: 'assistant', content: '첫 답' });
    s.addMessage({ role: 'user', content: '두번째 질문' });
    s.addMessage({ role: 'assistant', content: '마지막 답' });
    render(<ChatPanel variant="compact" />);
    expect(screen.getByText('마지막 답')).toBeTruthy();
    expect(screen.queryByText('첫 답')).toBeNull();
    expect(screen.queryByText('두번째 질문')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '대화 전체 보기' }));
    expect(screen.getByText('첫 답')).toBeTruthy();
  });

  it('shows the PlanCard when a proposal exists', () => {
    useLampStore.getState().setProposal(DEFAULT_CONFIG);
    render(<ChatPanel variant="compact" />);
    fireEvent.click(screen.getByRole('button', { name: '추천 설정 확인' }));
    expect(screen.getByRole('button', { name: '이 설정 적용' })).toBeTruthy();
  });
});

describe('ChatPanel full', () => {
  beforeEach(() => {
    cleanup();
    localStorage.clear();
    useLampStore.getState().resetConfig();
    useLampStore.getState().clearChat();
  });

  it('fills the composer textarea when clicking an example chip', () => {
    render(<ChatPanel variant="full" />);
    fireEvent.click(screen.getByRole('button', { name: '지갑부터 알려줘.' }));
    expect((screen.getByLabelText('설정 요청 내용') as HTMLTextAreaElement).value).toBe('지갑부터 알려줘.');
  });
});
