import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import { DEFAULT_CONFIG, type LampConfig } from '@lamp/schema';

const push = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }));

import { cancelChatRequest, useChat } from '@/features/chat/hooks/useChat';
import { useLampStore } from '@/store/useLampStore';

const proposed: LampConfig = { ...DEFAULT_CONFIG, name: '추천 설정' };

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
}

describe('useChat', () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    localStorage.clear();
    push.mockClear();
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
    useLampStore.getState().setConfig(DEFAULT_CONFIG);
    useLampStore.getState().clearChat();
  });
  afterEach(() => vi.unstubAllGlobals());

  it('sends saved config and recent messages, then stores the reply and proposal', async () => {
    useLampStore.getState().setConfig({ ...DEFAULT_CONFIG, name: '저장본' });
    useLampStore.getState().updateDraft((c) => ({ ...c, name: '편집본' }));
    fetchMock.mockResolvedValue(
      jsonResponse(200, { assistantMessage: '추천드려요', config: proposed, configChanged: true }),
    );
    const { result } = renderHook(() => useChat());
    await act(async () => {
      await result.current.send('  우산부터 알려줘  ');
    });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/plan');
    const body = JSON.parse((init as RequestInit).body as string);
    expect(body.messages).toEqual([{ role: 'user', content: '우산부터 알려줘' }]);
    expect(body.currentConfig.name).toBe('저장본');
    const s = useLampStore.getState();
    expect(s.messages.map((m) => m.role)).toEqual(['user', 'assistant']);
    expect(s.messages[1].content).toBe('추천드려요');
    expect(s.proposal).toEqual(proposed);
    expect(result.current.pending).toBe(false);
    expect(result.current.error).toBeNull();
  });

  it('refines the pending proposal before it is saved', async () => {
    useLampStore.getState().setProposal(proposed);
    fetchMock.mockResolvedValue(jsonResponse(200, { assistantMessage: 'ok', config: null, configChanged: false }));
    const { result } = renderHook(() => useChat());
    await act(async () => { await result.current.send('같은 물건으로 조금 더 조용하게'); });
    expect(JSON.parse(fetchMock.mock.calls[0][1].body).currentConfig).toEqual(proposed);
    expect(useLampStore.getState().config).toEqual(DEFAULT_CONFIG);
  });

  it('sends currentConfig null when unconfigured', async () => {
    useLampStore.getState().resetConfig();
    fetchMock.mockResolvedValue(jsonResponse(200, { assistantMessage: 'ok', config: null, configChanged: false }));
    const { result } = renderHook(() => useChat());
    await act(async () => {
      await result.current.send('안녕');
    });
    const body = JSON.parse((fetchMock.mock.calls[0][1] as RequestInit).body as string);
    expect(body.currentConfig).toBeNull();
  });

  it('cancelChatRequest drops a late response so a reset chat stays clean', async () => {
    let resolveFetch!: (r: Response) => void;
    fetchMock.mockReturnValue(new Promise<Response>((r) => (resolveFetch = r)));
    const { result } = renderHook(() => useChat());
    let sent!: Promise<void>;
    act(() => {
      sent = result.current.send('안녕');
    });
    expect(result.current.pending).toBe(true);
    act(() => {
      cancelChatRequest();
      useLampStore.getState().clearChat();
    });
    expect(result.current.pending).toBe(false);
    await act(async () => {
      resolveFetch(jsonResponse(200, { assistantMessage: '늦은 답', config: proposed, configChanged: true }));
      await sent;
    });
    const s = useLampStore.getState();
    expect(s.messages).toEqual([]);
    expect(s.proposal).toBeNull();
    expect(result.current.pending).toBe(false);
  });

  it('ignores empty input and caps the request at the last 20 messages', async () => {
    for (let i = 0; i < 25; i++) useLampStore.getState().addMessage({ role: 'user', content: `m${i}` });
    fetchMock.mockResolvedValue(jsonResponse(200, { assistantMessage: 'ok', config: null, configChanged: false }));
    const { result } = renderHook(() => useChat());
    await act(async () => {
      await result.current.send('   ');
    });
    expect(fetchMock).not.toHaveBeenCalled();
    await act(async () => {
      await result.current.send('새 메시지');
    });
    const body = JSON.parse((fetchMock.mock.calls[0][1] as RequestInit).body as string);
    expect(body.messages).toHaveLength(20);
    expect(body.messages[19].content).toBe('새 메시지');
    expect(useLampStore.getState().proposal).toBeNull();
  });

  it('handles 429 with an error and a fixed assistant message', async () => {
    fetchMock.mockResolvedValue(jsonResponse(429, { error: 'rate_limited', retryAfterSec: 30 }));
    const { result } = renderHook(() => useChat());
    await act(async () => {
      await result.current.send('안녕');
    });
    expect(result.current.error).toEqual({ kind: 'rate_limited', retryAfterSec: 30 });
    const last = useLampStore.getState().messages.at(-1);
    expect(last?.content).toBe('잠시 후 다시 시도해 주세요. 설정에서 직접 바꿀 수도 있어요.');
  });

  it('does not offer a replacement plan on 502', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse(502, { error: 'provider_failed', config: proposed, assistantMessage: '기본 추천이에요' }),
    );
    const { result } = renderHook(() => useChat());
    await act(async () => {
      await result.current.send('안녕');
    });
    expect(result.current.error).toEqual({ kind: 'provider_failed' });
    expect(useLampStore.getState().proposal).toBeNull();
    expect(useLampStore.getState().messages.at(-1)?.content).toBe('기본 추천이에요');
  });

  it('handles network failure', async () => {
    fetchMock.mockRejectedValue(new TypeError('fail'));
    const { result } = renderHook(() => useChat());
    await act(async () => {
      await result.current.send('안녕');
    });
    expect(result.current.error).toEqual({ kind: 'network' });
    expect(useLampStore.getState().messages.at(-1)?.content).toBe('연결이 불안정해요. 잠시 후 다시 시도해 주세요.');
  });

  it('allows one request at a time', async () => {
    let resolve!: (r: Response) => void;
    fetchMock.mockReturnValue(new Promise<Response>((r) => (resolve = r)));
    const { result } = renderHook(() => useChat());
    act(() => {
      void result.current.send('하나');
    });
    await waitFor(() => expect(result.current.pending).toBe(true));
    await act(async () => {
      await result.current.send('둘');
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await act(async () => {
      resolve(jsonResponse(200, { assistantMessage: 'ok', config: null, configChanged: false }));
    });
    await waitFor(() => expect(result.current.pending).toBe(false));
  });

  it('accept saves the proposal into config and draft and navigates home', () => {
    useLampStore.getState().setProposal(proposed);
    const { result } = renderHook(() => useChat());
    act(() => result.current.accept());
    const s = useLampStore.getState();
    expect(s.config).toEqual(proposed);
    expect(s.draft).toEqual(proposed);
    expect(s.proposal).toBeNull();
    expect(push).toHaveBeenCalledWith('/');
  });

  it('clear empties messages and proposal', () => {
    useLampStore.getState().addMessage({ role: 'user', content: 'x' });
    useLampStore.getState().setProposal(proposed);
    const { result } = renderHook(() => useChat());
    act(() => result.current.clear());
    expect(useLampStore.getState().messages).toEqual([]);
    expect(useLampStore.getState().proposal).toBeNull();
  });

  it('drops a reply that resolves after clear()', async () => {
    let resolve!: (r: Response) => void;
    fetchMock.mockReturnValue(new Promise<Response>((r) => (resolve = r)));
    const { result } = renderHook(() => useChat());
    act(() => {
      void result.current.send('하나');
    });
    await waitFor(() => expect(result.current.pending).toBe(true));
    act(() => result.current.clear());
    expect(result.current.pending).toBe(false);
    await act(async () => {
      resolve(jsonResponse(200, { assistantMessage: '늦은 답', config: proposed, configChanged: true }));
    });
    expect(useLampStore.getState().messages).toEqual([]);
    expect(useLampStore.getState().proposal).toBeNull();
  });

  it('shares the in-flight request across hook instances and ignores the older reply after clear', async () => {
    const resolvers: ((r: Response) => void)[] = [];
    fetchMock.mockImplementation(() => new Promise<Response>((r) => resolvers.push(r)));
    const first = renderHook(() => useChat());
    const second = renderHook(() => useChat());
    act(() => {
      void first.result.current.send('첫째');
    });
    await waitFor(() => expect(second.result.current.pending).toBe(true));
    await act(async () => {
      await second.result.current.send('둘째');
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    // clear, then a newer request from the second instance; the older reply resolves last
    act(() => second.result.current.clear());
    act(() => {
      void second.result.current.send('셋째');
    });
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    const newer: LampConfig = { ...DEFAULT_CONFIG, name: '새 추천' };
    await act(async () => {
      resolvers[1](jsonResponse(200, { assistantMessage: '새 답', config: newer, configChanged: true }));
    });
    await act(async () => {
      resolvers[0](jsonResponse(200, { assistantMessage: '옛 답', config: proposed, configChanged: true }));
    });
    expect(useLampStore.getState().proposal).toEqual(newer);
    expect(useLampStore.getState().messages.map((m) => m.content)).toEqual(['셋째', '새 답']);
    first.unmount();
    second.unmount();
  });

  it('keeps one request across a remount: late hook sees pending, original reply applied once', async () => {
    let resolve!: (r: Response) => void;
    fetchMock.mockReturnValue(new Promise<Response>((r) => (resolve = r)));
    const a = renderHook(() => useChat());
    act(() => {
      void a.result.current.send('A');
    });
    await waitFor(() => expect(a.result.current.pending).toBe(true));
    const b = renderHook(() => useChat());
    expect(b.result.current.pending).toBe(true);
    await act(async () => {
      await b.result.current.send('B');
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    a.unmount();
    let proposalApplications = 0;
    const unsubscribe = useLampStore.subscribe((state, prev) => {
      if (state.proposal !== null && state.proposal !== prev.proposal) proposalApplications += 1;
    });
    await act(async () => {
      resolve(jsonResponse(200, { assistantMessage: 'A 답', config: proposed, configChanged: true }));
    });
    const s = useLampStore.getState();
    expect(s.messages.filter((m) => m.role === 'assistant')).toHaveLength(1);
    expect(s.messages.map((m) => m.content)).toEqual(['A', 'A 답']);
    expect(s.proposal).toEqual(proposed);
    unsubscribe();
    expect(proposalApplications).toBe(1);
    await waitFor(() => expect(b.result.current.pending).toBe(false));
    b.unmount();
  });
});
