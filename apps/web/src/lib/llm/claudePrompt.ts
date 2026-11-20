import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import type Anthropic from '@anthropic-ai/sdk';

export const PLAN_TOOL_NAME = 'propose_lamp_plan';

const SCHEMA_FILE = 'lamp-plan-input.schema.json';

type Json = Record<string, unknown>;

function readSchemaFile(): Json {
  const candidates: string[] = [];
  // Primary: the exported subpath, anchored on this module (not cwd).
  try {
    candidates.push(createRequire(import.meta.url).resolve(`@lamp/schema/schema/${SCHEMA_FILE}`));
  } catch {
    // not resolvable from here; fall through
  }
  // Secondary: monorepo layout relative to apps/web.
  candidates.push(path.resolve(process.cwd(), '..', '..', 'packages/lamp-schema/schema', SCHEMA_FILE));
  for (const file of candidates) {
    if (fs.existsSync(file)) return JSON.parse(fs.readFileSync(file, 'utf8')) as Json;
  }
  throw new Error(`${SCHEMA_FILE} not found`);
}

/** Resolve local `#/...` pointers against the root document so the tool schema has no $ref. */
function inlineRefs(node: unknown, root: Json, seen: string[] = []): unknown {
  if (Array.isArray(node)) return node.map((n) => inlineRefs(n, root, seen));
  if (node && typeof node === 'object') {
    const obj = node as Json;
    if (typeof obj.$ref === 'string') {
      const ref = obj.$ref;
      if (!ref.startsWith('#/') || seen.includes(ref)) throw new Error(`unresolvable $ref ${ref}`);
      const target = ref
        .slice(2)
        .split('/')
        .reduce<unknown>((cur, key) => (cur as Json | undefined)?.[key], root);
      if (target === undefined) throw new Error(`unresolvable $ref ${ref}`);
      return inlineRefs(target, root, [...seen, ref]);
    }
    return Object.fromEntries(Object.entries(obj).map(([k, v]) => [k, inlineRefs(v, root, seen)]));
  }
  return node;
}

let cachedSchema: Json | null = null;

/** Object schema for `LampPlanInput` (no calibration), loaded once from the shared schema package. */
export function loadPlanToolSchema(): Json {
  if (!cachedSchema) {
    const root = readSchemaFile();
    const definitions = root.definitions as Json;
    cachedSchema = inlineRefs(definitions.LampPlanInput, root) as Json;
  }
  return cachedSchema;
}

export const SYSTEM_PROMPT = `당신은 "출발 도우미 램프"의 설정 도우미입니다.
램프는 현관에서 사람을 감지하면 받침판 위에 아직 남아 있는 물건(= 두고 가는 물건)을 가리키고 OLED 화면에 표시합니다. 받침판 스위치가 눌려 있으면 물건이 자리에 있는 것(아직 안 챙김), 풀려 있으면 챙긴 것입니다.

응답 규칙
- 항상 한국어 존댓말로 2~3문장 안에서 답하고, 바뀐 점만 짧게 말합니다.
- 사용자가 챙길 물건, 순서, 동작 세기, 반복, 조명 등 설정 의도를 말하면 반드시 ${PLAN_TOOL_NAME} 도구를 호출해 전체 설정을 제안합니다.
- 질문이나 잡담이면 도구를 호출하지 말고 짧게 답한 뒤 자주 잊는 물건이 무엇인지 물어봅니다.
- 현재 설정(JSON)이 주어지면 그 값을 바탕으로 바뀐 부분만 수정하되, 도구에는 빠지는 필드 없이 전체 설정을 돌려줍니다.

설정 제약
- items는 1~3개이며 switchIndex는 0, 1, 2 중에서 서로 겹치지 않아야 합니다.
- oledLabel은 ASCII 문자만 쓰는 1~10자, label은 1~12자, name은 1~20자입니다.
- 시간 단위는 모두 ms입니다. durationMs는 20의 배수이며 500~10000 범위입니다.
- repeat는 1~5, motion은 pointing, nodding, shaking, none 중 하나, intensity는 low, medium, high 중 하나입니다.
- calibration(보정값)은 다루지 않습니다. 사용자가 설정 화면에서 직접 조정합니다.`;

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
