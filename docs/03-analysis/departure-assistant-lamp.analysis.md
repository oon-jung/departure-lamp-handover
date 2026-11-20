---
matchRateOverall: 83
matchRateWeb: 92
matchRateFoundation: 97
---

# departure-assistant-lamp 분석 보고서 (Gap Analysis, Round 2)

> **분석 유형**: 설계-구현 Gap 분석 (PDCA Check, 2차)
>
> **프로젝트**: 출발 도우미 램프 (Team 전류애)
> **버전**: 설계서 0.4 / 펌웨어 0.1.0 / web 0.1.0
> **분석자**: gap-detector (Claude)
> **날짜**: 2026-11-20
> **기준 커밋**: `master` 5b7abc8
> **설계서**: [departure-assistant-lamp.design.md](../02-design/features/departure-assistant-lamp.design.md)
> **Plan**: [2026-11-11-lamp-web.md](../superpowers/plans/2026-11-11-lamp-web.md) (Plan 2), Figma 대응표 [figma-wireframe-map.md](../02-design/ui/figma-wireframe-map.md)
> **이전 분석**: 1차 2026-11-10 (전체 68 % / Foundation 92 %, `master` 7d0b6d8). 항목 ID는 1차의 A·B·C·S·U·T를 유지하고 2차 신규 항목은 M·P·D·T(전송)·U(인증)·R·V·K·E·X 접두를 쓴다.

---

## 1. 분석 개요

### 1.1 목적

Plan 2(web-app: 사이드바 셸, 홈, `/chat`, `/customize` 3화면, 소유자 로그인, `DeviceTransport`, `/apply` 5단계)를 마친 시점에 설계서 0.4와 구현을 다시 대조한다. 확인한 내용은 네 가지다.
- 1차의 진짜 gap(S8, C17, K4, U15, T4)이 해소되었는가
- Plan 2가 약속한 범위가 설계서 §1.3 · §4 · §5 · §8 · §9 · §10 · §11 · §12 요구를 충족하는가
- 구현이 설계서보다 먼저 정한 사항(설계 갱신 필요)은 무엇인가
- `/pdca iterate`가 필요한가 (Plan 2 범위 일치율 < 90 %)

### 1.2 범위

- **설계서**: §1.3, §3(재검증), §4.1–4.4, §5.1–5.4, §8, §9, §10, §11, §12, §13
- **구현**: `apps/web/src/**`(라우트, 컴포넌트, store, `lib/{llm,plan,auth,transport}`, `proxy.ts`), `apps/web/test/**`, `packages/*`, `firmware/lamp-esp32/src/**`
- **검증 실행**: `pnpm test` 패키지별(schema 29, engine 67, web 178 = 23 파일), `pio test -e native` 30건 통과, `pnpm lint` 통과 (모두 이 분석에서 직접 실행)

### 1.3 분류 기준

| 기호 | 의미 | 점수 |
|------|------|:----:|
| ✅ | 일치 (파일:라인 근거) | 1 |
| ⚠️ | 부분 구현 또는 설계와 다르게 구현 | 0.5 |
| ❌ | 설계에 있으나 구현 없음, 연기 표시도 없음 (진짜 gap) | 0 |
| ⏭️ | 후속 Plan 3(시뮬레이션) · Plan 4(펌웨어)로 의도적 연기 | 분모에서 제외 (전체 점수에서만 분모에 포함) |
| 🟦 | 구현이 맞고 설계서 본문이 비어 있음. 설계 갱신 필요 | 분모에서 제외 (별도 집계, 6절) |

기록만 하고 gap으로 세지 않는 **수용된 편차**: LLM 공급자는 스텁만(설계 Q3 보류), `/simulate`와 홈 3D 캔버스는 Plan 3, 펌웨어의 `getSensors` · `evt:sensors` · `test` · `arm` · `setServo` · `mock` · `mode`는 Plan 4, rate limit 카운터는 서버리스 인스턴스별, 7단계 스테퍼는 v0.4에서 사이드바 IA로 대체. `HttpTransport` · Playwright E2E · U8g2 한글 OLED는 설계서가 Stretch로 표시해 분모에서 뺐다.

---

## 2. Gap 분석 (설계 vs 구현)

### 2.1 §1.3 접근 모드

| ID | 설계 항목 | 구현 위치 | 상태 | 비고 |
|----|-----------|-----------|:----:|------|
| M1 | 방문자는 로그인 없이 `/chat` `/customize` 사용 | `src/proxy.ts:14` matcher가 `/apply`만 | ✅ | 나머지 라우트는 공개 |
| M2 | 방문자 `/apply` 차단 → 안내 + 로그인 | `proxy.ts:8-11` 리다이렉트, `app/apply/page.tsx:16` `OwnerGate`, `OwnerGate.tsx:6-22` | ✅ | 서버(프록시)와 클라이언트 두 겹 |
| M3 | 소유자: `/apply`에서 전송 · arm · 센서 점검 | `useDevice.ts:126-191`, `SensorCheckStep.tsx:33-120` | ✅ | |
| M4 | 상태 저장은 브라우저 `localStorage`만, 서버 저장 없음 | `useLampStore.ts:65-74` | ✅ | `messages` · `proposal`도 같이 저장됨(6절 🟦) |
| M5 | `/simulate`에서 가상 램프 재생 | `app/simulate/page.tsx:6` 안내 문구만 | ⏭️ | Plan 3 |
| M6 | 공개 `/api/plan`에 IP별 rate limit + 일일 상한 | `app/api/plan/route.ts:8-14`, `lib/rateLimit.ts:65-70` | ✅ | 10/분, 100/일, `PLAN_DAILY_CAP` |
| M7 | 모바일 `/apply`는 "PC에서 적용해 주세요" 안내 | `ApplySteps.tsx:43-46` (`max-[599px]`) | ✅ | |

### 2.2 §3 데이터 모델 · 엔진 규칙 (Foundation 재검증, 설계서 §3 변경 없음)

`git diff 7d0b6d8..HEAD`에서 `packages/`는 D3 · D4 수정과 벡터 재생성만 바뀌었고 스키마 필드는 그대로다. 1차의 B·C·S 항목을 설계서 0.4 본문과 다시 대조했다.

| 1차 ID | 항목 | 1차 | 2차 | 근거 / 변화 |
|--------|------|:---:|:---:|-------------|
| S8 | 부분 집음 시 gaze 갱신 | ❌ | ✅ | D4 반영. 시나리오·벡터 `PARTIAL_PICKUP_DURING_ALERT__default.json` 추가 (벡터 13개) |
| C17 | 선점 시 시작 자세 연속 | ⚠️ | ✅ | D3 반영. `motion.ts:75-82` `buildMotion(..., from: Pose)`, 선점 벡터 재생성 |
| B3 · B9 · B11 · B15 | `label` 12자, 20 ms 배수, `name` 20자, timing 범위 | ⚠️ | ✅ | 설계서 `design.md:124,138,145,153`에 역반영됨 (0.3) |
| B23 · C7 · S4 | 프리셋 `endMs`, 두드림 파형, 재알림 `max` 규칙 | ⚠️ | ✅ | `design.md:190-197,224,265`에 역반영됨 |
| S6 | PIR 리피트 트리거(H) 점퍼 | ⚠️ | ⚠️ | 설계 `design.md:487`은 H 위치를 요구하나 `hardware/wiring.md:12`에는 없음 (G-14) |
| 나머지 B·C·S | 스키마 필드 · 타임라인 · 상태 머신 | ✅/⚠️ | 변경 없음 | 엔진 테스트 67건 통과. 펌웨어 이식 항목은 ⏭️ Plan 4 유지 |

