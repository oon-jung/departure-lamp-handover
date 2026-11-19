import { createStubProvider } from './stub';
import { ProviderNotConfiguredError, type PlanProvider } from './types';

export { ProviderNotConfiguredError } from './types';
export type { PlanProvider, ProviderInput, ProviderOutput, ChatTurn } from './types';

export function getProvider(env: Record<string, string | undefined> = process.env): PlanProvider {
  const id = env.LLM_PROVIDER?.trim() || 'stub';
  if (id === 'stub') return createStubProvider();
  // claude/openai adapters are added once the provider decision (design Q3) is made.
  throw new ProviderNotConfiguredError(id);
}
