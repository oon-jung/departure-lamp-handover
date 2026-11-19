import type { LampConfig } from '@lamp/schema';

export type ChatTurn = { role: 'user' | 'assistant'; content: string };

export type ProviderInput = {
  messages: ChatTurn[];
  currentConfig: LampConfig | null;
  validationFeedback?: string;
};

export type ProviderOutput = {
  assistantMessage: string;
  /** Raw, unvalidated plan (LampPlanInput shape) or null when no config change is proposed. */
  planInput: unknown | null;
};

export interface PlanProvider {
  readonly id: string;
  propose(input: ProviderInput): Promise<ProviderOutput>;
}

export class ProviderNotConfiguredError extends Error {
  constructor(providerId: string) {
    super(`LLM provider "${providerId}" is not configured`);
    this.name = 'ProviderNotConfiguredError';
  }
}
