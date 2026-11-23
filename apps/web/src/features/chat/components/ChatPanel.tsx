'use client';

import { useState, type KeyboardEvent } from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { useChat } from '../hooks/useChat';
import { MessageList } from './MessageList';
import { PlanCard } from './PlanCard';

const MAX_LEN = 2000;
const GREETING = '오늘은 어떤 걸 챙겨드릴까요? 자주 잊는 물건을 말해 주세요.';

export function ChatPanel({ variant }: { variant: 'full' | 'compact' }) {
  const { messages, proposal, pending, error, send, accept, clear } = useChat();
  const [text, setText] = useState('');
  const [expanded, setExpanded] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);

  const quote = [...messages].reverse().find((m) => m.role === 'user')?.content;

  const submit = () => {
    const t = text.trim();
    if (!t || pending) return;
    setText('');
    void send(t);
  };
  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      submit();
    }
  };
  const errorNote = error ? (
    <p role="status" className="text-sm text-error">
      {error.kind === 'rate_limited'
        ? `요청이 많아요. ${error.retryAfterSec}초 후에 다시 시도해 주세요.`
        : error.kind === 'network'
          ? '네트워크 오류가 발생했어요.'
          : '추천을 가져오지 못해 기본 설정을 보여 드려요.'}
    </p>
  ) : null;

  if (variant === 'compact') {
    const lastAssistant = [...messages].reverse().find((m) => m.role === 'assistant');
    return (
      <div className="flex flex-col gap-4">
        <Card className="flex flex-col gap-4">
          <h2 className="text-lg font-bold">AI 채팅</h2>
          <div className="flex items-center gap-3">
            <span
              aria-hidden="true"
              className="flex h-10 w-10 items-center justify-center rounded-full bg-accent text-sm font-bold text-surface"
            >
              AI
            </span>
            <span className="text-sm font-semibold">출발 도우미</span>
          </div>
          {expanded ? (
            <MessageList messages={messages} />
          ) : (
            <p className="max-w-md rounded-card bg-soft p-4 text-sm">
              {lastAssistant?.content ?? GREETING}
            </p>
          )}
          {messages.length >= 2 ? (
            <Button
              variant="ghost"
              className="self-start"
              aria-expanded={expanded}
              onClick={() => setExpanded((v) => !v)}
            >
              {expanded ? '대화 접기' : '대화 전체 보기'}
            </Button>
          ) : null}
          {errorNote}
          <form
            data-tutorial="chat-composer"
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              submit();
            }}
          >
            <input
              aria-label="메시지"
              className="min-h-[44px] min-w-0 flex-1 rounded-card border border-line bg-surface px-3 text-sm"
              placeholder="메시지를 입력하세요"
              value={text}
              maxLength={MAX_LEN}
              onChange={(e) => setText(e.target.value)}
            />
            <Button type="submit" loading={pending}>
              전송
            </Button>
          </form>
        </Card>
        {proposal ? <PlanCard config={proposal} quote={quote} onAccept={accept} /> : null}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="flex flex-col gap-4">
          <h2 className="text-lg font-bold">1. 설정 요청</h2>
          <p className="text-sm text-muted">바꾸고 싶은 내용을 입력하세요.</p>
          <label htmlFor="chat-input" className="sr-only">
            설정 요청 내용
          </label>
          <div data-tutorial="chat-composer" className="flex flex-col gap-4">
            <textarea
              id="chat-input"
              className="min-h-32 rounded-card border border-line bg-surface p-3 text-sm"
              placeholder="예: 우산을 잊지 않게 알려줘"
              value={text}
              maxLength={MAX_LEN}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={onKeyDown}
            />
            <p className="self-end text-xs text-muted">
              {text.length} / {MAX_LEN}
            </p>
            {errorNote}
            <Button loading={pending} onClick={submit}>
              추천받기
            </Button>
          </div>
          <div className="rounded-card bg-soft p-4 text-sm">
            <p className="font-semibold">입력 예시</p>
            <ul className="mt-2 flex flex-col gap-1 text-muted">
              <li>지갑부터 알려줘.</li>
              <li>불빛은 조금 은은하게.</li>
            </ul>
          </div>
          <Link
            href="/customize"
            className="inline-flex min-h-[44px] items-center justify-center rounded-card border border-line bg-surface px-4 text-sm font-semibold hover:bg-soft"
          >
            직접 설정하기
          </Link>
          {messages.length > 0 ? (
            <div className="flex flex-col gap-2">
              <Button
                variant="ghost"
                className="self-start"
                aria-expanded={historyOpen}
                onClick={() => setHistoryOpen((v) => !v)}
              >
                {historyOpen ? '대화 이력 접기' : '대화 이력 보기'}
              </Button>
              {historyOpen ? (
                <>
                  <MessageList messages={messages} />
                  <Button variant="ghost" className="self-start" onClick={clear}>
                    대화 지우기
                  </Button>
                </>
              ) : null}
            </div>
          ) : null}
        </Card>
        <div className="flex flex-col gap-4">
          <h2 className="text-lg font-bold">2. 추천 설정</h2>
          {proposal ? (
            <PlanCard config={proposal} quote={quote} onAccept={accept} />
          ) : (
            <Card>
              <p className="text-sm text-muted">추천을 받으면 여기에 표시됩니다.</p>
            </Card>
          )}
        </div>
      </div>
      <p className="text-sm text-muted">AI 설정은 온라인에서 사용할 수 있습니다.</p>
    </div>
  );
}
