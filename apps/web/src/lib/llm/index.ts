import { createClaudeProvider } from './claude';
import { createStubProvider } from './stub';
import { ProviderNotConfiguredError, type PlanProvider } from './types';

export { ProviderNotConfiguredError } from './types';
export type { PlanProvider, ProviderInput, ProviderOutput, ChatTurn } from './types';

export function getProvider(env: Record<string, string | undefined> = process.env): PlanProvider {
  const id = env.LLM_PROVIDER?.trim() || 'stub';
  if (id === 'stub') return createStubProvider();
  if (id === 'claude') return createClaudeProvider({ env });
  throw new ProviderNotConfiguredError(id);
}
