# 출발 도우미 램프 (Departure Assistant Lamp)

팀 전류애의 피지컬 컴퓨팅 프로젝트. 사용자가 자연어로 상황을 입력하면 AI가 `LampConfig`를 제안하고, 웹에서 3D 시뮬레이션으로 확인한 뒤 Web Serial로 ESP32 램프에 적용한다. 램프는 PIR로 사람을 감지하고 물건 받침판 스위치와 문 리드 스위치를 읽어, 서보(시선·끄덕·흔들기)·LED·OLED로 챙길 물건을 알려준다.

- 기획서: `docs/01-plan/features/departure-assistant-lamp.plan.md`
- 설계서: `docs/02-design/features/departure-assistant-lamp.design.md`
- 기반 구현 계획: `docs/superpowers/plans/2026-11-09-lamp-foundation.md` (목록: `docs/superpowers/plans/README.md`)
- 문서 지도: `docs/README.md`
- 실제 하드웨어(2026-12-12 확정): 아두이노 우노 R3, 서보 4개, 꼬마전구 + MOSFET, U8x8 OLED. 기준은 `hardware/wiring.md` 첫 절. 문서의 ESP32 표기는 이전 설계다.

## 물리 의미 (설계서 §3.0, 모든 규칙의 전제)

**받침판(스위치) 위에 남아 있는 물건 = 두고 가는 물건.** 집에 있을 때 지갑·열쇠·우산은 각자 받침판 위에 놓여 있고(스위치 눌림), 나갈 때 집어 들면 스위치가 풀린다.

- 스위치 눌림 = 물건이 자리에 있음 = 아직 안 챙김 = `remaining`
- 스위치 풀림 = 자리가 비었음 = 챙겼음 = `taken`

## 구조

| 경로 | 내용 |
|------|------|
| `packages/lamp-schema` | `@lamp/schema`. zod 스키마, 타입, JSON Schema, 시나리오 프리셋, 테스트 벡터 (단일 진실 공급원) |
| `packages/behavior-engine` | `@lamp/behavior-engine`. 상태 머신, 모션 플레이어, `buildTimeline()` (순수 TS) |
| `apps/web` | Next.js App Router. `/` `/chat` `/customize` `/customize/{items,detail,summary}` `/simulate` `/apply` `/login`, `/api/plan`, `/api/auth/*` |
| `firmware/lamp-esp32` | PlatformIO (환경 `esp32dev`, `native`) |
| `hardware` | `BOM.md`, `wiring.md`, `mechanics.md` |
| `tools/check.sh` | 전체 검증 스크립트 |

## 계약 우선 규칙 (contract-first)

`@lamp/schema`를 바꾸면 같은 PR 안에서 다음을 모두 한다.

1. `pnpm gen` 실행 (패키지를 먼저 빌드한 뒤 JSON Schema, 테스트 벡터 재생성)
2. 테스트 벡터(`packages/lamp-schema/vectors/*.json`) 갱신 확인
3. `firmware/lamp-esp32/src/config/LampConfig.h` 갱신
4. 설계서 §3을 갱신 대상으로 표시

스키마 변경은 PR + 전원 리뷰.

## 레이어 규칙 (설계서 §11)

| Layer | 위치 |
|-------|------|
| Presentation | `src/app/{chat,customize,simulate,apply}`, `src/features/*/components` |
| Application | `src/features/*/hooks`, `src/store/` |
| Domain | `packages/lamp-schema`, `packages/behavior-engine` |
| Infrastructure | `src/lib/transport/*`, `src/app/api/plan/route.ts`, `src/lib/anthropic.ts` |

Domain 패키지는 React, DOM, Node API를 import하지 않는다. 루트 `eslint.config.mjs`의 `domainRestrictions`(`no-restricted-imports`: `react`, `react-dom`, `next`, `next/*`, `fs`, `path`, `node:*`)가 루트 설정에서 두 패키지의 `src/**/*.ts`(`packages/*/src/**/*.ts`)에 적용되어 `pnpm lint`와 CI에서 강제된다. 규칙을 우회하지 말고 코드를 옮긴다.

## 명령

```bash
pnpm install          # 의존성 설치
pnpm test             # 전체 워크스페이스 테스트
pnpm build            # 전체 빌드
pnpm lint             # ESLint (루트 + 각 워크스페이스 lint, apps/web은 eslint-config-next)
pnpm gen              # 패키지 빌드 후 JSON Schema와 테스트 벡터 재생성
tools/check.sh        # install(frozen) + 패키지 빌드 + lint + test + build + pio test -e native
FULL=1 tools/check.sh # 위에 pio run -e esp32dev(ESP32 컴파일) 추가
```

## 컨벤션

