import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { MessageList } from '@/features/chat/components/MessageList';

afterEach(cleanup);

describe('assistant sentence bubbles', () => {
  it('renders two Korean sentences as two chat bubbles', () => {
    render(
      <MessageList
        messages={[
          {
            id: 'reply', createdAtMs: 0,
            role: 'assistant',
            content: '오늘은 어떤 걸 챙겨드릴까요? 자주 잊는 물건을 말해 주세요.',
          },
        ]}
      />,
    );
    expect(screen.getAllByRole('listitem')).toHaveLength(2);
    expect(screen.getByText('오늘은 어떤 걸 챙겨드릴까요?')).toBeTruthy();
    expect(screen.getByText('자주 잊는 물건을 말해 주세요.')).toBeTruthy();
  });

  it('keeps the user request together while separating assistant sentences', () => {
    render(
      <MessageList
        messages={[
          { id: 'request', createdAtMs: 0, role: 'user', content: '우산을 추가해줘. 불빛은 은은하게.' },
          { id: 'reply', createdAtMs: 0, role: 'assistant', content: '우산을 추가했어요. 불빛도 낮췄어요.' },
        ]}
      />,
    );
    expect(screen.getAllByRole('listitem')).toHaveLength(3);
    expect(screen.getByText('우산을 추가해줘. 불빛은 은은하게.')).toBeTruthy();
  });

  it('does not split decimal values or URLs inside a sentence', () => {
    render(
      <MessageList
        messages={[
          {
            id: 'reply', createdAtMs: 0,
            role: 'assistant',
            content:
              '2.5초 뒤 https://example.com/settings에서 확인해요. 다음 물건도 알려드릴게요.',
          },
        ]}
      />,
    );
    expect(screen.getAllByRole('listitem')).toHaveLength(2);
    expect(screen.getByText('2.5초 뒤 https://example.com/settings에서 확인해요.')).toBeTruthy();
  });
});
