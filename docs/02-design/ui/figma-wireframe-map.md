# Figma 와이어프레임 ↔ 설계서 대응표

- Figma 파일: `출발 도우미 램프 · Product UX / Prototype` (fileKey `xD3gnmdNWgzqWr7h8m2HmC`)
  https://www.figma.com/design/xD3gnmdNWgzqWr7h8m2HmC/
- 읽은 날짜: 2026-11-20. 설계서 v0.3(`docs/02-design/features/departure-assistant-lamp.design.md`)과 Plan 2(`docs/superpowers/plans/2026-11-11-lamp-web.md`) 기준으로 비교.
- 이 문서는 참고 자료다. 아래 "결정 필요" 항목이 정리되면 설계서 §5와 Plan 2에 반영한다.

## 1. 파일 구성

| 페이지 | 내용 | 비고 |
|--------|------|------|
| 00 Project Overview | 개요 | |
| 01 Information Architecture | 홈 / 설정 / 미리보기 / 기기 관리 4공간, 권한 분기, 저장 모델(draft → preview → savedLocal → appliedDevice) | |
| 02 User Flow | 최초 사용자 · 기존 사용자 · 방문자(QR) · 소유자(실물 적용) · 상태 엔진 | 설계서 §1.3 접근 모드와 일치 |
| 03 Low-Fidelity Wireframe | PC 1440 화면 20개 (`16:2` 홈 ~ `179:228` 미리보기 준비 완료) | 본 문서의 기준 |
| 04 Design System | 컴포넌트 15종(Button, Text Field, Dropdown, Slider, Toggle, Tabs, Status Indicator, Device Connection, Item List, Simulation Controls, Toast, Navigation, Header, Bottom Sheet, Modal) + Foundations | §3 토큰 |
| 05 High-Fidelity Desktop | 화면·상태 49개 (`7:23` home ~ `7:2711` exit). 오류·빈 상태·로딩 포함 | 구현 시 `get_design_context`로 화면별 읽기 |
| 06 / 07 / 08 | 모바일 390 · 태블릿 768 · 반응형 | |
| 09 Interactive Prototype | 클릭 프로토타입 | |
| 10 Developer Handoff | 경로, 반응형, 상태·센서, 알림 타이밍, 설정 계약, 초기값, 저장·전송, USB·인증, AI·개인정보, 3D, 접근성, 인계 범위 | §4 차이 분석의 출처 |

## 2. 화면 ↔ 라우트 대응

레이아웃: 좌측 224 px 사이드바(홈 · 대화창 · 설정 · 미리보기) + 본문. 상단 바에 "나의 현관" 제목과 연결 상태 배지("시뮬레이션 모드 · 기기 연결 안 됨").