Foundation 집계(1차 110 항목 기준): ✅ 94 → 103 (S8, C17, 설계 역반영 7건 확인), ⚠️ 15 → 7 (S6 포함, 나머지 6건은 이번에 개별 재확인하지 않아 ⚠️로 둠), ❌ 1 → 0. 점수 (103 + 7×0.5) / 110 = 96.8 % → 97 %.

### 2.3 §4.1 `/api/plan`

| ID | 설계 항목 | 구현 위치 | 상태 | 비고 |
|----|-----------|-----------|:----:|------|
| P1 | 요청 `{messages[], currentConfig}` | `lib/planRequest.ts:5-10` | ✅ | `currentConfig`는 `LampConfigSchema.nullable()` |
| P2 | 한도: 메시지 2000자, 이력 20개 (§9) | `planRequest.ts:6-8` | ✅ | `planRoute.test.ts:55` 경계 테스트 |
| P3 | 200 응답 `{assistantMessage, config, configChanged}` | `planRequest.ts:12-16`, `pipeline.ts:25-31` | ✅ | 모델이 설정을 안 낼 때 `config:null, configChanged:false` |
| P4 | 도구 입력 zod 검증 → calibration 병합 → 전체 재검증 → 1회 재시도 → `DEFAULT_CONFIG` 폴백 | `lib/plan/pipeline.ts:17-41`, `lamp-schema/defaults.ts` `mergePlanIntoConfig` | ✅ | `planRoute.test.ts:69` 폴백 시 caller calibration 유지 |
| P5 | `400` 입력 스키마 위반 | `route.ts:19-32` | ✅ | JSON 파싱 실패도 400. 프로덕션은 `issues`를 `path`만 남김(§9 충족) |
| P6 | `429` rate limit | `route.ts:8-14` | ✅ | 본문 `{error:'rate_limited', retryAfterSec}` + `Retry-After` 헤더. 본문 형식은 설계에 없음(🟦) |
| P7 | `502` 모델 실패 + 폴백 config | `route.ts:33-45` | ✅ | `{error:'provider_failed', config, assistantMessage}`. 미구성 공급자도 여기로 들어감(`planRoute.test.ts:105`) |
| P8 | `500` 기타 | 핸들러 없음 | ✅ | `getProvider()`와 `runPlan`이 모두 `try` 안이라 남는 경로는 Next 기본 500뿐 |
| P9 | 공급자 어댑터 격리 `src/lib/llm/<provider>.ts` | `lib/llm/index.ts:7-12`, `llm/types.ts` | ✅ | 스텁(`stub.ts`)만 있음. claude/openai는 ⏭️ Q3 (수용) |
| P10 | 시스템 프롬프트 · `propose_lamp_plan` 도구 호출 | 해당 없음(스텁) | ⏭️ | 공급자 결정(Q3) 이후 |
| P11 | rate limit: IP 10/분 · 100/일, 전역 `PLAN_DAILY_CAP`(2000) | `rateLimit.ts:65-70` | ✅ | 고정 창, 인스턴스별 카운터(수용). 창 만료 sweep 포함 |
| P12 | 로그에는 IP · 타임스탬프만 | `route.ts:34` 오류명만 로그 | ✅ | 본문·키 로그 없음 |

### 2.4 §4.2 디바이스 프로토콜 (웹 측) · §4.3 `DeviceTransport`

| ID | 설계 항목 | 구현 위치 | 상태 | 비고 |
|----|-----------|-----------|:----:|------|
| D1 | 명령 9종 타입 (`ping`…`getSensors`) | `lib/transport/DeviceTransport.ts:15-24` | ✅ | |
| D2 | 이벤트 5종 (`boot` `state` `keyframe` `sensors` `log`) zod 검증 | `DeviceTransport.ts:34-57` | ✅ | 알 수 없는 이벤트는 버림(`WebSerialTransport.ts:187-188`) |
| D3 | `null`을 OFF나 완료로 해석하지 않음 | `DeviceTransport.ts:12-13`, `SensorCheckStep.tsx:23-24` | ✅ | `null`이면 "연결 후 확인" |
| D4 | 부팅 직후 non-JSON 줄 무시 | `lib/transport/ndjson.ts:54-63` | ✅ | |
| D5 | 4096 B 초과 줄 폐기 | `ndjson.ts:1,39-50` | ✅ | `droppedLines` 카운터. 웹 로그에는 안 올림 |
| D6 | `evt:boot` 또는 2.5 s 뒤 `ping` | `WebSerialTransport.ts:14,68-70` | ✅ | DTR 리셋 대응(§4.2 c) |
| D7 | `persisted:false` + `nvs_save_failed` 표시 | `DoneStep.tsx:51-56` | ✅ | 문구가 §8과 같음 |
| D8 | 펌웨어의 `getSensors` · `evt:sensors` · `test` · `arm` · `setServo` · `mock` · `mode` | `firmware/lamp-esp32/src/**`에 구현 없음 (grep 0건) | ⏭️ | Plan 4. 웹은 `MockTransport`가 먼저 냄 (`MockTransport.ts:74-95`) |
| D9 | 센서 점검: 사람 감지 · 받침판 1~3 · 문 · 현재 동작 | `SensorCheckStep.tsx:74-85`, 1 s 폴링 + 이벤트 `:43-56`, `useDevice.ts:155-169` | ✅ | 폴링은 겹치지 않음(`inflight`). 현 펌웨어는 `unknown cmd`라 조용히 무시 |
| D10 | `setServo` 라이브 미리보기(물건 방향 탭, 연결 시) | `DirectionTab.tsx:18-30` | ✅ | 300 ms 디바운스, 슬라이더 0..180 클램프. 이탈 시 자세 복귀 없음(경미) |
| T1 | 인터페이스 `connect/disconnect/send/onEvent` | `DeviceTransport.ts:83-89` | ✅ | `kind` 읽기 전용 속성이 추가됨(🟦) |
| T2 | `send` 3 s 타임아웃 | `WebSerialTransport.ts:15,251-267` | ✅ | `webSerialTransport.test.ts` |
| T3 | 미지원 브라우저면 "Apply"에 안내 | `ConnectStep.tsx:44,52-54`, `useDevice.ts:29-30,65` | ✅ | 버튼 비활성 + "Chrome/Edge 데스크톱에서…" |
| T4 | 시간 초과 응답 고아(orphan) 처리 | `WebSerialTransport.ts:37-38,166-176,253-261` | 🟦 | 늦게 온 응답이 다음 명령에 섞이지 않도록 3 s 만료 크레딧. 설계 없음 |
| T5 | 재연결 · 단선 처리 | `WebSerialTransport.ts:113-118,189-198,265`, `useDevice.ts:89-95` | 🟦 | 연속 2회 타임아웃 시 연결 해제, 세션 중 `evt:boot`(재부팅)이면 대기 명령 거절 |
| T6 | `setConfig` 무응답 3 s → 재전송 1회 → 실패 + 재연결 버튼 (§8) | `useDevice.ts:43-52`, `DoneStep.tsx:40-48,75-81` | ✅ | |
| T7 | `NEXT_PUBLIC_DEFAULT_TRANSPORT=serial\|http` | `lib/transport/index.ts:9-13` | ⚠️ | `mock`은 되고 `http`는 조용히 WebSerial로 떨어짐 (G-13) |
| T8 | `MockTransport` | `MockTransport.ts`, `mockTransport.test.ts` | ✅ | 센서 이벤트 · `getSensors` · `mock` 명령 지원 |

