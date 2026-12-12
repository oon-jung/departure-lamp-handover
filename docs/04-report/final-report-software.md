# 출발 도우미 램프 — 최종 보고서 소프트웨어 부분

> 팀 전류애. 2026-12-10 기준 저장소(`master` dda9240) 내용을 정리한 초안. 펌웨어의 센서·동작 부분은 아직 구현 전이므로 §6에 현재 상태를 그대로 적었다.

## 1. 소프트웨어 구성

| 구성 요소 | 역할 | 언어·실행 환경 |
|-----------|------|----------------|
| 웹 앱 | 자연어 대화로 설정 생성, 설정 편집, 3D 미리보기, 램프 전송 | TypeScript, Next.js 16 (App Router), 브라우저 |
| 설정 스키마 패키지 | 램프 설정(LampConfig)의 단일 정의, 검증 규칙, 기본값, 시나리오 프리셋, 테스트 벡터 | TypeScript (zod) |
| 동작 엔진 패키지 | 상태 머신, 시선·모션·LED 계산, 키프레임 타임라인 생성 | 순수 TypeScript (브라우저 의존 없음) |
| 펌웨어 | 설정 저장(NVS), 시리얼 프로토콜, 20 ms 제어 루프 | C++17, Arduino 프레임워크, ESP32 |
| 배포 | 공개 웹 https://departure-lamp.vercel.app | Vercel |

설계 원칙은 "계약 우선"이다. 설정 구조와 동작 규칙을 TypeScript 스키마 한 곳에 정의하고, 웹·시뮬레이션·펌웨어가 모두 같은 정의를 따른다. 시뮬레이션과 펌웨어가 같은 입력에 같은 출력을 내는지는 공유 테스트 벡터 13개로 검증한다.

## 2. 개발 환경 및 사용 라이브러리

### 2.1 웹·시뮬레이션

| 항목 | 내용 |
|------|------|
| 런타임 | Node.js 24, pnpm 10 (모노레포 워크스페이스) |
| 프레임워크 | Next.js 16.4, React 19.3, Tailwind CSS 4 |
| 상태 관리 | Zustand 5 (설정은 브라우저 localStorage에 저장) |
| 스키마 검증 | zod 3 |
| 3D | three.js 0.187, React Three Fiber 9, drei 10 |
| 3D 모델 | Blender 5.3에서 glTF(.glb)로 내보낸 램프 모델 |
| AI | Gemini(배포), Codex CLI(개발), Claude SDK, Ollama 중 환경변수로 선택 |
| 인증 | bcryptjs (소유자 비밀번호 해시), 서명 쿠키 |
| 테스트·품질 | Vitest 2, ESLint 9, Prettier 3, TypeScript strict |

### 2.2 펌웨어

| 항목 | 내용 |
|------|------|
| 보드·툴체인 | ESP32 DevKit, PlatformIO, espressif32 8.0.0, Arduino 프레임워크 |
| ArduinoJson 7.4.3 | 설정 JSON 파싱·직렬화 |
| ESP32Servo 3.2.1 | PAN·TILT 서보 PWM |
| Adafruit SSD1306 2.5.17 + GFX 1.13.0 | OLED 표시 |
| FastLED 3.10.9 | LED 링 제어 |
| Unity (PlatformIO native) | PC에서 펌웨어 설정 코드 단위 테스트 |

라이브러리는 모두 정확한 버전으로 고정했다.

## 3. 전체 제어 로직

### 3.1 데이터 흐름

```
사용자 자연어 ──▶ 웹 /api/plan ──▶ AI 제안(JSON) ──▶ 스키마 검증 ──▶ LampConfig
                                                                     │
                      ┌──────────────────────────────────────────────┤
                      ▼                                              ▼
              3D 시뮬레이션(동작 엔진)                 Web Serial(NDJSON) ──▶ ESP32 (NVS 저장)
                                                                     │
                                       PIR·받침판 스위치·리드 스위치 ──▶ 상태 머신 ──▶ 서보·LED·OLED
```

