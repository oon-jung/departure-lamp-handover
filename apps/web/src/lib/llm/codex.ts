import { spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DEFAULT_CONFIG } from '@lamp/schema';
import { loadPlanToolSchema, SYSTEM_PROMPT } from './planTool';
import type { PlanProvider, ProviderInput, ProviderOutput } from './types';

type Env = Record<string, string | undefined>;

/** ChatGPT 구독(Codex CLI 로그인)으로 쓰는 기본 모델. `LLM_MODEL`로 바꿀 수 있다. */
export const CODEX_DEFAULT_MODEL = 'gpt-6.2-astra';
export const CODEX_DEFAULT_TIMEOUT_MS = 150_000;

export type CodexRunArgs = { bin: string; args: string[]; stdin: string; cwd: string; env: Env; timeoutMs: number };
export type CodexRunResult = { code: number | null; stdout: string; stderr: string };
export type CodexRunner = (run: CodexRunArgs) => Promise<CodexRunResult>;

export type CodexOptions = {
  model?: string;
  bin?: string;
  timeoutMs?: number;
  env?: Env;
  /** 테스트용. 기본은 실제 `codex exec` 실행. */
  run?: CodexRunner;
};

/** `codex exec`가 마지막 메시지로 내야 하는 모양: 답변 문장 + 전체 설정(또는 null). */
export function buildOutputSchema(): Record<string, unknown> {
  return {
    type: 'object',
    properties: {
      assistantMessage: { type: 'string' },
      planInput: { anyOf: [loadPlanToolSchema(), { type: 'null' }] },
    },
    required: ['assistantMessage', 'planInput'],
    additionalProperties: false,
  };
}

/** 도구 호출 대신 JSON 하나를 돌려받으므로 시스템 프롬프트와 대화를 한 텍스트로 합친다. */
export function buildPrompt({ messages, currentConfig, validationFeedback }: ProviderInput): string {
  const { calibration, ...plan } = currentConfig ?? DEFAULT_CONFIG;
  void calibration;
  const lines = [
    SYSTEM_PROMPT,
    '',
    '출력 형식: 도구를 호출하거나 파일·명령을 사용하지 말고, 최종 응답으로 JSON 객체 하나만 출력합니다.',
    '{"assistantMessage": <사용자에게 보이는 한국어 답변>, "planInput": <전체 LampPlanInput 또는 설정 변경이 없으면 null>}',
    '',
    `현재 설정(JSON):\n${JSON.stringify(plan)}`,
    '',
    '대화:',
    ...messages.map((m) => `${m.role === 'user' ? '사용자' : '도우미'}: ${m.content}`),
  ];
  if (validationFeedback) {
    lines.push('', `이전 제안이 검증에 실패했어요: ${validationFeedback}`, '문제를 고쳐서 planInput을 다시 전체로 돌려주세요.');
  }
  return lines.join('\n');
}

/** Orca 등이 존재하지 않는 CODEX_HOME을 넘기면 codex가 바로 죽으므로 그 경우에만 제거한다. */
export function sanitizeEnv(env: Env): Env {
  const out: Env = { ...env };
  if (out.CODEX_HOME && !fs.existsSync(out.CODEX_HOME)) delete out.CODEX_HOME;
  return out;
}

function stripFences(text: string): string {
  const t = text.trim();
  const m = /^```(?:json)?\s*([\s\S]*?)\s*```$/.exec(t);
  return m ? m[1] : t;
}

export function parseLastMessage(text: string): ProviderOutput {
  let parsed: unknown;
  try {
    parsed = JSON.parse(stripFences(text));
  } catch {
    throw new Error('codex returned non-JSON output');
  }
  if (!parsed || typeof parsed !== 'object') throw new Error('codex returned non-object output');
  const obj = parsed as Record<string, unknown>;
  const assistantMessage = typeof obj.assistantMessage === 'string' ? obj.assistantMessage.trim() : '';
  const planInput = obj.planInput && typeof obj.planInput === 'object' ? obj.planInput : null;
  if (!assistantMessage && !planInput) throw new Error('codex returned an empty answer');
  return { assistantMessage: assistantMessage || '설정을 제안드려요.', planInput };
}

const defaultRunner: CodexRunner = ({ bin, args, stdin, cwd, env, timeoutMs }) =>
  new Promise((resolve, reject) => {
    const child: ChildProcess = spawn(bin, args, { cwd, env: env as NodeJS.ProcessEnv, stdio: 'pipe' });
    let stdout = '';
    let stderr = '';
    const timer = setTimeout(() => {
      child.kill('SIGKILL');
      reject(new Error(`codex timed out after ${timeoutMs}ms`));
    }, timeoutMs);
    child.stdout?.on('data', (d: Buffer) => (stdout += d.toString()));
    child.stderr?.on('data', (d: Buffer) => (stderr += d.toString()));
    child.on('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
    child.on('close', (code: number | null) => {
      clearTimeout(timer);
      resolve({ code, stdout, stderr });
    });
    child.stdin?.end(stdin);
  });

export function createCodexProvider(options: CodexOptions = {}): PlanProvider {
  const model = options.model?.trim() || CODEX_DEFAULT_MODEL;
  const bin = options.bin?.trim() || 'codex';
  const timeoutMs = options.timeoutMs ?? CODEX_DEFAULT_TIMEOUT_MS;
  const run = options.run ?? defaultRunner;
  const baseEnv = options.env ?? process.env;

  return {
    id: 'codex',
    async propose(input) {
      // 실행마다 빈 작업 폴더를 써서 모델이 저장소를 건드릴 수 없게 하고, 결과 파일을 격리한다.
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lamp-codex-'));
      try {
        const schemaFile = path.join(dir, 'output-schema.json');
        const lastFile = path.join(dir, 'last-message.json');
        fs.writeFileSync(schemaFile, JSON.stringify(buildOutputSchema()));
        const args = [
          'exec',
          '-m', model,
          '--skip-git-repo-check',
          '-s', 'read-only',
          '--ephemeral',
          '--ignore-user-config',
          '--ignore-rules',
          '--color', 'never',
          '--output-schema', schemaFile,
          '-o', lastFile,
          '-',
        ];
        const result = await run({ bin, args, stdin: buildPrompt(input), cwd: dir, env: sanitizeEnv(baseEnv), timeoutMs });
        const last = fs.existsSync(lastFile) ? fs.readFileSync(lastFile, 'utf8') : '';
        if (!last.trim()) {
          // 키·출력은 로그에 남기지 않는다. 종료 코드만 전달.
          throw new Error(`codex exec failed (exit ${result.code ?? 'signal'})`);
        }
        return parseLastMessage(last);
      } finally {
        fs.rmSync(dir, { recursive: true, force: true });
      }
    },
  };
}
