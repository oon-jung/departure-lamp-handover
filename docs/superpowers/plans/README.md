# 구현 계획 목록

| 계획 | 파일 | 범위 | 트랙 | 상태 |
|------|------|------|------|------|
| Foundation | [2026-11-09-lamp-foundation.md](2026-11-09-lamp-foundation.md) | 모노레포, `@lamp/schema` 계약, 동작 엔진과 골든 벡터, 웹/펌웨어 스켈레톤, CLAUDE.md 계층과 CI, BOM | 공통 | 병합됨 (master, 2026-11-10) |
| Gap Round 1 — 엔진 D3·D4 + 펌웨어 계약 정합 | [2026-11-10-gap-round1-engine-d3-d4.md](2026-11-10-gap-round1-engine-d3-d4.md) | 선점 자세 연속(D3), 부분 집음 gaze 갱신(D4), 벡터 13개, 펌웨어 `"parse"` 응답·버전 고정·검증 정합 | B+C | 완료 (리뷰 대기, 2026-11-10) |
| Plan 2 — Web app | [2026-11-11-lamp-web.md](2026-11-11-lamp-web.md) | 사이드바 앱 셸, `/chat` 공급자 어댑터 + 스텁, `/customize` 3화면, 소유자 로그인, `DeviceTransport`(Web Serial/Mock), `/apply` 5단계 | A | 병합됨 (master, 2026-11-20) |
| Plan 3 — Simulation 1차 + Claude 채팅 | [2026-11-21-lamp-sim-claude.md](2026-11-21-lamp-sim-claude.md) | Claude 어댑터(`propose_lamp_plan`), 시뮬 순수 계층·재생 훅, R3F `LampModel`/`LampScene`, `/simulate`, 홈 `LampScene` | A+B | 병합됨 (master, 2026-11-21) |
| Plan 3b — 무료 LLM 공급자 | [2026-11-21-lamp-llm-compat.md](2026-11-21-lamp-llm-compat.md) | OpenAI 호환 어댑터, Gemini·Ollama 프리셋 | A | 병합됨 (master, 2026-11-21) |
| Plan 5 — 첫 방문 빈 상태 + 행동 잠금 튜토리얼 | [2026-11-22-lamp-first-run.md](2026-11-22-lamp-first-run.md) | config null, 안내 카드 4단계, 물건 추가·삭제, 설정 없음 프롬프트 | A | 구현 완료 (리뷰 대기, 2026-11-22) |
| Plan 6 — Blender 램프 모델(glTF) | [2026-11-25-lamp-gltf-model.md](2026-11-25-lamp-gltf-model.md) | `lamp.blend` → glb 내보내기 스크립트, `applyLampPose`, `GltfLampModel` + 프리미티브 폴백, 실측 카메라 | B | 구현 완료 (시각 확인 대기, 2026-11-25) |
| Plan 4 — Firmware | `2026-12-xx-lamp-firmware.md` | **보드 = 아두이노 우노 R3(2026-12-12 부품 확정, `hardware/wiring.md`)**. `env:uno`, 분할 setConfig + EEPROM, Sensors, StateMachine, MotionPlayer(서보 4개), Actuators(MOSFET 전구, U8x8 OLED), 골든 벡터 native 테스트, HIL 확인 | C | 미작성 (서보 4번 역할 확정 후 착수) |

후속 계획은 Foundation이 만든 인터페이스를 사용하며, 벡터 재생성 없이 `@lamp/schema`를 바꾸지 않는다.

통합 마일스톤 (기획서 §8, 3주차): Plan 2 `/apply` -> Plan 4 장치 -> 실제 램프에서 `TWO_MISSING_REPEAT` 재현, Plan 3과 실제 램프를 나란히 녹화.
