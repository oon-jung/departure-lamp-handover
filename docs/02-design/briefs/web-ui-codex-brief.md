## 부록 A. Codex UX/UI 워커 브리프 (`feat/web-ui`, Plan 2 완료 후 별도 워크트리)

- 목표: Plan 2가 만든 기능 컴포넌트(`features/*/components`, `components/AppShell`·`Sidebar`·`TopBar`·`ui/*`)의 **비주얼만** Figma 하이파이(`05. High-Fidelity Desktop` `1:6`, `06. High-Fidelity Mobile` `1:7`)와 대조해 다듬는다. 동작·store·전송 코드는 건드리지 않는다. props·훅 시그니처는 그대로.
- 원본: Figma `xD3gnmdNWgzqWr7h8m2HmC`. 화면별 node id는 `docs/02-design/ui/figma-wireframe-map.md` §5. Figma MCP `get_design_context`로 읽고, 값은 §5.3 토큰(`bg #F7F6F2`, `surface #FFFFFF`, `ink #252D2A`, `muted #68726C`, `line #DEE2DB`, `accent #3E6455`, `soft #E9EFE9`, `warn #8C5E24`, `error #A34439`)과 `components/ui` 프리미티브로만 표현한다. 하드코딩 색 금지.
- 톤: "Calm Technology / Warm Utility". Pretendard(`next/font`, CDN 금지), 크기 36 / 27 / 20 / 16 / 14 / 13, 간격 4 / 8 / 12 / 16 / 24 / 32 / 40 / 48, 둥근 모서리 12 px, 카드 그림자 아주 약하게, 터치 44 px, 색만으로 상태 구분 금지, `prefers-reduced-motion` 존중.
- 화면: `/` 홈(01 + 하이파이 `7:23` home, `7:830` welcome, `7:892` empty), `/chat`(`7:137` ai, `7:1471` aifail, `7:1422` loading), `/customize`(`7:83` settings), `/customize/items`(`7:195` items, `7:950` reorder, `7:1070` edit), `/customize/detail`(`7:255` motion, `7:388` light, `7:325` advanced, `7:2105` angle), `/login`(`7:581` auth, `7:2278` authfail), `/apply`(`7:540` device, `7:624` usb, `7:664` apply, `7:772` sensors, `7:2196` sending, `7:2240` sent, `7:2316` usbfail, `7:2354` sendfail, `7:2392` sensorerror, `7:2430` mobilelimit), 공용 `7:2673` discard · `7:2711` exit(확인창), 토스트 `7:2158` saved. 모바일 390 · 태블릿 768은 `1:7` · `1:8`.
- 카피는 한국어, 이미 있는 문구를 바꾸지 않는다(문구 변경은 별도 제안 목록으로).
- 결과: 커밋 `feat(web-ui): …`, 각 화면 스크린샷(데스크톱·모바일) `docs/02-design/ui/screens/`에 저장, 검증 `pnpm --filter web lint && pnpm --filter web test && pnpm --filter web build`.
- 리뷰: Claude 쪽이 diff 리뷰(기능 회귀·접근성), Codex 쪽은 Plan 2 기능 브랜치 리뷰로 교차.

