import Anthropic from '@anthropic-ai/sdk';
import { DEFAULT_CONFIG } from '@lamp/schema';
import { getPlanTool, PLAN_TOOL_NAME, SYSTEM_PROMPT } from './claudePrompt';
import {
  ProviderNotConfiguredError,
  type PlanProvider,
  type ProviderInput,
  type ProviderOutput,
} from './types';

export { PLAN_TOOL_NAME } from './claudePrompt';
export const CLAUDE_DEFAULT_MODEL = 'claude-opus-5-5';

const REFUSAL_MESSAGE = '이 요청은 도와드리기 어려워요. 챙길 물건과 순서를 말씀해 주시면 설정을 제안할게요.';
const PLAN_READY_MESSAGE = '추천 설정을 만들었어요. 확인 후 적용해 주세요.';
const ASK_ITEMS_MESSAGE = '어떤 물건을 자주 잊으시나요?';

export type ClaudeMessagesClient = {
  beta: {
    messages: {
      create(
        params: Anthropic.Beta.Messages.MessageCreateParamsNonStreaming,
      ): Promise<Anthropic.Beta.Messages.BetaMessage>;
    };
  };
};

export type ClaudeProviderOptions = {
  client?: ClaudeMessagesClient;
  model?: string;
  env?: Record<string, string | undefined>;
};

function buildMessages({ messages, currentConfig, validationFeedback }: ProviderInput) {
  const { calibration, ...plan } = currentConfig ?? DEFAULT_CONFIG;
  void calibration;
  const configText = `현재 설정(JSON):\n${JSON.stringify(plan)}`;
  let seenFirst = false;
  const out: Anthropic.Beta.Messages.BetaMessageParam[] = messages.map((m) => {
    if (m.role === 'user' && !seenFirst) {
      seenFirst = true;
      return {
        role: 'user',
        content: [
          { type: 'text', text: configText },
          { type: 'text', text: m.content },
        ],
      };
    }
    return { role: m.role, content: m.content };
  });
  if (validationFeedback) {
    out.push({
      role: 'user',
      content: `이전 제안이 검증에 실패했어요: ${validationFeedback}\n문제를 고쳐서 ${PLAN_TOOL_NAME} 도구를 다시 호출해 주세요.`,
    });
  }
  return out;
}

export function createClaudeProvider(options: ClaudeProviderOptions = {}): PlanProvider {
  const env = options.env ?? process.env;
  const apiKey = env.ANTHROPIC_API_KEY?.trim();
  if (!options.client && !apiKey) throw new ProviderNotConfiguredError('claude');
  const client: ClaudeMessagesClient =
    options.client ?? (new Anthropic({ apiKey, timeout: 60_000 }) as unknown as ClaudeMessagesClient);
  const model = options.model ?? (env.LLM_MODEL?.trim() || CLAUDE_DEFAULT_MODEL);

  return {
    id: 'claude',
    async propose(input: ProviderInput): Promise<ProviderOutput> {
      const response = await client.beta.messages.create({
        model,
        max_tokens: 8000,
        system: [{ type: 'text', text: SYSTEM_PROMPT }],
        tools: [getPlanTool()],
        tool_choice: { type: 'auto' },
        output_config: { effort: 'medium' },
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
        messages: buildMessages(input),
      });

      if (response.stop_reason === 'refusal') {
        return { assistantMessage: REFUSAL_MESSAGE, planInput: null };
      }
      const text = response.content
        .flatMap((b) => (b.type === 'text' ? [b.text] : []))
        .join('')
        .trim();
      const toolUse = response.content.find((b) => b.type === 'tool_use' && b.name === PLAN_TOOL_NAME);
      if (toolUse && toolUse.type === 'tool_use') {
        return { assistantMessage: text || PLAN_READY_MESSAGE, planInput: toolUse.input };
      }
      return { assistantMessage: text || ASK_ITEMS_MESSAGE, planInput: null };
    },
  };
}
