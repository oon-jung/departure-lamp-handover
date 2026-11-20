import type { ChatMessage } from '@/store/useLampStore';

export function MessageList({ messages }: { messages: ChatMessage[] }) {
  return (
    <ul className="flex flex-col gap-2" aria-label="대화 이력">
      {messages.map((m) => (
        <li
          key={m.id}
          className={`max-w-[85%] rounded-card p-3 text-sm ${
            m.role === 'user' ? 'self-end bg-accent text-surface' : 'self-start bg-soft text-ink'
          }`}
        >
          <span className="sr-only">{m.role === 'user' ? '나: ' : '출발 도우미: '}</span>
          {m.content}
        </li>
      ))}
    </ul>
  );
}
