# lamp-esp32 펌웨어

ESP32 데스크 램프 펌웨어 (PlatformIO, Arduino 프레임워크).
현재는 뼈대 단계: `LampConfig` 파싱/직렬화, 시리얼 프로토콜, NVS 저장만 구현되어 있습니다.
센서/상태머신/모션은 Plan 4에서 `onTick()`에 채웁니다.

## 빌드 / 테스트

```bash
pio run -e esp32dev     # ESP32 빌드 (첫 실행 시 툴체인 다운로드)
pio test -e native      # 호스트(PC)에서 설정 파싱 계약 테스트
```

`native` 테스트는 프로젝트 디렉터리(`firmware/lamp-esp32`)를 작업 디렉터리로 실행됩니다.

## 시리얼 프로토콜 (115200 baud, 줄 단위 JSON)

부팅: `{"evt":"boot","fw":"0.1.0","configLoaded":true|false}`. `configLoaded:false`(NVS에 저장된 설정이 없거나 읽기·검증 실패)이면 기본 설정으로 동작하며 이어서 `{"evt":"log","level":"warn","msg":"nvs_load_failed_using_defaults"}`를 보냅니다.

| 요청 | 응답 |
|---|---|
| `{"cmd":"ping"}` | `{"ok":true,"cmd":"ping","fw":"0.1.0","schemaVersion":1}` |
| `{"cmd":"setConfig","config":{...}}` | `{"ok":true,"cmd":"setConfig","persisted":true}` / NVS 저장 실패 시 `{"ok":true,"cmd":"setConfig","persisted":false,"warning":"nvs_save_failed"}` (+ `log` 이벤트), 검증 실패 시 `{"ok":false,"cmd":"setConfig","error":"..."}` |
| `{"cmd":"getConfig"}` | `{"ok":true,"cmd":"getConfig","config":{...}}` |
| 그 외 | `{"ok":false,"error":"unknown cmd"}` |

- `{`로 시작하지 않는 줄은 무시합니다.
- 메인 루프 틱은 20 ms 고정 격자입니다(`lastTickMs += 20`, 지연이 누적되지 않음). 루프가 밀리면 최대 5틱까지 연속 실행해 따라잡고, 그보다 긴 공백은 버리고 현재 시각에 맞춰 다시 정렬합니다.
- 4096바이트 안에 줄바꿈이 없으면 버리고 `{"evt":"log","level":"warn","msg":"line too long"}`을 보냅니다.
- 문자열의 `\u0000`(NUL 포함)은 검증 단계에서 거부합니다. 앞쪽 공백/탭이 있는 줄도 `{`로 시작하면 처리합니다.
- `setConfig`는 NVS 저장이 실패해도 RAM에는 적용되며, 응답의 `persisted:false`로 알립니다. native 빌드에는 NVS가 없으므로 항상 `persisted:false`입니다 (저장 실패 경로 테스트는 Plan 4의 HIL로 이월).
- `setConfig` 성공 시 NVS(`lamp` / `config`)에 저장되며 재부팅 후 로드됩니다.

## 테스트 픽스처

`test/fixtures/default-config.json`은 직접 수정하지 않습니다. 스키마 패키지에서 생성됩니다.

```bash
pnpm --filter @lamp/schema gen
```