### 3.2 물리 의미

받침판 위에 남아 있는 물건이 "두고 가는 물건"이다.

- 스위치 눌림 = 물건이 자리에 있음 = 아직 안 챙김 (`remaining`)
- 스위치 풀림 = 자리가 비었음 = 챙겼음 (`taken`)

### 3.3 설정(LampConfig) 구조

| 항목 | 내용 | 범위 |
|------|------|------|
| items | 물건 최대 3개: 종류(지갑·열쇠·우산·이어폰·직접 입력), 한국어 이름(12자), OLED 영문 라벨(ASCII 10자), 받침판 번호 0~2 | 받침판 번호 중복 불가 |
| behaviors | 상황별 동작 3종: 물건 누락(missingItem), 모두 챙김(allReady), 문 열림 경고(doorWarning) | |
| ─ motion | pointing(가리키기), nodding(끄덕), shaking(흔들기), none | |
| ─ intensity | low / medium / high (진폭·속도·LED 배율) | |
| ─ repeat, durationMs | 반복 횟수 1~5, 동작 길이 500~10000 ms | 20 ms 단위 |
| ─ led | 밝기 0~100, 패턴 steady / pulse / blink | |
| ─ showReasonOnOled | OLED에 누락 물건 표시 여부 | |
| timing | checkDelayMs(0~3000), repeatIntervalMs(1000~120000), presenceTimeoutMs(1000~300000), pirCooldownMs(0~60000) | 20 ms 단위 |
| idle | 대기 LED 밝기 0~100 | |
| calibration | 서보 각도: pan rest·user·받침판 3곳, tilt rest·down | 0~180° |

기본값: 물건 지갑·열쇠·우산, 누락 시 pointing(medium, 2회, 5 s, LED 80 pulse), 모두 챙김 시 nodding(2회, 2.5 s, LED 60 steady), 문 열림 시 shaking(high, 3회, 4 s, LED 100 blink), 확인 지연 200 ms, 재알림 15 s, 부재 판정 20 s, PIR 쿨다운 3 s, pan 받침판 각도 50·90·130°, tilt rest 90°·down 110°.

### 3.4 상태 머신

다섯 상태로 동작한다. 모든 접점 입력은 30 ms 디바운스 후 20 ms 틱마다 평가한다.

```
IDLE ──PIR 상승(쿨다운 밖)──▶ CHECKING ──checkDelayMs 후──▶ 남은 물건 0: ALL_READY ──동작 1회──▶ IDLE
                                              └──▶ 남은 물건 ≥1: MISSING ──presenceTimeoutMs 무감지──▶ IDLE
어느 상태든 문 열림 + 남은 물건 ≥1 ──▶ DOOR_WARNING ──동작 1회──▶ IDLE
```

### 3.5 동작 생성 규칙

모든 알림 동작은 같은 뼈대를 따른다.

1. **시선 이동 400 ms**: 현재 자세에서 목표 자세로 ease-in-out 이동. 누락·문 열림은 1순위 남은 물건의 받침판 각도 + tilt down, 모두 챙김은 사용자 방향 + tilt rest.
2. **본 동작 durationMs**: pointing은 목표를 응시하며 1 s 간격으로 tilt 8° 두드림, nodding은 20° 끄덕 600 ms 주기, shaking은 좌우 25° 흔들기 500 ms 주기. 반복은 완전한 사이클 단위로만 재생하고 남는 시간은 응시 유지.
3. **복귀 400 ms**: rest 자세와 대기 LED 밝기로 ease-in-out 복귀.

LED는 동작 시작과 동시에 바뀐다. steady는 고정, pulse는 1.2 s 주기 코사인(최소 20 %), blink는 300 ms on/off(high는 150 ms). OLED는 누락 시 "Missing:" 아래에 남은 물건 영문 라벨을 줄마다, 모두 챙김 시 "All set!"을 표시하고 IDLE에서 지운다. 강도 배율은 low 0.6/0.8/0.7, medium 1.0, high 1.4/1.3/1.0(진폭/속도/LED).

