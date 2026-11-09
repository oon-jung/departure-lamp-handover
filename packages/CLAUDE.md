# packages 규칙

루트 `CLAUDE.md`를 먼저 따른다. `@lamp/schema`와 `@lamp/behavior-engine`은 Domain 레이어다.

- 순수 TypeScript만 쓴다. React, DOM, Node API(`fs`, `path`, `node:*`)를 import하지 않는다 (ESLint `domainRestrictions`가 `src/**/*.ts`에서 막는다). 스크립트(`scripts/`)와 테스트는 예외.
- 펌웨어 규칙과 1:1 대응을 유지한다. 규칙이 바뀌면 `firmware/lamp-esp32`의 포트도 같은 PR에서 바꾼다.
- 모든 규칙 변경은 `pnpm gen`으로 벡터(`packages/lamp-schema/vectors/*.json`)를 재생성하고, 해당 패키지 README(벡터는 `vectors/README.md`)에 변경 내용을 적는다.
- 스키마를 바꾸면 `firmware/lamp-esp32/src/config/LampConfig.h`도 같은 PR에서 갱신한다.
- 시간은 `Ms`, 각도는 `Deg` 접미사.
- 테스트(Vitest)를 먼저 쓴다. 확인: `pnpm test`.
