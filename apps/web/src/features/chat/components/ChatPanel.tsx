'use client';

import { useRef, useState, type KeyboardEvent } from 'react';
import Link from 'next/link';
import { ChevronRightIcon, SlidersIcon, SparklesIcon } from '@/components/Icons';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Dialog } from '@/components/ui/Dialog';
import { LINK_SECONDARY } from '@/components/ui/linkStyles';
import { useLampStore } from '@/store/useLampStore';
import { useChat } from '../hooks/useChat';
import { MessageList } from './MessageList';
import { AssistantReply } from './AssistantReply';
import { PlanCard } from './PlanCard';

const MAX_LEN = 2000;
const GREETING = '오늘은 어떤 걸 챙겨드릴까요? 자주 잊는 물건을 말해 주세요.';

const FULL_EXAMPLES = [
  '지갑부터 알려줘.',
  '불빛은 조금 은은하게.',
  '에어팟이랑 우산 자주 두고 가요.',
] as const;

const COMPACT_EXAMPLES = [
  '지갑이랑 열쇠 자주 깜빡해',
  '불빛은 은은하게 해줘',
  '문 열리면 바로 경고해줘',
] as const;

export function ChatPanel({ variant }: { variant: 'full' | 'compact' }) {
  const { messages, proposal, pending, error, send, accept, clear } = useChat();
  const [text, setText] = useState('');
  const [expanded, setExpanded] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const composing = useRef(false);

  const quote = useLampStore((s) => s.proposalQuote);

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

  const fillExample = (example: string, target: 'textarea' | 'input') => {
    setText(example);
    requestAnimationFrame(() => {
      if (target === 'textarea') textareaRef.current?.focus();
      else inputRef.current?.focus();
    });
  };

  const lastRequest = [...messages].reverse().find((message) => message.role === 'user')?.content;
  const errorNote = error ? (
    <div role="status" className="rounded-lg bg-[#FDF1F0] px-3 py-2 text-xs font-medium text-error">
      {error.kind === 'rate_limited'
        ? `요청이 많아요. ${error.retryAfterSec}초 후에 다시 시도해 주세요.`
        : error.kind === 'network'
          ? '네트워크 오류가 발생했어요.'
          : '새 추천을 가져오지 못했어요. 다시 시도해 주세요.'}
      {lastRequest && error.kind !== 'rate_limited' && (
        <Button
          type="button"
          variant="secondary"
          className="ml-2"
          disabled={pending}
          onClick={() => void send(lastRequest)}
        >
          다시 시도
        </Button>
      )}
    </div>
  ) : null;

  if (variant === 'compact') {
    const lastAssistant = [...messages].reverse().find((m) => m.role === 'assistant');
    const composer = (popup: boolean) => (
      <form
        data-tutorial={popup ? 'chat-composer-expanded' : 'chat-composer'}
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (composing.current) return;
          setExpanded(true);
          submit();
        }}
      >
        <input
          ref={popup ? inputRef : undefined}
          aria-label="메시지"
          className="min-h-12 min-w-0 flex-1 rounded-lg border border-line bg-surface px-4 text-[15px] outline-none transition focus:border-accent focus:ring-2 focus:ring-accent/15"
          placeholder="메시지를 입력하세요"
          value={text}
          maxLength={MAX_LEN}
          onCompositionStart={() => {
            composing.current = true;
          }}
          onCompositionEnd={(e) => {
            composing.current = false;
            setText(e.currentTarget.value);
            if (!popup) setExpanded(true);
          }}
          onChange={(e) => {
            setText(e.target.value);
            if (!popup && !composing.current) setExpanded(true);
          }}
        />
        <Button type="submit" loading={pending} disabled={!text.trim() && !pending}>
          전송
        </Button>
      </form>
    );
    return (
      <>
        <Card className="flex flex-col gap-4 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-[17px] font-bold">AI 채팅</h2>
              <p className="text-xs text-faint">대화로 램프 반응을 설정해요</p>
            </div>
            {messages.length > 0 || text ? (
              <Button
                variant="ghost"
                className="min-h-8 px-1 text-xs text-muted"
                onClick={() => setExpanded(true)}
              >
                대화 전체 보기
              </Button>
            ) : null}
          </div>
          <div className="flex items-start gap-3">
            <span
              aria-hidden="true"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-accent text-xs font-bold text-surface"
            >
              AI
            </span>
            <div className="min-w-0">
              <p className="mb-1.5 text-xs text-muted">출발 도우미</p>
              <AssistantReply content={lastAssistant?.content ?? GREETING} />
            </div>
          </div>
          {pending && (
            <p role="status" className="text-xs text-accent">
              맞춤 설정을 생각하고 있어요…
            </p>
          )}
          {!expanded && errorNote}
          {composer(false)}
          {proposal && !pending && (
            <Button variant="secondary" onClick={() => setExpanded(true)}>
              추천 설정 확인
            </Button>
          )}
        </Card>
        <Dialog
          open={expanded}
          title="AI 채팅"
          initialFocusRef={inputRef}
          onClose={() => setExpanded(false)}
          className="w-[min(880px,calc(100%-2rem))] max-w-[880px]"
        >
          <div className="mb-4 flex items-center justify-between gap-3 border-b border-line pb-3">
            <p className="text-sm text-muted">출발 도우미 · 자연어로 바로 설정</p>
            <Button variant="ghost" onClick={() => setExpanded(false)}>
              대화 접기
            </Button>
          </div>
          <div className="flex flex-col gap-5">
            {messages.length > 0 ? (
              <MessageList messages={messages} />
            ) : (
              <AssistantReply content={GREETING} />
            )}
            {messages.length === 0 && (
              <div className="flex flex-wrap gap-2">
                {COMPACT_EXAMPLES.map((ex) => (
                  <button
                    key={ex}
                    type="button"
                    className="min-h-11 rounded-lg border border-line px-3 text-xs text-muted hover:bg-soft"
                    onClick={() => fillExample(ex, 'input')}
                  >
                    {ex}
                  </button>
                ))}
              </div>
            )}
            {pending && (
              <p role="status" className="text-sm text-accent">
                맞춤 설정을 생각하고 있어요…
              </p>
            )}
            {proposal && !pending && <PlanCard config={proposal} quote={quote} onAccept={accept} />}
            {errorNote}
            {composer(true)}
          </div>
        </Dialog>
      </>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="chat-workspace grid overflow-hidden rounded-card border border-line bg-surface lg:grid-cols-[minmax(260px,0.65fr)_minmax(0,1.35fr)]">
        <Card className="chat-request flex flex-col gap-5 rounded-none border-0 p-6 lg:border-r lg:py-8">
          <div className="flex items-start justify-between gap-3">
            <div>
              <span className="inline-flex items-center gap-1.5 text-base font-medium text-sage">
                01
              </span>
              <h2 className="mt-0.5 text-xl font-bold tracking-tight">설정 요청</h2>
              <p className="mt-1 text-sm text-muted">바꾸고 싶은 내용을 입력하세요.</p>
            </div>
          </div>

          <label htmlFor="chat-input" className="sr-only">
            설정 요청 내용
          </label>
          <div
            data-tutorial="chat-composer"
            className="flex flex-col gap-3 rounded-card border border-line bg-bg/60 p-3.5 transition focus-within:border-accent focus-within:bg-surface focus-within:ring-2 focus-within:ring-accent/15"
          >
            <textarea
              ref={textareaRef}
              id="chat-input"
              className="min-h-32 w-full resize-none bg-transparent text-sm leading-relaxed text-ink placeholder:text-muted/70 focus:outline-none"
              placeholder="예: 우산을 잊지 않게 알려줘"
              value={text}
              maxLength={MAX_LEN}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={onKeyDown}
            />
            <div className="flex items-center justify-between gap-2 border-t border-line/70 pt-2.5 text-xs text-muted">
              <span>Enter로 전송 · Shift+Enter 줄바꿈</span>
              <span className="tabular-nums">
                {text.length} / {MAX_LEN}
              </span>
            </div>
            {errorNote}
            <Button
              loading={pending}
              disabled={!text.trim() && !pending}
              onClick={submit}
              className="w-full"
            >
              <SparklesIcon size={16} />
              추천받기
            </Button>
          </div>

          <div className="rounded-card border border-line/70 bg-soft/45 p-4 text-sm">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold tracking-wide text-accent">
                입력 예시 (누르면 바로 채워져요)
              </p>
            </div>
            <ul className="mt-2.5 flex flex-wrap gap-2">
              {FULL_EXAMPLES.map((ex) => (
                <li key={ex}>
                  <button
                    type="button"
                    onClick={() => fillExample(ex, 'textarea')}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-line bg-surface px-3 py-1.5 text-xs font-medium text-ink shadow-2xs transition hover:border-accent/50 hover:bg-soft active:scale-[0.98]"
                  >
                    <span>{ex}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>

          <Link href="/customize" className={`${LINK_SECONDARY} justify-between px-4`}>
            <span className="flex items-center gap-2">
              <SlidersIcon size={16} className="text-muted" />
              직접 설정하기
            </span>
            <ChevronRightIcon size={16} className="text-muted" />
          </Link>

          {messages.length > 0 ? (
            <div className="flex flex-col gap-2.5 border-t border-line/70 pt-3">
              <div className="flex items-center justify-between">
                <Button
                  variant="ghost"
                  className="px-2 text-xs text-muted"
                  aria-expanded={historyOpen}
                  onClick={() => setHistoryOpen((v) => !v)}
                >
                  {historyOpen ? '대화 이력 접기' : `대화 이력 보기 (${messages.length})`}
                </Button>
                {historyOpen ? (
                  <Button variant="ghost" className="px-2 text-xs text-muted" onClick={clear}>
                    대화 지우기
                  </Button>
                ) : null}
              </div>
              {historyOpen ? <MessageList messages={messages} /> : null}
            </div>
          ) : null}
        </Card>

        <div className="flex min-w-0 flex-col gap-5 p-6 lg:py-8">
          <div className="flex items-center justify-between">
            <div>
              <span className="inline-flex items-center gap-1.5 text-base font-medium text-sage">
                02
              </span>
              <h2 className="mt-0.5 text-xl font-bold tracking-tight">추천 설정</h2>
            </div>
            {proposal ? (
              <span className="rounded-full bg-soft px-3 py-1 text-base font-medium text-sage">
                추천 도착
              </span>
            ) : null}
          </div>

          {pending ? (
            <Card className="animate-fade-up flex flex-col gap-4">
              <div className="flex items-center gap-2.5 text-sm font-semibold text-accent">
                <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-accent" />
                상황에 맞는 램프 설정을 만들고 있어요…
              </div>
              <div className="flex flex-col gap-2.5">
                <div className="h-10 animate-pulse rounded-lg bg-soft" />
                <div className="h-10 animate-pulse rounded-lg bg-soft/80" />
                <div className="h-10 animate-pulse rounded-lg bg-soft/60" />
              </div>
            </Card>
          ) : proposal ? (
            <PlanCard config={proposal} quote={quote} onAccept={accept} />
          ) : (
            <Card className="flex flex-col gap-5 border-dashed bg-bg/40 py-8">
              <div className="flex flex-col items-center gap-2 text-center">
                <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-soft text-accent">
                  <SparklesIcon size={22} />
                </span>
                <p className="text-sm font-medium text-ink">추천을 받으면 여기에 표시됩니다.</p>
                <p className="max-w-xs text-xs leading-relaxed text-muted">
                  왼쪽에 자주 깜빡하는 물건이나 원하는 램프 느낌을 적으면 아래 항목을 자동으로
                  맞춰드려요.
                </p>
              </div>
              <div className="grid grid-cols-3 gap-2 border-t border-line/70 pt-4 text-center text-xs">
                <div className="rounded-lg bg-bg/80 p-2.5">
                  <p className="font-semibold text-ink">안내 순서</p>
                  <p className="mt-0.5 text-muted">우선 챙길 물건</p>
                </div>
                <div className="rounded-lg bg-bg/80 p-2.5">
                  <p className="font-semibold text-ink">움직임</p>
                  <p className="mt-0.5 text-muted">부드럽게 / 또렷</p>
                </div>
                <div className="rounded-lg bg-bg/80 p-2.5">
                  <p className="font-semibold text-ink">재알림</p>
                  <p className="mt-0.5 text-muted">반복 간격</p>
                </div>
              </div>
            </Card>
          )}
        </div>
      </div>
      <p className="text-xs text-muted">AI 설정은 온라인에서 사용할 수 있습니다.</p>
    </div>
  );
}