### 2.5 §4.4 소유자 인증

| ID | 설계 항목 | 구현 위치 | 상태 | 비고 |
|----|-----------|-----------|:----:|------|
| U1 | 비밀번호 bcrypt 해시(`OWNER_PASSWORD_HASH`), 비교 후 쿠키 발급 | `api/auth/login/route.ts:11,29-36`, `lib/auth/password.ts:3-9` | ✅ | 비교 실패는 모두 401 |
| U2 | 쿠키 `lamp_owner`, 12 h, HttpOnly, SameSite=Lax, 서명 | `lib/auth/cookie.ts:1-10`, `session.ts:2,15-17` | ✅ | `Secure`는 프로덕션에서 추가(🟦). HMAC-SHA256, 상수 시간 비교 `:19-24` |
| U3 | `proxy.ts`가 `/apply`를 보호 | `proxy.ts:5-14` | ✅ | 검증 실패 시 쿠키 삭제 + `/login?next=/apply` |
| U4 | `proxy.ts`가 `/api/auth/logout`도 보호 | `proxy.ts:14` matcher `['/apply']` | ⚠️ | 설계서 §4.4는 두 경로 모두 보호, Plan 2 Task 6은 `['/apply']`만. 로그아웃은 멱등이라 실해는 없음. 코드를 맞추거나 설계를 고친다 (G-05) |
| U5 | 로그인 시도 IP별 분당 5회 (§9) | `login/route.ts:8,15-21` | ✅ | `authRoutes.test.ts:54` |
| U6 | 상단 바에서 연결 배지 옆 "소유자" 배지 | `TopBar.tsx:9-10`, `OwnerBadge.tsx:11-18` | ✅ | |
| U7 | 방문자 `/apply` → "실물 램프 전송은 소유자만 할 수 있어요" + 로그인 버튼 | `OwnerGate.tsx:6-22`, `login/page.tsx:8-12` | ✅ | 문구가 설계와 같음 |
| U8 | `next` 리다이렉트 가드 | `lib/auth/safeNext.ts:4-18`, `LoginForm.tsx:35` | 🟦 | 오픈 리다이렉트 방지. 설계 없음 |
| U9 | 세션 조회 · 로그아웃 · 미설정(503) 응답 | `api/auth/session/route.ts`, `logout/route.ts`, `login/route.ts:13` | 🟦 | `AUTH_COOKIE_SECRET` 32자 미만이면 비활성(`session.ts:40-43`) |

### 2.6 §5.1 화면 구조 · 저장 모델

| ID | 설계 항목 | 구현 위치 | 상태 | 비고 |
|----|-----------|-----------|:----:|------|
| R1 | 224 px 사이드바, 4항목(홈 · 대화창 · 설정 · 미리보기) | `Sidebar.tsx:6-11,46` (`w-56`) | ✅ | `/customize/*`는 설정으로 강조 `:13-16` |
| R2 | 상단 바 제목 "나의 현관" + 연결 배지 + 소유자 배지 | `TopBar.tsx`, 모든 `app/**/page.tsx`의 `AppShell title="나의 현관"` | ✅ | |
| R3 | 연결 배지 문구 "시뮬레이션 모드 · 기기 연결 안 됨" / "램프 연결됨" | `ConnectionBadge.tsx:8-13` | ✅ | |
| R4 | 태블릿 768 1열 + 하단 내비, 모바일 390 하단 탭, breakpoint 1024 / 600 | `Sidebar.tsx:58-65` (1024 미만 하단 탭) | ⚠️ | 600 px 구분은 `/apply` 안내(`ApplySteps.tsx:43`)에만 있음 |
| R5 | Bottom Sheet | 구현 없음 (`sheet` grep 0건) | ❌ | Figma 컴포넌트, 모바일 편집 UI. 현재 화면은 모두 풀페이지 (G-04) |
| R6 | `/` 홈: 미리보기(확대 버튼) + "챙길 물건" 카드 + 하단 AI 채팅 | `app/page.tsx:14-18`, `HomePreview.tsx:3-16`, `ItemsCard.tsx:8-29`, `ChatPanel.tsx:44-93` | ✅ | 확대 버튼은 `/simulate` 링크. 3D 캔버스는 ⏭️ Plan 3 (정적 플레이스홀더 허용) |
| R7 | 첫 방문 채팅 안내 문구 | `ChatPanel.tsx:12,62` | ✅ | 설계 문구와 동일 |
| R8 | `/chat` 2열: "설정 요청"(입력 · 추천받기 · 입력 예시 · 직접 설정하기) / "추천 설정"(안내 순서 · 움직임 · 재알림 · 이 설정 적용) | `ChatPanel.tsx:95-159`, `PlanCard.tsx:14-33` | ✅ | |
| R9 | `/chat` 추천 설정의 "미리보기" 링크 → `/simulate` | `PlanCard.tsx` 에 없음 | ⏭️ | `/simulate`가 Plan 3이므로 함께 추가 |
| R10 | `/customize` 허브 4카드 + "전체 설정 확인" | `SettingsHub.tsx:39-50,83-86` | ✅ | |
| R11 | `/customize/items`: 토글 · 이름 · 받침판 수정 · ↑↓ · 취소 / 저장 | `ItemsPanel.tsx:55-100,149`, `SaveBar.tsx:37-42` | ✅ | 버튼 문구 "저장하고 설정 메인화면으로"까지 일치 |
| R12 | `/customize/detail` 탭 4개 | `DetailTabs.tsx:10-15`, `AlertBehaviorTab.tsx`, `LightTab.tsx`, `SpeedRepeatTab.tsx`, `DirectionTab.tsx` | ✅ | `?tab=` 딥링크는 🟦 |
| R13 | `/customize/summary` 읽기 전용 + 수정 버튼 | `SettingsSummary.tsx:35-105` | ✅ | |
| R14 | `/simulate` 상황 테스트 · 프리셋 재생 | `app/simulate/page.tsx` 안내만 | ⏭️ | Plan 3 |
| R15 | `/apply` 5단계 (연결 → 인식 → 전송 → 완료 → 점검), 라우트 하나 | `ApplySteps.tsx:12-55`, `ConnectStep` `RecognizeStep` `SendStep` `DoneStep` `SensorCheckStep` | ✅ | 이미 연결돼 있으면 2단계에서 시작 `:18`, 단선 시 1단계 + 오류 `:23-29` |
| R16 | 전송 전 확인 | `SendStep.tsx:69-77` | ✅ | 저장하지 않은 변경은 전송되지 않는다고 경고 `:54-55` |
| R17 | `/login` 소유자 안내 + 비밀번호 | `app/login/page.tsx`, `LoginForm.tsx` | ✅ | 실패 문구 "비밀번호가 맞지 않아요" `:10` |
| V1 | store가 `draft` · `config` 분리, 둘 다 `localStorage` | `useLampStore.ts:12-14,69-74` | ✅ | |
| V2 | 저장 = draft → config, 취소 = config → draft | `useLampStore.ts:47-48`, `SaveBar.tsx:19-29` | ✅ | 저장 시 토스트 "저장했어요" |
| V3 | 미저장 이탈 시 "계속 수정 / 변경 버리기" | `AppShell.tsx:35-38,50-59`, `UnsavedChangesDialog.tsx:14-21` | ⚠️ | 사이드바 클릭만 가로챔. 브라우저 뒤로가기와 채팅 제안 수락은 우회 (G-10) |
| V4 | 채팅 "이 설정 적용" = 바로 저장 | `useLampStore.ts:57-61`, `useChat.ts:108-111` | ✅ | |
| V5 | 전송 성공 시 `appliedConfig` 기록, 다르면 "기기와 다름" | `useDevice.ts:140`, `ConnectionBadge.tsx:17-21` | ⚠️ | 새로고침하면 사라지고, 연결 해제 후에도 남음(`useDeviceStore.ts:35-44`). 표시 정확도 문제 (G-03에 포함) |
| V6 | 연결 전 센서 자리는 "연결 후 확인" | `SensorCheckStep.tsx:12`, `ItemsPanel.tsx:17` | ✅ | |
| V7 | 연결 해제 · 재연결 후 arm 상태 | `useDevice.ts:89-95,110-124`가 `armed`를 초기화하지 않음 | ❌ | Apply는 램프를 리셋(§4.2 d)하므로 토글이 ON으로 남으면 실제와 다르다 (G-03) |