엔진 출력은 20 ms 간격의 키프레임 `{tMs, pan, tilt, led, oledText}`이며 웹 3D 미리보기와 펌웨어가 같은 값을 재생한다.

## 4. 상태별 작동 조건

| 상태 | 진입 조건 | 하는 일 | 이탈 조건 |
|------|-----------|---------|-----------|
| IDLE | 부팅, 또는 다른 상태 종료 | rest 자세, 대기 LED, OLED 빈 화면 | PIR 상승 에지(마지막 IDLE 진입 후 pirCooldownMs 경과 시에만) |
| CHECKING | IDLE에서 PIR 감지 | checkDelayMs 동안 받침판 스위치 안정 대기 | 남은 물건 0개면 ALL_READY, 1개 이상이면 MISSING |
| ALL_READY | 남은 물건 0개 | allReady 동작 1회(기본 사용자 방향 끄덕) | 동작 길이(400 + durationMs + 400 ms) 경과 → IDLE. 재알림 없음 |
| MISSING | 남은 물건 1개 이상 | missingItem 동작(1순위 물건 응시), OLED 누락 목록 유지 | 마지막 PIR 감지 후 presenceTimeoutMs 경과 → IDLE(재생 중 동작은 끊고 400 ms 안에 rest). 남은 물건 0 → ALL_READY |
| MISSING(재알림) | 마지막 알림 시작 후 max(repeatIntervalMs, 동작 길이) 경과, 사람 계속 감지 | 다음 순위 물건으로 응시 대상 순환하며 재알림 | 위와 같음 |
| DOOR_WARNING | 리드 스위치 열림 상승 에지 + 남은 물건 1개 이상 (IDLE 포함 어느 상태든 선점) | doorWarning 동작 1회(기본 흔들기 + 점멸) | 동작 길이 경과 → IDLE. 문이 닫혀도 1회는 끝까지 재생 |

알림 중 스위치 변화 처리:

- 응시 중인 물건을 집으면 그 시점을 새 알림 시작으로 삼아 다음 1순위 물건을 향해 동작을 처음부터 다시 재생한다(현재 자세에서 이어서 이동, 재알림 타이머 리셋).
- 응시 대상이 아닌 물건을 집으면 OLED 목록만 갱신하고 동작은 계속한다.
- 물건을 다시 내려놓으면 목록에 추가만 하고 상태는 바뀌지 않는다.
- 남은 물건이 0이 되면 즉시 ALL_READY로 넘어간다.
- disarm(`arm:false`) 중에는 센서를 읽되 상태 전이를 멈춘다(시연 시 조작자가 PIR 범위 안에 있을 때).

## 5. 예외 상황 처리

### 5.1 웹·AI

| 상황 | 처리 |
|------|------|
| AI 출력이 스키마를 위반 | 위반 내용을 피드백으로 붙여 1회 재요청. 다시 실패하면 설정은 바꾸지 않고 "다시 시도해 주세요" 안내 |
| AI 공급자 오류·시간 초과 | 502 응답, 기존 설정 유지, 사용자에게 재시도 안내. 서버 로그에는 오류 종류만 남기고 키·본문은 기록하지 않음 |
| 공개 API 과다 호출 | IP별 분당·일별 상한 + 서버 전체 일일 상한(PLAN_DAILY_CAP). 초과 시 429와 재시도 가능 시각. 방문자는 설정 화면에서 직접 조절 가능 |
| 잘못된 요청 본문 | 400. 배포 환경에서는 필드 경로만 노출 |
| 방문자가 전송 화면(/apply) 진입 | 소유자 로그인 페이지로 리다이렉트. 설정은 브라우저에 남아 있음 |
| Web Serial 미지원 브라우저 | 전송 버튼 비활성 + Chrome/Edge 데스크톱 안내 |
| 3D 모델(glb) 로드 실패 | 단순 도형으로 만든 예비 램프 모델로 자동 대체 |
| AI 키 노출 방지 | 키는 서버 환경변수에만 두고 클라이언트 번들·로그·오류 메시지에 포함하지 않음 |

