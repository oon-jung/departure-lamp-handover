import { createClaudeProvider } from './claude';
import { createCodexProvider } from './codex';
import {
  createOpenAiCompatProvider,
  GEMINI_BASE_URL,
  GEMINI_DEFAULT_MODEL,
  GEMINI_FALLBACK_MODELS,
  OLLAMA_DEFAULT_BASE_URL,
  OLLAMA_DEFAULT_MODEL,
} from './openaiCompat';
import { createStubProvider } from './stub';
import { ProviderNotConfiguredError, type PlanProvider } from './types';

export { ProviderNotConfiguredError } from './types';
export type { PlanProvider, ProviderInput, ProviderOutput, ChatTurn } from './types';

export function getProvider(env: Record<string, string | undefined> = process.env): PlanProvider {
  const id = env.LLM_PROVIDER?.trim() || 'stub';
  if (id === 'stub') return createStubProvider();
  if (id === 'claude') return createClaudeProvider({ env });
  if (id === 'codex') return createCodexProvider({ model: env.LLM_MODEL, bin: env.CODEX_BIN, env });
  if (id === 'gemini') {
    const apiKey = env.GEMINI_API_KEY?.trim();
    if (!apiKey) throw new ProviderNotConfiguredError('gemini');
    const override = env.LLM_MODEL?.trim();
    return createOpenAiCompatProvider({
      id: 'gemini',
      baseUrl: GEMINI_BASE_URL,
      apiKey,
      model: override || GEMINI_DEFAULT_MODEL,
      fallbackModels: override ? [] : GEMINI_FALLBACK_MODELS,
      timeoutMs: 60_000,
    });
  }
  if (id === 'ollama') {
    return createOpenAiCompatProvider({
      id: 'ollama',
      baseUrl: env.OLLAMA_BASE_URL?.trim() || OLLAMA_DEFAULT_BASE_URL,
      model: env.LLM_MODEL?.trim() || OLLAMA_DEFAULT_MODEL,
      timeoutMs: 180_000,
      stripThinkTags: true,
    });
  }
  throw new ProviderNotConfiguredError(id);
}
