'use client';

import { useCallback, useRef, useState } from 'react';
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
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<ChatError>(null);
  const inFlight = useRef(false);

  const send = useCallback(async (text: string) => {
    const content = text.trim();
    if (!content || inFlight.current) return;
    inFlight.current = true;
    setPending(true);
    setError(null);
    const store = useLampStore.getState();
    store.addMessage({ role: 'user', content });
    const { messages: all, config } = useLampStore.getState();
    const payload = all.slice(-20).map((m) => ({ role: m.role, content: m.content }));
    try {
      const res = await fetch('/api/plan', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ messages: payload, currentConfig: config }),
      });
      const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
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
      setError({ kind: 'network' });
      useLampStore.getState().addMessage({ role: 'assistant', content: NETWORK_MESSAGE });
    } finally {
      inFlight.current = false;
      setPending(false);
    }
  }, []);

  const accept = useCallback(() => {
    useLampStore.getState().acceptProposal();
    router.push('/');
  }, [router]);

  const clear = useCallback(() => {
    useLampStore.getState().clearChat();
    setError(null);
  }, []);

  return { messages, proposal, pending, error, send, accept, clear };
}
