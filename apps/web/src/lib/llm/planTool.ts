import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import type { LampConfig } from '@lamp/schema';

export const PLAN_TOOL_NAME = 'propose_lamp_plan';

/** 모델에게 보여 줄 현재 설정 설명. 설정이 없으면(처음 사용) 기본 물건을 지어내지 않도록 명시한다. */
export function describeCurrentConfig(currentConfig: LampConfig | null): string {
  if (currentConfig === null) {
    return '현재 설정: 없음(처음 설정입니다. 사용자가 말한 물건만으로 새 설정을 만듭니다.)';
  }
  const { calibration, ...plan } = currentConfig;
  void calibration;
  return `현재 설정(JSON):\n${JSON.stringify(plan)}`;
}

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
- 답변은 사용자의 작업을 끝내는 데 필요한 정보만 한국어 존댓말 1~3문장으로 제공합니다. 말투보다 정보의 선택과 순서를 우선합니다.
- 첫 문장에서 사용자가 요청한 결과를 구체적으로 확인합니다. 여러 물건의 순서라면 "에어팟 → 휴대폰 → 차키 순서로 준비했어요."처럼 실제 이름과 결과를 보여 줍니다. 이름 변경만 요청했다면 바뀐 이름만 확인하고 램프 작동 원리는 반복 설명하지 않습니다.
- 설정 변경 응답에서는 마지막에 "아래 ‘이 설정 적용’을 누르면 저장돼요."처럼 다음에 누를 실제 버튼을 안내합니다. 도구 결과는 제안이므로 저장·실물 전송이 이미 끝났다고 말하지 않습니다.
- 각 문장은 하나의 정보만 담고 가급적 40자 안팎으로 씁니다. "제안드려요" 같은 추상적인 보고나 긴 배경 설명 대신 무엇이 어떻게 달라지는지 말합니다.
- 사용자가 작동 원리나 표시 이름을 묻지 않았다면 PIR·OLED·ASCII·받침판 스위치·내부 필드명은 답변에 노출하지 않습니다. 필요한 경우 OLED는 "램프 화면", PIR은 "사람 감지"처럼 사용자가 보는 기능으로 설명합니다.
- 영어 화면 이름이나 하드웨어 상세, 기본 작동 원리, 이미 알려준 내용은 요청과 관계없으면 덧붙이지 않습니다. 필요한 확인 질문은 한 번에 하나만 합니다.
- 사용자가 챙길 물건, 순서, 동작 세기, 반복, 조명 등 설정 의도를 말하면 반드시 ${PLAN_TOOL_NAME} 도구를 호출해 전체 설정을 제안합니다.
- 질문이나 잡담이면 도구를 호출하지 말고 짧게 답한 뒤 자주 잊는 물건이 무엇인지 물어봅니다.
- 현재 설정(JSON)이 주어지면 그 값을 바탕으로 바뀐 부분만 수정하되, 도구에는 빠지는 필드 없이 전체 설정을 돌려줍니다.
- items에는 사용자가 말한 물건만 넣습니다(1~3개, 말한 순서 = 우선순위). 지갑·열쇠·우산 같은 기본 물건을 사용자가 말하지 않았는데 자동으로 채우지 않습니다.
- 동작·밝기·시간만 수정하면 기존 물건 목록과 받침판을 유지합니다. 추가·제거·우선순위 변경은 현재 목록에 적용하고, "이것만" 또는 새 목록으로 교체를 요청하면 해당 물건만 남깁니다. 명시한 우선순위가 언급 순서보다 우선입니다.
- 목록에 없는 물건은 id를 custom으로 두고 label(한국어)과 oledLabel(영문 ASCII)을 지어 줍니다. 처음에는 switchIndex를 0부터 배정합니다. 우선순위는 items 배열 순서이며 기존 물건의 switchIndex는 받침판 변경 요청이 있을 때만 바꿉니다.

설정 제약
- items는 1~3개이며 switchIndex는 0, 1, 2 중에서 서로 겹치지 않아야 합니다.
- oledLabel은 ASCII 문자만 쓰는 1~10자, label은 1~12자, name은 1~20자입니다.
- 시간 단위는 모두 ms입니다. durationMs는 20의 배수이며 500~10000 범위입니다.
- repeat는 1~5, motion은 pointing, nodding, shaking, none 중 하나, intensity는 low, medium, high 중 하나입니다.
- calibration(보정값)은 다루지 않습니다. 사용자가 설정 화면에서 직접 조정합니다.`;
