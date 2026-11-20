import type Anthropic from '@anthropic-ai/sdk';
import { loadPlanToolSchema, PLAN_TOOL_NAME } from './planTool';

export { PLAN_TOOL_NAME, SYSTEM_PROMPT, loadPlanToolSchema } from './planTool';

let cachedTool: Anthropic.Beta.Messages.BetaTool | null = null;

/** Built lazily so importing this module never reads the schema file. */
export function getPlanTool(): Anthropic.Beta.Messages.BetaTool {
  cachedTool ??= {
    name: PLAN_TOOL_NAME,
    description:
      '출발 도우미 램프의 전체 설정(물건 목록, 상황별 동작, 타이밍, 대기 동작)을 제안합니다. 사용자가 설정 변경 의도를 밝혔을 때 호출합니다.',
    input_schema: loadPlanToolSchema() as Anthropic.Beta.Messages.BetaTool['input_schema'],
  };
  return cachedTool;
}