| Figma 화면 (node) | 설계서 라우트 / 컴포넌트 | 대응 상태 |
|-------------------|--------------------------|-----------|
| 01 홈 `16:2`, 01A 채팅 입력 `77:170`, 01C 대화 확장 `77:225`, 01D 출발 준비 확대 `86:201` | `/` (Plan 2 Task 1 첫 화면) | **다름**. Figma 홈 = 가상 램프 미리보기(상단, 확대 버튼) + "챙길 물건" 카드 + 하단 AI 채팅. 설계서 `/` = 소개 2문장 + 체험 버튼 |
| 02 AI 설정 도우미 `16:119` | `/chat` · `ChatPanel`, `PlanCard` | **대체로 일치**. Figma는 좌 "설정 요청"(입력 + 추천받기 + 직접 설정하기) / 우 "추천 설정"(안내 순서 · 움직임 · 재알림 + 이 설정 적용) 2열. `PlanCard`의 Accept = "이 설정 적용". 설계서의 카드 옆 미리보기 캔버스는 Figma에 없음(홈에 있음) |
| 03 설정 홈 `16:64`, 03A 전체 설정 확인 `166:226` | `/customize` 진입부 | **다름**. Figma는 허브(준비할 물건 · 세부 설정 · 램프 연결 · AI 대화 설정) + "전체 설정 확인" 요약 화면. 설계서는 탭(Priority / Behavior / More) 한 화면 |
| 04 준비 항목 `16:178` | `PriorityList` | **일치**. 물건 3개, 알림 받기 토글(= `enabled`), 이름·받침판 수정(= `label`, `switchIndex`), ↑↓ 버튼으로 순서(= `items` 순서). dnd-kit 드래그 대신 버튼이면 의존성 제거 가능 |
| 05 세부 설정 · 알림 동작 `16:239` | `BehaviorPicker` | **일치**. 상황 3개(안 챙긴 물건 = `missingItem`, 모두 챙김 = `allReady`, 문 열림 = `doorWarning`) 토글 + 움직임 스타일(부드럽게/기본/또렷하게 = `intensity` low/medium/high) |
| 05 세부 설정 · 조명 `16:375` | `BehaviorPicker` LED 부분 + `idle.ledBrightness` | 일치 |
| 05 세부 설정 · 속도와 반복 `16:311` | `TimingPanel` (`repeat`, `durationMs`, `repeatIntervalMs`) | **부분 일치** (§4-5) |
| 05 세부 설정 · 물건 방향 `16:714` | `CalibrationPanel` (`calibration.pan.slots`, `tilt.down`) | **부분 일치** (§4-5) |
| 13 미리보기 · 시작 로딩 `16:456`, 13A 준비 완료 `179:228` | `/simulate` · `LampScene`, `TimelinePlayer`, `ScenarioPicker` (Plan 3) | **다름**. Figma = 가상 램프 + "상황 테스트" 버튼(접근 감지 · 열쇠 누락 · 열쇠 챙기기 · 모두 챙김 · 문 열림 경고 · 대기로 초기화) + 일시정지 · 확대 · 회전 + 설정 수정 / 설정 저장. 설계서 = 프리셋 시나리오 3개 재생 + 스크럽 |
| 08 램프 연결 `16:531` → 09 기기 인식 `16:617` → 10 설정 전송 `16:658` → 11 전송 완료 `176:234` → 12 센서·동작 점검 `16:768` | `/apply` · `ApplyPanel`, `DeviceStatus`, `OwnerGate` | **대체로 일치**. Figma는 5단계로 나누고 하이파이에 auth · usb · calibration · sensors · 실패 화면(authfail, usbfail, sendfail, sensorerror, mobilelimit)이 따로 있음. 동작 테스트 버튼(가리키기/끄덕이기/흔들기)은 프로토콜 `test` 명령에 대응 |

## 3. 디자인 토큰 (Figma 04 Foundations, "Calm Technology / Warm Utility")

| 토큰 | 값 | 설계서 §5.3 / Plan 2 Task 1 |
|------|----|------------------------------|
| bg | `#F7F6F2` | `--color-surface: #FBF9F6` |
| surface | `#FFFFFF` | (없음) |
| ink | `#252D2A` | `--color-ink: #1F1D2B` |
| muted | `#68726C` | `--color-muted: #6B6880` |
| line | `#DEE2DB` | (없음) |
| accent | `#3E6455` (녹색) | `--color-accent: #6C63FF` (라벤더) |
| soft | `#E9EFE9` | `--color-accent-soft: #ECEBFF` |
| warn | `#8C5E24` | (없음) |
| error | `#A34439` | (없음) |

- 글꼴: 개발은 Pretendard 또는 SUIT 우선, Noto Sans KR 대체. 크기 36 / 27 / 20 / 16 / 14 / 13. Plan 2 규칙대로 `next/font`로 번들(CDN 금지).
- 간격: 4 / 8 / 12 / 16 / 24 / 32 / 40 / 48. 터치 목표 44 px 이상. 색만으로 상태를 구분하지 않음.
- 반응형: Desktop 1440(224 px 사이드바 + 본문, 미리보기/설정 2열) · Tablet 768(1열 + 하단 내비) · Mobile 390(20 px 여백, 하단 탭 고정, Bottom Sheet). breakpoint 1024 / 600 px. 320 px에서 가로 넘침 없음.

## 4. 결정 필요 (와이어프레임과 설계서가 다른 곳)