### 2.7 §5.2 컴포넌트

| 설계 컴포넌트 | 구현 | 상태 | 비고 |
|---------------|------|:----:|------|
| `AppShell` `Sidebar` `TopBar` | `components/AppShell.tsx` `Sidebar.tsx` `TopBar.tsx` | ✅ | `ownerSlot` 기본값이 `OwnerBadge`(🟦) |
| `UnsavedChangesDialog` | `components/UnsavedChangesDialog.tsx` | ✅ | |
| `HomePreview` `ItemsCard` | `features/home/components/` | ✅ | 미리보기는 플레이스홀더 (Plan 3에서 `LampScene`으로 교체) |
| `ChatPanel` `MessageList` `PlanCard` | `features/chat/components/` | ✅ | `variant: 'full'\|'compact'`로 홈 · `/chat` 공용 |
| `SettingsHub` `SettingsSummary` | `features/customize/components/` | ✅ | `readOnly` prop은 🟦 (전송 단계에서 재사용) |
| `ItemsPanel` | `ItemsPanel.tsx` | ✅ | 드래그 없이 ↑↓ |
| `DetailTabs` + 4탭 | `DetailTabs.tsx` 외 4 | ✅ | 탭에 화살표 키 이동 없음 (G-11) |
| `SaveBar` `ConfigIssues` | `SaveBar.tsx` `ConfigIssues.tsx` | ✅ | 스키마 위반 시 저장 비활성 `SaveBar.tsx:40` |
| `LampScene` `LampModel` `ScenarioButtons` `TimelinePlayer` | 없음 | ⏭️ | Plan 3 |
| `OwnerGate` `LoginForm` | `features/auth/components/` | ✅ | |
| `ApplySteps` `DeviceConnection` `SensorCheck` `DeviceStatus` | `ApplySteps` `ConnectStep` `RecognizeStep` `SendStep` `DoneStep` `SensorCheckStep` `DeviceStatus` | 🟦 | 이름이 다름. `DeviceConnection` → `ConnectStep`/`RecognizeStep`, `SensorCheck` → `SensorCheckStep` |
| `ui/*` 프리미티브 (Figma 15종 대응) | `Button` `Toggle` `Badge` `Card` `Dialog` (+ `Segmented` `SliderField`) | ⚠️ | Text Field · Dropdown · Toast · Tabs · Bottom Sheet는 프리미티브 없이 인라인(`ItemsPanel.tsx:13` `INPUT` 문자열). Bottom Sheet는 R5 (G-15) |

### 2.8 §5.3 비주얼 · §5.4 언어

| ID | 설계 항목 | 구현 위치 | 상태 | 비고 |
|----|-----------|-----------|:----:|------|
| K1 | 색 토큰 9종 값 | `app/globals.css:4-12` | ✅ | `bg #F7F6F2` `surface #FFFFFF` `ink #252D2A` `muted #68726C` `line #DEE2DB` `accent #3E6455` `soft #E9EFE9` `warn #8C5E24` `error #A34439` 전부 일치 |
| K2 | Tailwind 4 `@theme`에 `--color-*`, 클래스로만 사용 | `globals.css:3-15`, `src` 전체 | ✅ | 하드코딩 hex 없음 (grep 확인) |
| K3 | Pretendard, `next/font`로 번들, CDN 금지 | `app/layout.tsx:6-10` | ✅ | `next/font/local` + `pretendard` 패키지(🟦) |
| K4 | 글꼴 크기 36 / 27 / 20 / 16 / 14 / 13 | `globals.css`에 크기 토큰 없음. `text-lg` 18, `text-2xl` 24, `text-xs` 12 사용 | ⚠️ | 36 · 16 · 14만 일치 (G-06) |
| K5 | 둥근 모서리 12 px, 터치 목표 44 px | `globals.css:14`, `min-h-[44px]` 전반 | ✅ | |
| K6 | 색만으로 상태를 구분하지 않음, `aria-live` | `Badge` 텍스트 병행, `role="status"` / `aria-live` 8곳 | ✅ | |
| K7 | `prefers-reduced-motion` 존중 (Figma 대응표 · Plan 부록 A) | `transition` 사용(`Toggle.tsx:18`, `Button.tsx:32`), `motion-reduce` 0건 | ❌ | 효과는 작지만 명시 요구 (G-07) |
| E1 | 한국어 UI · 채팅, `lang="ko"` | `layout.tsx:19`, 전 화면 카피 | ✅ | 사이드바 · 모달 · 배지 · 버튼 문구가 Figma 대응표와 일치 |
| E2 | OLED `oledLabel`은 ASCII | 스키마 regex + `ConfigIssues` + 입력 안내 "영문 10자" `ItemsPanel.tsx:117` | ✅ | |
| E3 | 영어 혼용 최소화 | `SensorCheckStep.tsx:111` 토글 라벨 "arm", `:28-30` 시연 단계 | ⚠️ | 개발 용어 노출 (G-12). 로고 부제 "PERSONAL DEPARTURE"는 Figma 그대로 |

