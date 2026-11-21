'use client';

import { useCallback, useState, useSyncExternalStore } from 'react';
import { useRouter } from 'next/navigation';
import type { LampConfig } from '@lamp/schema';
import { useLampStore, type ChatMessage } from '@/store/useLampStore';

export type ChatError =
  | null
  | { kind: 'rate_limited'; retryAfterSec: number }
  | { kind: 'provider_failed' }
  | { kind: 'network' };

export const RATE_LIMITED_MESSAGE = '잠시 후 다시 시도해 주세요. 설정에서 직접 바꿀 수도 있어요.';
export const NETWORK_MESSAGE = '연결이 불안정해요. 잠시 후 다시 시도해 주세요.';
const PROVIDER_FAILED_FALLBACK = '추천을 만드는 데 문제가 있어 기본 설정을 보여 드려요.';

// 요청 소유권은 마운트와 무관하게 하나만 둔다 (모듈 범위). 세대 번호가 바뀌면 이전 응답은 버린다.
let generation = 0;
let inflight: { gen: number; abort: AbortController } | null = null;
const listeners = new Set<() => void>();

function notify(): void {
  listeners.forEach((l) => l());
}
function subscribe(l: () => void): () => void {
  listeners.add(l);
  return () => listeners.delete(l);
}
function isPending(): boolean {
  return inflight !== null;
}
/** 마운트와 무관하게 진행 중인 채팅 요청을 취소한다 (초기화 등 훅 밖에서 사용). */
export function cancelChatRequest(): void {
  generation += 1;
  inflight?.abort.abort();
  inflight = null;
  notify();
}

interface UseChatResult {
  messages: ChatMessage[];
  proposal: LampConfig | null;
  pending: boolean;
  error: ChatError;
  send(text: string): Promise<void>;
  accept(): void;
  clear(): void;
}

export function useChat(): UseChatResult {
  const router = useRouter();
  const messages = useLampStore((s) => s.messages);
  const proposal = useLampStore((s) => s.proposal);
  const pending = useSyncExternalStore(subscribe, isPending, isPending);
  const [error, setError] = useState<ChatError>(null);

  const send = useCallback(async (text: string) => {
    const content = text.trim();
    if (!content || inflight) return;
    const gen = ++generation;
    const abort = new AbortController();
    inflight = { gen, abort };
    notify();
    const current = () => gen === generation;
    setError(null);
    useLampStore.getState().addMessage({ role: 'user', content });
    const { messages: all, config } = useLampStore.getState();
    const payload = all.slice(-20).map((m) => ({ role: m.role, content: m.content }));
    try {
      const res = await fetch('/api/plan', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ messages: payload, currentConfig: config }),
        signal: abort.signal,
      });
      const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (!current()) return;
      const s = useLampStore.getState();
      if (res.status === 429) {
        setError({ kind: 'rate_limited', retryAfterSec: Number(body.retryAfterSec) || 0 });
        s.addMessage({ role: 'assistant', content: RATE_LIMITED_MESSAGE });
      } else if (res.status === 502) {
        setError({ kind: 'provider_failed' });
        if (body.config) s.setProposal(body.config as LampConfig);
        s.addMessage({
          role: 'assistant',
          content: typeof body.assistantMessage === 'string' ? body.assistantMessage : PROVIDER_FAILED_FALLBACK,
        });
      } else if (res.ok) {
        if (body.config) s.setProposal(body.config as LampConfig);
        s.addMessage({ role: 'assistant', content: String(body.assistantMessage ?? '') });
      } else {
        setError({ kind: 'network' });
        s.addMessage({ role: 'assistant', content: NETWORK_MESSAGE });
      }
    } catch {
      if (!current()) return;
      setError({ kind: 'network' });
      useLampStore.getState().addMessage({ role: 'assistant', content: NETWORK_MESSAGE });
    } finally {
      if (current()) {
        inflight = null;
        notify();
      }
    }
  }, []);

  const accept = useCallback(() => {
    useLampStore.getState().acceptProposal();
    router.push('/');
  }, [router]);

  const clear = useCallback(() => {
    cancelChatRequest();
    useLampStore.getState().clearChat();
    setError(null);
  }, []);

  return { messages, proposal, pending, error, send, accept, clear };
}
