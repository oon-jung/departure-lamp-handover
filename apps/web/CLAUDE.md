# apps/web 규칙

루트 `CLAUDE.md`를 먼저 따른다. 이 앱은 Next.js App Router이며 버전이 학습 데이터와 다르다. 코드를 쓰기 전에 `AGENTS.md`의 안내대로 `node_modules/next/dist/docs/`를 읽는다.

- 라우트: `/` `/chat` `/customize` `/customize/{items,detail,summary}` `/simulate` `/apply` `/login`, API는 `/api/plan`, `/api/auth/*`. `/apply` 보호는 `src/proxy.ts`에서 한다.
- 설정(`LampConfig`)의 유일한 소유자는 Zustand 스토어 `src/store/useLampStore.ts`다. 컴포넌트는 로컬 state에 설정 사본을 두지 않고 스토어를 읽고 갱신한다.
- `config`는 `LampConfig | null`(null = 미설정), `draft`는 항상 객체(`EMPTY_DRAFT`, 물건 0개 가능, 저장은 스키마 통과 시에만). 튜토리얼은 `src/features/tutorial`(AppShell에 마운트되는 비추기 오버레이, 실제 행동으로만 진행). 비출 요소는 `data-tutorial="<key>"`로 표시하고 메뉴 링크는 `nav:<href>`다. 대상이 커서 카드가 겹치지 않게 놓일 자리가 없으면 단계의 `focus` 요소(눌러야 할 버튼)만 비추므로, 큰 대상 안의 실제 버튼에도 `data-tutorial`을 붙인다. persist 버전을 올릴 때 옛 규칙으로 만든 `messages`/`proposal`은 버린다. 보관소는 `lampStorage`(페이지 수명 메모리)다: 새로고침하면 설정·대화·튜토리얼이 모두 초기화된다(2026-12-12 결정). `localStorage`로 되돌리지 않는다.
- 3D(R3F) 코드는 `src/features/simulate` 아래에만 둔다. 모델은 두 파일: 방·받침판·물건·문·사람은 `public/models/lamp.glb`(원본 `hardware/lamp.blend`, `tools/export-lamp-glb.sh`로 재생성), 램프 본체는 `public/models/lamp-arm.glb`(팀 Blender 파일, 파일만 교체). `composeLampScene`이 합친다. 노드·재질 이름은 `lib/gltfPose.ts` 상수와 맞추고 `test/lampGlb.test.ts`가 실제 파일로 검사한다.
- Web Serial 코드는 `src/lib/transport` 아래에만 둔다. 화면은 `DeviceTransport` 인터페이스로만 접근한다.
- AI 도구 입력 스키마(`lamp-plan-input.schema.json`)에 `calibration`을 넣지 않는다. 서보 보정은 사용자가 `/customize`에서 직접 한다.
- 공급자 어댑터는 `src/lib/llm/<provider>.ts`에만 둔다. `LLM_PROVIDER`로 선택하며 기본값은 `stub`이다. Claude 어댑터를 추가할 때 `claude-api` 스킬을 로드한다.
- 환경변수: `LLM_PROVIDER`, `OWNER_PASSWORD_HASH`, `AUTH_COOKIE_SECRET`(32자 이상), `PLAN_DAILY_CAP`, `NEXT_PUBLIC_DEFAULT_TRANSPORT=serial|mock`(http는 Stretch), `NODE_ENV`. LLM 키는 서버 전용이다. `LLM_PROVIDER=stub|claude|codex|gemini|ollama`. claude는 `ANTHROPIC_API_KEY`, gemini는 `GEMINI_API_KEY`(둘 다 서버 전용), codex는 키 없이 Codex CLI(ChatGPT 구독 로그인, 기본 모델 `gpt-6.2-astra`, `CODEX_BIN`)를 서버에서 실행, ollama는 `OLLAMA_BASE_URL`(기본 localhost:11434/v1). `LLM_MODEL`은 공통. `OPENAI_API_KEY`는 읽지 않는다.
- 스키마와 엔진은 `@lamp/schema`, `@lamp/behavior-engine`에서 가져온다. 규칙을 앱 안에 복제하지 않는다.
- UI 카피는 한국어, OLED 문자열은 ASCII.
- 확인: `pnpm --filter ./apps/web build`, 전체는 `tools/check.sh`.

## 화면 구조

모든 페이지는 `AppShell` 안에서 렌더링한다. 사이드바는 홈·대화창·설정·미리보기로 구성한다. 편집 화면은 `draft`만 갱신하고 `saveDraft`/`discardDraft`로 저장하거나 버린다. `SettingsSummary`는 저장된 `config`를 읽는다.

Figma 참고: 화면 원본은 Figma `xD3gnmdNWgzqWr7h8m2HmC`, 대응표 `docs/02-design/ui/figma-wireframe-map.md`, 구현 시 `get_design_context`로 읽고 §5.3 토큰으로만 표현한다.
