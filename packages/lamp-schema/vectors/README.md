# 골든 테스트 벡터

`@lamp/behavior-engine`이 생성한 기대 동작 기록이며, 펌웨어가 동일한 동작을 하는지 검증하는 기준입니다. 직접 수정하지 마세요. `pnpm --filter @lamp/behavior-engine gen`으로 재생성합니다.

## 형식 (`<id>.json`)

- `id`: `<시나리오>__<missingItem 모션>` 또는 `<시나리오>__default`
- `config`: 사용한 `LampConfig` 전체
- `scenario`: 입력 이벤트(`pir`, `switch`, `door`)와 초기 상태, 종료 시각 `endMs`
- `tolerance`: `{ angleDeg: 2, timeMs: 40 }`
- `expected.stateTransitions`: `{ tMs, state, remaining }` 목록 (MISSING 중 남은 물건 목록 변경도 포함)
- `expected.keyframes`: `{ tMs, pan, tilt, led, oledText }`, 500 ms 간격 + 모든 상태 전이 시각

## 비교 방법

펌웨어에 같은 `config`와 `scenario` 이벤트를 주입하고 `evt:state`와 `evt:keyframe` 로그를 수집합니다.

1. `evt:state`: 상태와 시각 순서가 `stateTransitions`와 일치해야 하며, 시각 오차는 ±40 ms 이내입니다.
2. `evt:keyframe`: 각 기대 키프레임의 `tMs` 기준 ±40 ms 안의 로그와 비교합니다. `pan`/`tilt`는 ±2도 이내, `led`와 `oledText`는 정확히 일치해야 합니다.
3. 엔진 틱은 20 ms 단위이며, `durationMs`와 `timing.*Ms`는 20의 배수입니다.