### 2.9 §8 에러 처리 · §9 보안

| ID | 설계 항목 | 구현 위치 | 상태 | 비고 |
|----|-----------|-----------|:----:|------|
| X1 | AI 스키마 위반 → 1회 재시도 → 폴백 + "기본 설정으로 시작합니다" | `pipeline.ts:10-11,17-41` | ✅ | |
| X2 | 429 → "잠시 후 다시 시도해 주세요" + 직접 조절 안내 | `useChat.ts:14,79-81`, `ChatPanel.tsx:36-37` | ✅ | `retryAfterSec`가 일일 상한이면 "86400초"로 표시됨 (G-08) |
| X3 | 방문자 `/apply` → 안내 + 로그인 | M2 참조 | ✅ | 설정은 `localStorage`에 유지 |
| X4 | Web Serial 미지원 · 권한 거부 | `ConnectStep.tsx:27-31,52-54` | ✅ | 거부는 "연결에 실패했어요" 일반 문구 |
| X5 | NVS 저장 실패 문구 | `DoneStep.tsx:55` | ✅ | |
| X6 | NVS 손상 → DEFAULT + 로그 | `RecognizeStep.tsx:9` "없음 · 기본값으로 동작 중" | ✅ | 웹 표시만. 펌웨어는 구현됨(1차) |
| X7 | 서보 각도 클램프 | `DirectionTab.tsx` 슬라이더 0..180 | ✅ | 펌웨어 클램프는 ⏭️ Plan 4 |
| X8 | 펌웨어 파싱 실패 · 브라운아웃 | — | ⏭️ | Plan 4 / 하드웨어 |
| X9 | `/api/plan` 4xx 분류 | `useChat.ts:92-95` | ⚠️ | 429 · 502 외 4xx(예: 400)는 "네트워크 오류"로 표시 (G-08) |
| X10 | API 키 서버 전용 | 키를 읽는 코드 없음, `.env.example` 주석 처리 | ✅ | |
| X11 | 쿠키 HttpOnly · SameSite · 서명, 해시만 저장 | U2 참조 | ✅ | |
| X12 | IP 식별 | `lib/clientIp.ts:1-5` | ⚠️ | `X-Forwarded-For` 첫 값을 그대로 신뢰, 헤더가 없으면 모두 `'unknown'` 한 통에 합쳐짐 (G-09) |
| X13 | 서버는 사용자 데이터를 저장하지 않음 | 서버 저장 코드 없음 | ✅ | |

### 2.10 §10 테스트 계획

| ID | 설계 항목 | 상태 | 근거 / 비고 |
|----|-----------|:----:|-------------|
| Q1 | Unit: schema · engine | ✅ | schema 29, engine 67 통과 |
| Q2 | Contract: 벡터 13개를 TS 엔진과 펌웨어 native가 모두 통과 | ✅ | 벡터 JSON 13개(설계 "13개 이상" 충족), engine `vectors.test.ts` 14건, native 30건 통과 |
| Q3 | Integration: `/api/plan` → 검증 → store | ✅ | `planRoute.test.ts` 8건, `useChat.test.ts`, `planPipeline.test.ts` |
| Q4 | Integration: rate limit 429, `/apply` 보호 | ✅ | `planRoute.test.ts:117`, `rateLimit.test.ts`, `proxy.test.ts:16-33`, `authRoutes.test.ts:54` |
| Q5 | 공개 모드 종단: 방문자 차단 · 429 · 소유자 로그인 후 전송 성공 | ⚠️ | 조각별 검증만 있고 한 흐름 테스트는 없음. 전송은 `applySteps.test.tsx`가 `MockTransport`로 확인 |
| Q6 | web 178건: 전송 · 저장 · 셸 · 인증 | ✅ | 23 파일. `customize.test.tsx:246` `setServo` 디바운스 포함 |
| Q7 | HIL · E2E · 리허설 | ⏭️ | HIL은 Plan 4. E2E는 Stretch. 리허설 문서는 G-02 |
| Q8 | §10 핵심 케이스 체크박스 현재 상태 | 🟦 | `PARTIAL_PICKUP_DURING_ALERT` · 선점 자세 연속 항목이 구현됐는데 `design.md:582-583`는 `[ ]` 그대로 |

### 2.11 §11 레이어 · §12 컨벤션 · §13 구현 순서

| ID | 설계 항목 | 상태 | 근거 / 비고 |
|----|-----------|:----:|-------------|
| L1 | Infrastructure(`lib/*`, `proxy.ts`, `api/*`)에 React · `next/navigation` 없음 | ✅ | `grep "from 'react'\|next/navigation\|use client"` → `src/lib`, `proxy.ts`, `src/app/api` 0건 |
| L2 | Domain은 React · DOM · Node API 미사용, ESLint로 강제 | ✅ | `pnpm lint` 통과 |
| L3 | Application(`store`, `features/*/hooks`)이 Presentation을 import하지 않음 | ✅ | `src/store`가 `@/features` · `@/components`를 import하지 않음. `store`가 `@/lib/transport`에서 가져오는 것은 타입뿐 |
| L4 | 레이어 표에 없는 파일 | 🟦 | `lib/plan/pipeline.ts` `lib/clientIp.ts`, 그리고 UI 카피를 담은 `lib/labels.ts`(Presentation 성격) |
| C1 | 시간 `Ms` 접미사 | ✅ | `SESSION_TTL_MS` `BOOT_WAIT_MS` `SEND_TIMEOUT_MS` `PREVIEW_DEBOUNCE_MS` |
| C2 | Conventional Commits | ✅ | `git log` 전부 해당 |
| C3 | 환경변수 | ✅ | `.env.example`에 `OWNER_PASSWORD_HASH` `AUTH_COOKIE_SECRET` `PLAN_DAILY_CAP` `NEXT_PUBLIC_DEFAULT_TRANSPORT`. `LLM_PROVIDER`와 `tools/hash-password.ts`는 설계에 없음(🟦) |
| C4 | Prettier를 `check.sh` · CI에서 강제 (`design.md:627`) | ❌ | `tools/check.sh` · CI에 `prettier --check` 없음(1차 K4 잔존). `app/layout.tsx:1-3` 큰따옴표, `AppShell.tsx:35` `navigate =(href` (G-01) |
| N1 | §13 4번 상태 | 🟦 | Plan 2가 병합됐는데(`5b7abc8`) `[~]`로 남음. 5번은 `[x]`로 일치 |

---

## 3. 코드 품질 · 보안 메모