| # | 항목 | Figma | 설계서 / 코드 | 권장 | 영향 |
|---|------|-------|---------------|------|------|
| 1 | 내비게이션 | 사이드바 4공간(홈 · 대화창 · 설정 · 미리보기) + 설정 안의 "램프 연결". 핸드오프 경로 `/`, `/settings`, `/preview`, `/device`, `/device/calibration`, `/device/test` | 상단 7단계 스테퍼, 라우트 `/chat` `/customize` `/simulate` `/apply` | Figma 구조 채택. 라우트 이름은 기존 유지(`/chat` = 대화창, `/customize` = 설정, `/simulate` = 미리보기, `/apply` = 기기 관리)하고 `Stepper`를 사이드바 `Navigation`으로 교체 | 설계서 §5.1 · §5.2, Plan 2 Task 1 · 6(스테퍼 배지 → 헤더 Owner 상태) |
| 2 | 홈 화면 | 가상 램프 미리보기 + 챙길 물건 카드 + AI 채팅 | 소개 + 체험 버튼 | Figma 채택. 미리보기 캔버스는 Plan 3 전까지 정적 플레이스홀더 | Plan 2 Task 1 |
| 3 | 색 체계 | 녹색 accent `#3E6455`, 배경 `#F7F6F2` (§3) | 라벤더 `#6C63FF` | Figma 토큰 채택(D 트랙 산출물) | 설계서 §5.3, Plan 2 Task 1 토큰 값, 부록 A 톤 |
| 4 | 미리보기 상호작용 | 상황 버튼으로 이벤트를 즉시 주입(접근 · 누락 · 챙김 · 모두 챙김 · 문 열림 · 초기화) + 일시정지 · 확대 · 회전 | 프리셋 시나리오 타임라인 재생 + 스크럽 | 둘 다 지원. 프리셋은 테스트 벡터 재사용, 버튼은 시나리오 이벤트를 현재 시각에 추가하고 `buildTimeline`을 다시 돌리는 방식 | Plan 3 (`ScenarioPicker` → 상황 버튼, `TimelinePlayer`) |
| 5 | 설정 항목 ↔ 스키마 | 핸드오프 05: `items[{targetYaw,targetPitch,plateId,priority}]`, `motion{preset,speed,repeat,transitionMin,dwell,duration,remindInterval}`, `light{idle,approach,missing,complete,warning}`. 상황별 알림 on/off 토글 | `LampConfig`: `calibration.pan.slots[switchIndex]` + 공용 `tilt.down`, `intensity`로 속도 흡수, `durationMs`/`repeatIntervalMs`, 상황별 `BehaviorSpec` | 스키마는 그대로 두고 UI를 매핑한다. 상황 토글 off = `motion: 'none'`(LED·OLED는 유지). 물건별 pitch · 명시적 speed · dwell · transitionMin · approach 조명은 12월 범위 밖(Figma 핸드오프도 "기존 schema와 매핑 후 확정"이라고 명시) | 설계서 §3 변경 없음. UI 라벨 매핑표만 Plan 2 Task 5에 추가 |
| 6 | 알림 단계 상승 | 0~5 s 응시 → 5~10 s 작은 끄덕임 + 느린 점멸 → 10~15 s 밝기 강조 → 이후 설정 간격 | 상태당 `BehaviorSpec` 1개 + `repeatIntervalMs` 반복 (§3.3) | 12월 시연은 설계서 규칙 유지. 단계 상승은 엔진·펌웨어 공통 변경이라 후속 | 없음(기록만) |
| 7 | 저장 모델 | 명시적 저장 · 취소, 미저장 이탈 시 "계속 수정 / 변경 버리기", draft → savedLocal → appliedDevice 분리 | store가 `localStorage`에 자동 저장(FR-12) | Figma 채택: store에 `draft`와 `saved` 분리, 설정 화면은 draft 편집 + 저장 버튼. 전송 성공 후 `appliedDevice` 해시 기록 | Plan 2 Task 1(store), Task 5, Task 8 |
| 8 | 기기 화면 분할 | 램프 연결 → 기기 인식 → 설정 전송 → 완료 → 센서·동작 점검 (+ 인증, 캘리브레이션 별도) | `/apply` 한 화면에 `ApplyPanel` + `DeviceStatus` | `/apply` 안에서 단계 UI로 구현(라우트 추가 없이 상태로 전환). 인증은 기존 `/login` | Plan 2 Task 8 |
| 9 | 센서 점검 화면 | 사람 감지 · 받침판 1~3 · 문 센서 실시간 값 | 프로토콜에 원시 센서 이벤트 없음(`evt:state`에 state · remaining만) | `evt:sensors {pir, remaining[3], door}` 추가 또는 `getSensors` 명령 추가. 계약 변경이므로 설계서 §4.2 + 펌웨어 + 벡터 README | 설계서 §4.2, Plan 2 Task 7, 펌웨어 후속 |
| 10 | 초기값 | 재안내 10 s(5~30), 반복 2회(1~3), 속도 40°/s, 열쇠 −50°/25°, 지갑 0°/30°, 우산 +50°/20° (기구 테스트 전 제안값) | `DEFAULT_CONFIG`: `repeatIntervalMs 15000`, repeat 2/2/3, 캘리브레이션 절대각 0..180 | 코드 기본값 유지. 기구 조립 후 캘리브레이션에서 실측 | 없음 |