- 커밋은 Conventional Commits: `feat(fw): ...`, `feat(web): ...`, `feat(schema): ...`, `fix(...)`, `docs(...)`, `chore(...)`.
- TS는 strict, ESLint + Prettier. 컴포넌트 PascalCase, 훅 `useXxx`, 상수 UPPER_SNAKE.
- 시간 단위는 항상 `Ms` 접미사, 각도는 `Deg` 접미사 또는 주석.
- C++: `PascalCase` 클래스, `camelCase` 함수, 멤버는 `trailing_`.
- UI 카피와 채팅은 한국어. OLED 문자열(`oledLabel`)은 ASCII만 쓴다 (Adafruit_SSD1306 기본 폰트).
- 환경변수: `LLM_PROVIDER`(기본 `stub`), `OWNER_PASSWORD_HASH`, `AUTH_COOKIE_SECRET`(32자 이상), `PLAN_DAILY_CAP`, `NEXT_PUBLIC_DEFAULT_TRANSPORT=serial|mock`(http는 Stretch), `NODE_ENV`. LLM 키는 서버 전용이다. `LLM_PROVIDER=stub|claude|codex|gemini|ollama`. claude는 `ANTHROPIC_API_KEY`, gemini는 `GEMINI_API_KEY`(둘 다 서버 전용), codex는 키 없이 Codex CLI(ChatGPT 구독 로그인, 기본 모델 `gpt-6.2-astra`, `CODEX_BIN`)를 서버에서 실행, ollama는 `OLLAMA_BASE_URL`(기본 localhost:11434/v1). `LLM_MODEL`은 공통. `OPENAI_API_KEY`는 읽지 않는다.

## TDD

테스트를 먼저 쓰고 실패를 확인한 뒤 구현한다 (기반 계획이 이 방식으로 작성됨). 시뮬레이션과 펌웨어의 일치는 공유 테스트 벡터로 검증한다.

## LLM 어댑터

공급자 어댑터는 `apps/web/src/lib/llm/<provider>.ts`에만 둔다. `LLM_PROVIDER`로 선택하며 기본값은 `stub`이다. Claude 어댑터를 추가할 때 `claude-api` 스킬을 먼저 로드한다. 도구 입력 스키마는 `packages/lamp-schema/schema/lamp-plan-input.schema.json`.

## PDCA

기획서 -> 설계서 -> 구현 -> gap 분석 -> 리포트. 상태는 `docs/.pdca-status.json`.

| feature | 단계 | 문서 |
|---------|------|------|
| `departure-assistant-lamp` | do | `docs/01-plan/features/`, `docs/02-design/features/` |
| `foundation` | do | `docs/superpowers/plans/2026-11-09-lamp-foundation.md` |
| `web-app` | do | `docs/superpowers/plans/2026-11-11-lamp-web.md`, `docs/superpowers/plans/2026-11-21-lamp-sim-claude.md`, `docs/superpowers/plans/2026-11-22-lamp-first-run.md` |
| `simulation` | do | `docs/superpowers/plans/2026-11-21-lamp-sim-claude.md` |
| `firmware` | plan | (착수 시 후속 계획 작성), `foundation`에 의존 |

각 트랙 마일스톤이 끝날 때마다 `/pdca analyze <feature>`를 실행한다.

## 팀 트랙 (기획서 §9)

담당자는 팀이 확정해 채운다. 에이전트는 임의로 채우지 않는다.

| 트랙 | 담당자 | 책임 | 주요 디렉터리 |
|------|--------|------|---------------|
| A. 웹/AI | | 채팅 UI, Claude API 라우트, 설정 UI, Web Serial 전송 | `apps/web`, `packages/lamp-schema` |
| B. 시뮬레이션 | | R3F 램프 모델, 동작 엔진, 시뮬 플레이어 | `apps/web/src/features/simulate`, `packages/behavior-engine` |
| C. 펌웨어/전자 | | 회로, 상태 머신, 서보/LED/OLED, 시리얼 프로토콜 | `firmware/`, `hardware/` |
| D. 기구/디자인/발표 | | 램프 개조, 서보 마운트, 물건 받침, UI 비주얼, 발표 자료, 사용자 테스트 | `hardware/`, `docs/` |

## 브랜치와 Orca 워크트리

- 트랙별 브랜치 하나: `feat/web-*`, `feat/sim-*`, `feat/fw-*`. Orca 워크트리로 에이전트를 트랙별 병렬 실행한다.
- `main`은 항상 `tools/check.sh`를 통과해야 한다. PR 전에 로컬에서 실행한다.
- Codex 에이전트는 루트 `AGENTS.md`를 통해 이 파일을 읽는다. `apps/web/AGENTS.md`(Next.js 안내)는 그대로 둔다.
- 영역별 규칙: `apps/web/CLAUDE.md`, `firmware/CLAUDE.md`, `packages/CLAUDE.md`. 자기 영역 규칙을 우선 적용한다.
