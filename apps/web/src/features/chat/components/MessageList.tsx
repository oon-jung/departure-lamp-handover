import type { ChatMessage } from '@/store/useLampStore';
import { splitReply } from './AssistantReply';

export function MessageList({ messages }: { messages: ChatMessage[] }) {
  return (
    <ul
      className="flex max-h-[min(50dvh,28rem)] flex-col gap-3 overflow-y-auto pr-1"
      aria-label="대화 이력"
    >
      {messages.flatMap((m) =>
        (m.role === 'assistant' ? splitReply(m.content) : [m.content]).map((sentence, index) => (
          <li
            key={`${m.id}-${index}`}
            className={`max-w-[min(85%,36rem)] break-words rounded-2xl px-4 py-3 text-[15px] leading-7 ${
              m.role === 'user'
                ? 'self-end rounded-br-sm bg-accent text-surface'
                : 'self-start rounded-bl-sm border border-line/70 bg-soft/80 text-ink'
            }`}
          >
            <span className="sr-only">{m.role === 'user' ? '나: ' : '출발 도우미: '}</span>
            {sentence}
          </li>
        )),
      )}
    </ul>
  );
}