일치하는 것(변경 불필요): 접근 모드(방문자 · 소유자 · 모바일 안내), 스위치 의미(ON = 물건 남음), 상태 우선순위 WARNING > POINT > COMPLETE > IDLE, 전환 400 ms 이상, OLED 영문 라벨, 전송 성공은 ACK 확인 후 표시, 소유자 인증 세션 만료 시 전송 차단, 접근성(44 px, 키보드, aria-live, reduced-motion, 드래그 대체 버튼), rate limit(IP당 분당 10회 · 일 100회), 물건 3개 이하 · 받침판 중복 금지.

## 5. 구현 시 사용법

- 화면별 코드 참고: `get_design_context(fileKey, nodeId)` — 하이파이 `1:6` 페이지의 프레임(`7:23` home, `7:83` settings, `7:137` ai, `7:195` items, `7:255` motion, `7:325` advanced, `7:388` light, `7:467` preview, `7:540` device, `7:581` auth, `7:624` usb, `7:664` apply, `7:719` calibration, `7:772` sensors …). 출력은 참고용이며 프로젝트 토큰 · 컴포넌트로 옮겨 쓴다.
- 컴포넌트 상태: `1:5` 페이지의 컴포넌트 세트(예: `Device Connection` Disconnected / Connecting / Connected / Error = `useDeviceStore.status`).
- 모바일 · 태블릿: `1:7`, `1:8` 페이지.


## 6. 2026-12-07 Green 리디자인 적용

요청된 페이지 `220:232`(03-G Low-Fidelity Wireframe · Green)는 이전 화면과 별도의 Quiet Intelligence 디자인이다. 로컬 Figma MCP `get_design_context`로 아래 프레임을 읽었다.

| 화면 | 프레임 | 구현 |
|---|---|---|
| 홈 · 입력/확장 | `230:380`, `232:584`, `232:752` | 무대 안 물건 카드, 하단 빠른 설정, 입력 시 채팅 dialog |
| AI 대화 | `232:914` | 현재/제안 비교, 추천 설정 3D 미리보기 |
| 설정 · 요약 | `233:864`, `233:1050` | 목록/값/액션 + 우측 저장된 램프 미리보기 |
| 물건 | `233:1290` | 개별 물건 행 + 받침판 위치 그림 |
| 동작 · 속도 · 조명 · 방향 | `234:1133`, `235:1341`, `236:1327`, `236:1547` | 기존 draft 필드, 선택 상태, 우측 미리보기 |
| 기기 연결/인식/전송/완료/점검 | `237:1485`, `237:1637`, `237:1782`, `239:1758`, `239:1904` | 5단계 + 연결 그림/작업 패널 |
| 시뮬레이션 | `240:2165` | 세로 상황 버튼, 접을 수 있는 프리셋, 기술 정보 토글 |

최신 토큰은 설계서 §5.3 및 `apps/web/src/app/globals.css`에 있다. 원본 SVG와 연결 그림은 `public/design`에 저장했다. 실제 GLB 원본과 엔진/USB 계약은 유지한다. Figma의 예시 값은 하드코딩하지 않고 저장된 config 또는 편집 중 draft를 표시한다.

스키마 차이: LED 색상, 독립적인 회전 속도, 단계별 경고 상승, 물건별 tilt는 추가하지 않았다. 기존 밝기/패턴/intensity/반복/공유 tilt 설정을 표시한다. Figma의 상대각 대신 실제 서보 절대각을 유지한다.
