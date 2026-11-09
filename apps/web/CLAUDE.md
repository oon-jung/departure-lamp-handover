# apps/web 규칙

루트 `CLAUDE.md`를 먼저 따른다. 이 앱은 Next.js App Router이며 버전이 학습 데이터와 다르다. 코드를 쓰기 전에 `AGENTS.md`의 안내대로 `node_modules/next/dist/docs/`를 읽는다.

- 라우트: `/chat` `/customize` `/simulate` `/apply`, API는 `src/app/api/plan/route.ts`.
- 설정(`LampConfig`)의 유일한 소유자는 Zustand 스토어 `src/store/useLampStore.ts`다. 컴포넌트는 로컬 state에 설정 사본을 두지 않고 스토어를 읽고 갱신한다.
- 3D(R3F) 코드는 `src/features/simulate` 아래에만 둔다.
- Web Serial 코드는 `src/lib/transport` 아래에만 둔다. 화면은 `DeviceTransport` 인터페이스로만 접근한다.
- AI 도구 입력 스키마(`lamp-plan-input.schema.json`)에 `calibration`을 넣지 않는다. 서보 보정은 사용자가 `/customize`에서 직접 한다.
- `src/app/api/plan` 을 수정하기 전에 `claude-api` 스킬을 로드한다. `ANTHROPIC_API_KEY`는 서버에서만 읽는다.
- 스키마와 엔진은 `@lamp/schema`, `@lamp/behavior-engine`에서 가져온다. 규칙을 앱 안에 복제하지 않는다.
- UI 카피는 한국어, OLED 문자열은 ASCII.
- 확인: `pnpm --filter ./apps/web build`, 전체는 `tools/check.sh`.