- 전송 계층이 견고하다. 직렬 큐, 고아 응답 만료, 부팅 중 재시작, 연속 타임아웃 단선, 쓰기 중단 처리까지 있고 대응하는 테스트가 있다. 설계서에 없던 방어가 많아 6절로 돌린다.
- 인증은 Web Crypto만 써서 프록시와 라우트가 같은 코드를 공유한다(`session.ts:1`). 서명 형식 정규식 검증, 만료 검사, 상수 시간 비교가 있다.
- `useDevice`는 모듈 수준 `sessionCounter`(`useDevice.ts:21`)로 오래된 비동기 완료를 걸러낸다. 설계에는 없다(6절).
- `useLampStore`의 `merge`가 `localStorage` 값을 zod로 재검증해 손상된 값이 `/api/plan`을 깨뜨리지 않게 한다(`:83-95`). 좋은 방어다.
- 주의: 채팅 제안 수락(`useLampStore.ts:60`)은 저장하지 않은 `draft`를 말없이 덮어쓴다(G-10).

---

## 4. 클린 아키텍처 · 컨벤션 요약

| 검사 | 결과 |
|------|------|
| Infrastructure에 React 없음 | 통과 (L1) |
| Domain 순수성 | 통과 (lint) |
| 레이어 방향 | 통과. `components/AppShell`이 `features/auth`를 import하지만 둘 다 Presentation |
| 이름 규칙 | 통과. 컴포넌트 PascalCase, 훅 `useXxx` |
| 포맷 | 미강제 (C4) |
| 환경변수 | 통과. 단 `.env.example`의 `NEXT_PUBLIC_DEFAULT_TRANSPORT` 주석 "http는 Stretch"와 달리 동작이 조용히 폴백 (G-13) |

---

## 5. 일치율 요약

### 5.1 계산식

```
점수 = (✅ + 0.5 × ⚠️) / (✅ + ⚠️ + ❌)        ← ⏭️ · 🟦 는 분모에서 제외
Web(Plan 2 범위) = Σ (절 가중치 × 절 점수)
Foundation       = (✅ + 0.5×⚠️) / 110          ← 1차와 같은 분모(Foundation 항목)
Overall          = (Foundation 점수합 + Web 점수합) / (110 + Web 채점 항목 + 전체 ⏭️)
```

### 5.2 Web (Plan 2 범위) 절별 점수

| 절 | 가중치 | ✅ | ⚠️ | ❌ | ⏭️ | 🟦 | 절 점수 | 기여 |
|----|:----:|:--:|:--:|:--:|:--:|:--:|:------:|:----:|
| §1.3 접근 모드 (2.1) | 5 | 6 | 0 | 0 | 1 | 0 | 100.0 % | 5.00 |
| §4.1 `/api/plan` (2.3) | 12 | 11 | 0 | 0 | 1 | 0 | 100.0 % | 12.00 |
| §4.2 · §4.3 프로토콜 · 전송 (2.4) | 17 | 14 | 1 | 0 | 1 | 2 | 96.7 % | 16.43 |
| §4.4 소유자 인증 (2.5) | 12 | 6 | 1 | 0 | 0 | 2 | 92.9 % | 11.14 |
| §5.1 화면 구조 · 저장 모델 (2.6) | 18 | 17 | 3 | 2 | 2 | 0 | 84.1 % | 15.14 |
| §5.2 컴포넌트 (2.7) | 10 | 9 | 1 | 0 | 1 | 1 | 95.0 % | 9.50 |
| §5.3 · §5.4 비주얼 · 언어 (2.8) | 7 | 7 | 2 | 1 | 0 | 0 | 80.0 % | 5.60 |
| §8 · §9 에러 · 보안 (2.9) | 10 | 10 | 2 | 0 | 1 | 0 | 91.7 % | 9.17 |
| §10 테스트 (2.10) | 4 | 5 | 1 | 0 | 1 | 1 | 91.7 % | 3.67 |
| §11 · §12 · §13 (2.11) | 5 | 6 | 0 | 1 | 0 | 2 | 85.7 % | 4.29 |
| **합계** | **100** | **91** | **11** | **4** | **8** | **8** | | **91.9 → 92 %** |

### 5.3 요약

```
┌──────────────────────────────────────────────────────────────┐
│  Web (Plan 2 범위)  채점 항목 106 = ✅91 · ⚠️11 · ❌4         │
│    가중 평균                       91.9 % → 92 %              │
│    비가중 (91 + 5.5) / 106         91.0 %                     │
│    엄격 (⚠️ = 0)  91 / 106         85.8 %                     │
│  Foundation        (103 + 3.5) / 110 = 96.8 % → 97 %          │
│  전체              (106.5 + 96.5) / 244 = 83.2 % → 83 %       │
│    분모 244 = Foundation 110 + Web 채점 106                    │
│              + ⏭️ 28 (Plan 3 · 4 이월 20 + Web 표 8)           │
│    엄격 (⚠️ = 0)  (103 + 91) / 244 = 79.5 %                   │
└──────────────────────────────────────────────────────────────┘
```

| 지표 | 1차 (2026-11-10) | 2차 (2026-11-20) |
|------|:---:|:---:|
| 전체 | 68 % | **83 %** |
| Web (Plan 2 범위) | (해당 없음, web-app은 ⏭️ 18건) | **92 %** |
| Foundation | 92 % | **97 %** |
| 진짜 gap | 3건 (S8 · U15 · T4) | 15건 (중 3 · 하 12), 이 중 1차에서 이월 3건 (G-01 · G-02 · G-14) |

진짜 gap 수가 늘어난 것은 채점 범위가 Plan 2 전체로 넓어졌기 때문이다. 중 3건 외에는 모두 하 심각도다. ⚠️ 11건과 ❌ 4건은 G-01, G-03, G-04, G-05, G-06, G-07, G-08, G-09, G-10, G-11, G-12, G-13, G-15로 매핑된다(G-02 · G-14는 표 밖 항목).

판정
- **Plan 2 범위(Web)**: 92 %로 기준(90 %)을 넘는다. 설계의 핵심 요구(접근 모드, API 계약, 인증, 전송 타임아웃과 재전송, 5단계 적용 흐름, 저장 모델, 토큰)가 모두 구현됐고 ❌ 4건은 모두 비핵심(포맷 강제, 모션 접근성, Bottom Sheet, arm 초기화)이다.
- **Foundation**: 1차 92 %에서 상승. 🔴 2건(S8, C17)이 D3 · D4로 해소돼 Plan 4가 이식할 엔진 규칙이 안정됐다.
- **전체**: ⏭️(Plan 3 시뮬레이션, Plan 4 펌웨어)가 분모에 들어가므로 Web보다 낮다. 낮은 원인은 대부분 의도적 연기다.

---

## 6. 설계서 갱신 필요 (🟦, 구현이 맞고 설계에 없는 것)

설계서 0.5에서 아래를 반영한다. 코드 변경은 필요 없다.