### 5.2 웹 ↔ 램프 통신

| 상황 | 처리 |
|------|------|
| 포트 열 때 보드 자동 리셋 | 부팅 이벤트를 받거나 2.5 s 대기 후 ping. 부팅 직후 비JSON 로그 줄은 무시 |
| 명령 응답 없음 | 3 s 타임아웃 후 실패 반환. 2회 연속 무응답이면 연결 끊김으로 판정하고 재연결 안내 |
| 늦게 도착한 응답 | 타임아웃된 명령의 응답은 버리고, 명령 이름이 다른 응답도 무시 |
| 세션 중 보드 재부팅 | 부팅 이벤트를 다시 받으면 대기 중 명령을 모두 실패 처리 |
| 읽기 오류·케이블 분리 | 경고 로그 1회, 자원 해제, 연결 끊김 상태로 전환 |

### 5.3 펌웨어

| 상황 | 처리 |
|------|------|
| 부팅 시 NVS에 유효 설정 없음 | 기본 설정으로 동작하고 `nvs_load_failed_using_defaults` 경고 이벤트 전송 |
| 설정 저장 실패 | RAM에는 적용해 바로 동작, 응답에 `persisted:false` 경고. 웹은 "재부팅하면 이전 설정으로 돌아갑니다" 표시 |
| 설정 검증 실패 | 어느 필드가 틀렸는지 오류로 응답하고 기존 설정 유지. 검증 규칙(글자 수, 범위, 20 ms 배수, UTF-8 유효성, OLED 라벨 ASCII)은 웹 스키마와 동일 |
| JSON 파싱 실패 | `{"ok":false,"error":"parse"}` 응답 |
| 알 수 없는 명령 | `unknown cmd` 오류 응답 |
| 4096 B 초과 줄 | 버리고 경고 로그. 수신 버퍼는 4096 B로 확장(설정 한 줄 약 1 KB) |
| 제어 루프 지연 | 20 ms 고정 격자 틱, 밀린 틱은 최대 5개까지만 따라잡고 그 이상은 버려 지연이 누적되지 않음 |
| 서보 각도 범위 초과 | 0~180°로 클램프 |
| 전원 불안정 | 서보 전원을 ESP32와 분리(설계), 재부팅 시 IDLE 복귀 |

## 6. 현재 구현 상태

| 영역 | 상태 |
|------|------|
| 설정 스키마·기본값·테스트 벡터 13개 | 완료 |
| 동작 엔진(상태 머신·모션·타임라인) | 완료, 벡터 전부 통과 |
| 웹(대화·설정·3D 미리보기·전송 화면·소유자 로그인) | 완료, 공개 배포 중 |
| Web Serial 전송 계층 | 완료(모의 장치로 검증) |
| 펌웨어 설정 저장·시리얼 프로토콜(ping/setConfig/getConfig) | 완료, PC 단위 테스트 30건 통과 |
| 펌웨어 센서 읽기·상태 머신·서보/LED/OLED 구동 | **미구현** (제어 루프의 틱 함수가 비어 있음). 로직은 동작 엔진과 설계서에 확정되어 있고 같은 테스트 벡터로 검증할 계획 |

테스트 현황: 스키마 23건, 동작 엔진 56건, 웹 355건, 펌웨어 native 30건, 전체 검증 스크립트 통과.

## 7. 소스코드 위치

| 내용 | 경로 |
|------|------|
| 설정 스키마·벡터 | `packages/lamp-schema` |
| 동작 엔진 | `packages/behavior-engine` |
| 웹 앱 | `apps/web` (3D: `src/features/simulate`, AI: `src/app/api/plan`, `src/lib/llm`, 통신: `src/lib/transport`) |
| 펌웨어 | `firmware/lamp-esp32` |
| 3D 모델 원본·내보내기 | `hardware/lamp.blend`, `tools/export-lamp-glb.sh` |
| 설계서 | `docs/02-design/features/departure-assistant-lamp.design.md` |
