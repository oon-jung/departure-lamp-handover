import { DEFAULT_CONFIG } from '@lamp/schema';
import { loadPlanToolSchema, PLAN_TOOL_NAME, SYSTEM_PROMPT } from './planTool';
import type { PlanProvider, ProviderInput, ProviderOutput } from './types';

export const GEMINI_BASE_URL = 'https://generativelanguage.googleapis.com/v1beta/openai';
export const GEMINI_DEFAULT_MODEL = 'gemini-3.1-flash-lite';
export const GEMINI_FALLBACK_MODELS = ['gemini-3-flash-preview'];
export const OLLAMA_DEFAULT_BASE_URL = 'http://localhost:11434/v1';
export const OLLAMA_DEFAULT_MODEL = 'qwen3:8b';

const REFUSAL_MESSAGE = '이 요청은 도와드리기 어려워요. 챙길 물건과 순서를 말씀해 주시면 설정을 제안할게요.';
const PLAN_READY_MESSAGE = '추천 설정을 만들었어요. 확인 후 적용해 주세요.';
const ASK_ITEMS_MESSAGE = '어떤 물건을 자주 잊으시나요?';
const UNREADABLE_MESSAGE = '제안을 읽지 못했어요. 다시 말씀해 주시면 다시 만들어 볼게요.';

export interface OpenAiCompatOptions {
  /** Provider id ('gemini' | 'ollama'). */
  id: string;
  /** Without trailing slash; '/chat/completions' is appended. */
  baseUrl: string;
  /** Sent as `Authorization: Bearer` when present. */
  apiKey?: string;
  model: string;
  /** Tried in order on 429 / 5xx / network error. */
  fallbackModels?: string[];
  /** Default 60_000. */
  timeoutMs?: number;
  fetch?: typeof fetch;
  /** Remove `<think>…</think>` from content. Default false. */
  stripThinkTags?: boolean;
}

type ChatMessage = { role: 'system' | 'user' | 'assistant'; content: string };

type ChatResponse = {
  choices?: {
    finish_reason?: string | null;
    message?: {
      content?: string | null;
      tool_calls?: { function?: { name?: string; arguments?: string } }[];
    };
  }[];
};

function buildMessages({ messages, currentConfig, validationFeedback }: ProviderInput): ChatMessage[] {
  const { calibration, ...plan } = currentConfig ?? DEFAULT_CONFIG;
  void calibration;
  const configText = `현재 설정(JSON):\n${JSON.stringify(plan)}`;
  let seenFirst = false;
  const out: ChatMessage[] = [{ role: 'system', content: SYSTEM_PROMPT }];
  for (const m of messages) {
    if (m.role === 'user' && !seenFirst) {
      seenFirst = true;
      out.push({ role: 'user', content: `${configText}\n\n${m.content}` });
    } else {
      out.push({ role: m.role, content: m.content });
    }
  }
  if (validationFeedback) {
    out.push({
      role: 'user',
      content: `이전 제안이 검증에 실패했어요: ${validationFeedback}\n문제를 고쳐서 ${PLAN_TOOL_NAME} 도구를 다시 호출해 주세요.`,
    });
  }
  return out;
}

class RetryableError extends Error {}

export function createOpenAiCompatProvider(options: OpenAiCompatOptions): PlanProvider {
  const { id, baseUrl, apiKey, model, fallbackModels = [], timeoutMs = 60_000, stripThinkTags = false } = options;
  const doFetch = options.fetch ?? fetch;
  const url = `${baseUrl.replace(/\/+$/, '')}/chat/completions`;

  async function request(modelName: string, input: ProviderInput): Promise<ChatResponse> {
    const headers: Record<string, string> = { 'content-type': 'application/json' };
    if (apiKey) headers.Authorization = `Bearer ${apiKey}`;
    const body = JSON.stringify({
      model: modelName,
      messages: buildMessages(input),
      tools: [
        {
          type: 'function',
          function: {
            name: PLAN_TOOL_NAME,
            description: '램프 설정 전체를 제안한다',
            parameters: loadPlanToolSchema(),
          },
        },
      ],
      tool_choice: 'auto',
    });
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    // Rejects when the timer fires, so a stalled body read cannot hang even if the body ignores the signal.
    const aborted = new Promise<never>((_, reject) => {
      controller.signal.addEventListener('abort', () => reject(new Error('aborted')), { once: true });
    });
    aborted.catch(() => undefined);
    let data: ChatResponse;
    try {
      let res: Response;
      try {
        res = await Promise.race([
          doFetch(url, { method: 'POST', headers, body, signal: controller.signal }),
          aborted,
        ]);
      } catch {
        throw new RetryableError(`${id}: network error or timeout`);
      }
      if (!res || typeof res.status !== 'number') throw new RetryableError(`${id}: network error`);
      if (res.status === 429 || res.status >= 500) {
        throw new RetryableError(`${id}: HTTP ${res.status}`);
      }
      if (!res.ok) throw new Error(`${id}: request failed (HTTP ${res.status})`);
      try {
        data = (await Promise.race([res.json(), aborted])) as ChatResponse;
      } catch (e) {
        if (e instanceof SyntaxError) throw new Error(`${id}: invalid JSON response (status ${res.status})`);
        throw new RetryableError(`${id}: network error or timeout`);
      }
    } finally {
      clearTimeout(timer);
    }
    if (!Array.isArray(data?.choices) || data.choices.length === 0) {
      throw new RetryableError(`${id}: empty choices`);
    }
    return data;
  }

  return {
    id,
    async propose(input: ProviderInput): Promise<ProviderOutput> {
      let data: ChatResponse | null = null;
      let lastError = '';
      for (const modelName of [model, ...fallbackModels]) {
        try {
          data = await request(modelName, input);
          break;
        } catch (e) {
          if (!(e instanceof RetryableError)) throw e;
          lastError = e.message;
        }
      }
      if (!data) {
        const status = /HTTP (\d+)/.exec(lastError)?.[1] ?? 'none';
        throw new Error(`${id}: all models failed (last status ${status})`);
      }

      const choice = data.choices![0];
      if (choice.finish_reason === 'content_filter') {
        return { assistantMessage: REFUSAL_MESSAGE, planInput: null };
      }
      let text = (choice.message?.content ?? '').toString();
      if (stripThinkTags) text = text.replace(/<think>[\s\S]*?<\/think>/g, '');
      text = text.trim();

      const call = choice.message?.tool_calls?.find((c) => c.function?.name === PLAN_TOOL_NAME);
      if (call) {
        try {
          const planInput: unknown = JSON.parse(call.function?.arguments ?? '');
          return { assistantMessage: text || PLAN_READY_MESSAGE, planInput };
        } catch {
          return { assistantMessage: UNREADABLE_MESSAGE, planInput: null };
        }
      }
      return { assistantMessage: text || ASK_ITEMS_MESSAGE, planInput: null };
    },
  };
}