| # | 위치 | 갱신 내용 | 근거 |
|---|------|-----------|------|
| 1 | §4.4 | `next` 리다이렉트는 `safeNext`로 같은 출처 상대 경로만 허용 (`//`, `/\`, 인코딩된 슬래시 거부), 기본 `/apply` | `lib/auth/safeNext.ts:4-18` |
| 2 | §4.4 | 세션 조회 `GET /api/auth/session`, 로그인 503 `auth_not_configured`(해시 · 비밀 누락), `AUTH_COOKIE_SECRET` 32자 이상, 프로덕션 `Secure` 쿠키 | `session/route.ts`, `login/route.ts:13`, `session.ts:3,40-43`, `cookie.ts:7` |
| 3 | §4.4 | 로그아웃은 인증 없이 호출 가능한 멱등 동작이므로 프록시 보호 대상이 아님 (또는 G-05로 코드를 맞춤) | `proxy.ts:14`, `logout/route.ts` |
| 4 | §4.3 | 전송 계층 보강: 직렬 큐, 시간 초과 응답 크레딧(만료 3 s), 세션 중 `evt:boot` 시 대기 명령 거절, 연속 2회 타임아웃 시 단선, `DeviceError` 코드(`unsupported` `disconnected` `timeout` `protocol`), `kind: 'serial'\|'mock'` | `WebSerialTransport.ts:37-40,189-198,265`, `DeviceTransport.ts:70-89` |
| 5 | §4.3 · §5.1 | `useDevice`의 세션 번호(`sessionCounter`): 연결 · 해제 · 단선마다 증가해 오래된 비동기 완료가 새 흐름을 진행시키지 못하게 함 | `useDevice.ts:20-22,34,71,90,113`, `SendStep.tsx:31-34` |
| 6 | §4.1 · §9 | 429 본문 `{error:'rate_limited', retryAfterSec}` + `Retry-After`, 502 본문 `{error:'provider_failed', config, assistantMessage}`, 400 본문 `{error:'invalid request', issues}` | `route.ts:10-13,28-44` |
| 7 | §9 | 로그인 일일 상한 1000(IP), 요청 카운터는 인스턴스별(배포 시 외부 저장소 필요) | `login/route.ts:8`, `rateLimit.ts:1` |
| 8 | §5.1 | `AppShell`은 `ownerSlot`이 없으면 `OwnerBadge`를 기본으로 단다. 저장하지 않은 변경이 있으면 탭 닫기에 `beforeunload` 경고 | `AppShell.tsx:25-33,44` |
| 9 | §5.1 · §5.2 | `/customize/detail?tab=alert\|light\|speed\|direction` 딥링크, `SettingsSummary readOnly`(전송 단계에서 재사용), 홈 · `/chat` 공용 `ChatPanel variant` | `DetailTabs.tsx:19-26`, `SettingsSummary.tsx:35`, `SendStep.tsx:77` |
| 10 | §5.1 | 저장 모델 구현 세부: persist 키 `lamp-config-v1`, `version: 2` 마이그레이션(v1 `{config}` → `{config, draft}`), `merge`에서 zod 재검증 후 실패 시 `DEFAULT_CONFIG`, `skipHydration` + `StoreHydrator`(SSR 일치) | `useLampStore.ts:65-95`, `StoreHydrator.tsx` |
| 11 | §5.1 | 알림 동작 토글 ON은 해당 상황의 기본 모션으로 복원, 동작 테스트에서 `motion:'none'`이면 기본 모션으로 대체 | `AlertBehaviorTab.tsx:20-27`, `useDevice.ts:182-185` |
| 12 | §5.3 | Pretendard는 `pretendard` 패키지의 variable woff2를 `next/font/local`로 번들 | `layout.tsx:6-10`, `package.json` |
| 13 | §11 | 레이어 표에 `lib/plan/pipeline.ts`(검증 파이프라인), `lib/clientIp.ts`, `lib/labels.ts` 추가 | 2.11 L4 |
| 14 | §12 | `LLM_PROVIDER=stub` 환경변수, `NEXT_PUBLIC_DEFAULT_TRANSPORT=mock` 값, `tools/hash-password.ts` | `lib/llm/index.ts:8`, `transport/index.ts:12`, `.env.example` |
| 15 | §10 · §13 · 헤더 | §10 핵심 케이스 체크박스(`PARTIAL_PICKUP` · 선점 자세 연속은 완료), §13 4번 Plan 2 부분을 `[x]`로, 버전 이력 표에서 0.4가 0.3보다 위에 있는 순서 정정 | `design.md:582-583,636,651-652` |
| 16 | §4.2 | 웹이 `getSensors`를 1 s 간격으로 폴링하고 `evt:sensors`와 병행 수신한다는 점, 현 펌웨어의 `unknown cmd`는 점검 화면이 조용히 무시한다는 점을 Plan 4 인계로 기록 | `SensorCheckStep.tsx:43-56` |

---

## 7. 진짜 gap 목록 (연기 · 수용 · 설계 갱신이 아닌 것)

총 15건: 중 3, 하 12 (상 0). 1차의 S8 · C17 · K4(일부) · U15 · T4 중 S8 · C17은 해소, K4 · U15 · T4는 잔존.

| ID | 심각도 | 파일 | 내용 | 제안 수정 |
|----|:------:|------|------|-----------|
| G-01 | 중 | `tools/check.sh`, `.github/workflows/ci.yml`, `app/layout.tsx:1-3`, `components/AppShell.tsx:35` | 설계 §12 "Prettier를 check.sh와 CI에서 강제"가 미이행(1차 K4). 포맷 위반이 실제로 남음 | `prettier --check`를 `lint` 뒤에 추가하고 `prettier --write`로 정리 |
| G-02 | 중 | `docs/04-report/rehearsal.md` (없음) | §5.5 시연 동선 체크리스트와 리허설 10회 기록 문서 없음(1차 U15 · T4 잔존). UI에는 `SensorCheckStep.tsx:26-31`에 단계 문구만 있음 | 트랙 D가 W4 리허설 전에 작성. UI 문구는 문서를 링크 |
| G-03 | 중 | `features/apply/hooks/useDevice.ts:89-95,110-124`, `store/useDeviceStore.ts:35-44` | 연결 해제 · 단선 · 재연결 시 `armed`와 `appliedConfig`를 초기화하지 않음. Apply(포트 열기)는 램프를 리셋하므로 토글 ON · "기기와 다름" 표시가 실제와 어긋날 수 있음(시연 동선 4번 직전 위험) | 해제 경로에서 `setArmed(false)`, 새 연결 직후 `appliedConfig`를 `getConfig` 결과로 검증하거나 null로 초기화 |
| G-04 | 하 | `components/Sidebar.tsx:58-65`, (없음) | Bottom Sheet 컴포넌트 없음, 600 px breakpoint 구분 없음, 태블릿 768 전용 레이아웃 없음 | `Dialog`를 기반으로 `BottomSheet` 추가, 모바일 편집 화면에서 사용. Codex UI 워커(부록 A) 범위로 인계 |
| G-05 | 하 | `src/proxy.ts:14` | 설계 §4.4는 `/api/auth/logout`도 프록시로 보호한다고 하나 matcher는 `['/apply']`만 | 로그아웃은 멱등이라 설계서를 고치는 쪽을 권장(6절 3번). 코드를 맞춘다면 matcher에 `/api/auth/logout` 추가 |
| G-06 | 하 | `app/globals.css:3-15` | 글꼴 크기 36/27/20/16/14/13 토큰이 없어 `text-lg`(18), `text-2xl`(24), `text-xs`(12)가 쓰임 | `@theme`에 `--text-*` 6개를 정의하고 클래스를 맞춤 |
| G-07 | 하 | `components/ui/Toggle.tsx:18-21`, `Button.tsx:32` | `prefers-reduced-motion` 미존중 | Tailwind `motion-reduce:transition-none` 추가 |
| G-08 | 하 | `features/chat/hooks/useChat.ts:79-95`, `ChatPanel.tsx:36-37` | 400 등 기타 4xx가 "네트워크 오류"로 표시됨. 일일 상한 429의 `retryAfterSec`가 "86400초"로 표시됨 | 4xx를 별도 오류로 분류하고 60 s 넘으면 분 · 시간 단위로 표기 |
| G-09 | 하 | `lib/clientIp.ts:1-5` | `X-Forwarded-For` 첫 값을 무조건 신뢰(직접 노출 시 위조로 한도 우회), 헤더 없으면 `'unknown'` 한 버킷 공유 | 배포처(Q5)가 정해지면 신뢰 프록시 헤더만 사용. 로컬 개발은 현행 유지 |
| G-10 | 하 | `components/AppShell.tsx:35-38`, `store/useLampStore.ts:57-61` | 미저장 이탈 확인이 사이드바 클릭에만 적용(뒤로가기 우회), 채팅 제안 수락이 `draft`를 말없이 덮어씀 | `popstate` 가드는 Next 제약이 있으니 최소한 제안 수락 시 `isDirty`면 확인창을 띄움 |
| G-11 | 하 | `features/customize/components/DetailTabs.tsx:33-52`, `components/ui/Dialog.tsx:6-8` | 탭에 화살표 키 이동 · roving tabindex 없음, Dialog 주석은 "바깥 닫기"인데 backdrop 클릭 닫기 없음 | 탭 키보드 핸들러와 backdrop 클릭 처리 추가 (접근성 핸드오프 11) |
| G-12 | 하 | `features/apply/components/SensorCheckStep.tsx:28-30,111` | 한국어 UI에 "arm" 토글 라벨 · 개발 용어 노출 | "시연 준비 (센서 반응 켜기)" 등 한국어로 교체. `aria-label`도 동일 |
| G-13 | 하 | `lib/transport/index.ts:12`, `.env.example` | `NEXT_PUBLIC_DEFAULT_TRANSPORT=http`가 조용히 WebSerial로 동작 | 알 수 없는 값은 `console.warn` 또는 오류. Stretch 전까지 `http` 문서화 |
| G-14 | 하 | `hardware/wiring.md:12` | PIR 리피트 트리거(H) 점퍼 위치 미기재(1차 S6 잔존, 트랙 C) | 배선 문서에 H 위치 추가 |
| G-15 | 하 | `features/customize/components/ItemsPanel.tsx:13` 외 | Text Field · Dropdown · Toast가 공용 프리미티브 없이 인라인 중복 (`INPUT` 문자열 복제) | `ui/TextField`, `ui/Select`, `ui/Toast`로 추출. Codex UI 워커 범위 |

---

## 8. 권장 다음 단계

### 8.1 `/pdca iterate` 필요 여부

- Plan 2 범위(Web) 일치율이 **92 %**로 기준 90 %를 넘으므로 **`/pdca iterate`는 필수가 아니다**.
- 중 3건(G-01 포맷 강제, G-03 armed 초기화, G-02 문서)은 코드 20줄 안팎이거나 문서 작업이라 iterate 한 번 또는 Plan 3 첫 커밋에 흡수 가능하다. 🟦 16건은 설계서 0.5 갱신 한 번으로 정리된다.
- 이후 `/pdca report`로 Plan 2(`web-app`) 완료 보고서를 쓸 수 있다.

### 8.2 Plan 3 (시뮬레이션, 트랙 B) 인계

- `/simulate`: `LampScene` · `LampModel` · `ScenarioButtons` · `TimelinePlayer`(상황 테스트 6개 + 프리셋 재생, 일시정지 · 확대 · 회전), 설정 수정 / 저장 버튼. 이벤트 주입은 `buildTimeline` 재실행 방식.
- `HomePreview`(`features/home/components/HomePreview.tsx`)를 `LampScene`으로 교체. 홈 확대 버튼은 이미 `/simulate`로 링크됨.
- `PlanCard`에 "미리보기" 링크 추가(R9), `OwnerGate`의 "미리보기로"는 이미 `/simulate`로 연결됨.
- 시뮬레이션 조명은 LED 밝기에 연동, remaining 물건만 받침판 위에 렌더(§3.0).

### 8.3 Plan 4 (펌웨어, 트랙 C) 인계

- 프로토콜 추가분 구현: `getSensors`(null 규칙 포함), `evt:sensors`(디바운스 후 변경 시), `test` `arm` `setServo` `mock` `mode`. 웹은 이미 이 계약을 쓰며 `MockTransport`(`MockTransport.ts:74-95`)가 기준 구현이다.
- 웹의 동작 가정: `getSensors`를 1 s 폴링하므로 응답이 20 ms 틱을 막지 않아야 함, 모르는 명령은 `{"ok":false,"cmd":"<cmd>","error":"unknown cmd"}`로 답할 것(웹이 `cmd`로 응답을 매칭함, `WebSerialTransport.ts:165-178`), 포트를 열면 DTR로 리셋되므로 `armed` 기본값은 false (G-03과 연동).
- 엔진 D3 · D4는 이미 벡터로 고정됨. 펌웨어 `MotionPlayer`는 `buildMotion(from: Pose)` 규칙을 그대로 이식하고, mock 모드의 `evt:keyframe`으로 벡터 13개와 비교(`tools/hil-check.ts`).
- 트랙 C 문서: G-14(PIR H 점퍼).

### 8.4 그 외

- 트랙 D: G-02(리허설 문서), Codex UI 워커 브리프에 G-04 · G-06 · G-07 · G-11 · G-15를 포함.
- 배포(Q5) 결정 시 G-09와 rate limit 외부 저장소(인스턴스별 카운터 한계)를 함께 처리.

---

## Version History

| 버전 | 날짜 | 변경 | 작성자 |
|------|------|------|--------|
| 1.0 | 2026-11-10 | 1차 분석 (Foundation, 설계서 0.2, 전체 68 % / Foundation 92 %) | gap-detector |
| 2.0 | 2026-11-20 | 2차 분석 (Plan 2 web-app, 설계서 0.4, `master` 5b7abc8). 1차 S8 · C17 해소 확인, 진짜 gap 15건 | gap-detector |
