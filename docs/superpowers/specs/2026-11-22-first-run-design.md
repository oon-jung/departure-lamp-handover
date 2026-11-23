# 첫 방문 빈 상태 + 첫 실행 안내 (First-run) 설계

작성 2026-11-22 · 상태: 승인(사용자 "진행") · 트랙 A(웹) · 기반 브랜치 `feat/web-codex-provider`

## 1. 의도와 이유

처음 웹사이트에 들어온 사람은 **아무것도 설정되지 않은 상태**를 보아야 한다. 지금은 스토어가 `DEFAULT_CONFIG`(지갑·열쇠·우산)로 시작하고 AI에게도 그 값이 "현재 설정"으로 전달되어, 사용자가 에어팟만 말해도 지갑이 끼어드는 문제의 또 다른 뿌리가 된다. 이 기능은 (1) 첫 방문을 진짜 빈 상태로 만들고 (2) 네 단계 **첫 실행 안내**로 처음 사용자를 끝까지 데려간다. 전제: 설정은 대화(바이브 프로토타이핑)나 직접 설정으로 사용자가 만든다.

## 2. 목표 / 비목표 / 실패 조건

- 목표: 저장된 설정이 없으면 홈·미리보기·대화·설정·적용 어디에도 기본 3종이 보이지 않는다. 첫 실행 안내가 실제 진행 상태를 반영해 단계별로 완료된다. 기존 방문자의 저장 설정은 유지된다.
- 비목표: 램프 규칙(`@lamp/schema`의 물건 1~3개, 펌웨어)은 바꾸지 않는다. 튜토리얼 오버레이·툴팁은 만들지 않는다. 피그마 와이어프레임 변경은 없다(안내 카드는 §5.3 토큰으로만 그린다).
- 실패 조건: 어느 화면이든 사용자가 만들지 않은 물건이 나타남. 설정 없이 `/apply`에서 전송이 가능함. 기존 사용자의 설정이 사라짐.

## 3. 제약

- `LampConfigSchema.items.min(1)` 때문에 "설정 없음"은 웹 전용 상태다. 스키마는 손대지 않는다(contract-first 규칙, 펌웨어 영향).
- Zustand persist `lamp-config-v1`(v2) + `skipHydration` + `StoreHydrator` 패턴 유지. SSR HTML은 초기 상태(설정 없음)를 그린다.
- 모든 공급자(`stub`, `claude`, `codex`, `openaiCompat`)가 `currentConfig === null`을 받을 수 있어야 한다(`PlanRequestSchema`는 이미 nullable).
- UI 카피 한국어, OLED 문자열 ASCII.

## 4. 접근 비교

| | 설명 | 장점 | 단점 |
|---|---|---|---|
| **A. 저장소에 `config: null` (채택)** | 저장본이 `null`이면 미설정. 화면은 null을 그대로 처리 | 기본값이 새어 나갈 경로가 없다. 타입이 강제한다 | 소비자 다섯 곳 수정, 테스트 갱신 |
| B. `configured` 깃발 | 설정 객체는 유지, 깃발만 추가 | 수정 적음 | 깃발을 빠뜨린 화면이 기본 3종을 노출(지금 같은 실수 재발) |
| C. 스키마에서 0개 허용 | `items.min(0)` | 웹이 단순 | 엔진·펌웨어·벡터 전부 영향. 비목표 |

사용자가 A를 선택했다.

## 5. 결정 사항

### 5.1 스토어 (`apps/web/src/store/useLampStore.ts`)

- `config: LampConfig | null` (null = 미설정). `draft: LampConfig`는 항상 객체다. 미설정일 때 draft는 `EMPTY_DRAFT = { ...DEFAULT_CONFIG, name: '내 설정', items: [] }`에서 시작한다. 물건이 0개라 스키마 검증은 실패하므로 저장은 막히고, 동작·타이밍·보정 기본값은 편집의 바탕으로만 쓰인다(내 결정: 램프가 동작하려면 어차피 필요한 값이고 "물건"이 아니므로 사용자에게 "설정됨"으로 보이지 않는다).
- `saveDraft()`는 `LampConfigSchema.safeParse(draft)` 성공 시에만 `config = draft`. `discardDraft()`는 `draft = config ?? EMPTY_DRAFT`. `resetConfig()`는 `config = null, draft = EMPTY_DRAFT`(처음 상태로). `acceptProposal()`은 그대로.
- `selectIsDirty`: `config === null ? !deepEqual(draft, EMPTY_DRAFT) : !deepEqual(draft, config)`.
- 튜토리얼 상태(지속): `tutorial: { dismissed: boolean; simulateVisited: boolean; applied: boolean }`, 액션 `dismissTutorial()`, `restartTutorial()`(세 값 모두 초기화), `markSimulateVisited()`, `markApplied()`.
- persist `version: 3`, `partialize`에 `tutorial` 추가. `migrate(v<3)`: 저장된 `config`가 유효하고 `DEFAULT_CONFIG`와 deepEqual이 아니면 유지, 같으면(손대지 않은 기본값) `null`로 바꾼다. `merge`: `config` 파싱 실패/없음 → `null`; `draft` 파싱 실패 → `config ?? EMPTY_DRAFT`; `tutorial` 형태가 맞지 않으면 초기값.
- `useHydrated()` 훅(`src/store/useHydrated.ts`): `useLampStore.persist.hasHydrated()`를 `onFinishHydration`으로 구독. 빈 상태를 그리는 컴포넌트는 수화 전에 `bg-soft` 스켈레톤을 그려 기존 방문자에게 "없어요"가 깜빡이지 않게 한다.

### 5.2 튜토리얼 코치 (`features/tutorial/components/TutorialCoach.tsx`, 2026-11-24 개정)

> 개정 사유: 홈 상단 체크리스트 카드(폐기)에 이어, 화면 아래 고정 카드도 "게임 튜토리얼처럼 배경을 어둡게 하고 눌러야 할 곳만 보이게, 팝업은 중앙에" 라는 요구와 달라 비추기(spotlight) 방식으로 바꿨다.

`AppShell`에 마운트되어 모든 화면(`/login` 제외)에 뜬다. 표시 조건: 수화 완료 && `!tutorial.dismissed`.

1. **환영 팝업(모달 `Dialog`)** — `tutorial.started === false`일 때. 제목 "처음 오셨네요", 네 단계 목록, "시작하기"(`startTutorial()` + `/chat` 이동), "건너뛰기"(`dismissTutorial()`). Escape도 건너뛰기.
2. **비추기 오버레이 + 코치 카드**(`TutorialSpotlight.tsx`) — `started` 이후. 화면 전체를 `bg-ink/65`로 가리고(클릭 차단), 지금 눌러야 할 요소만 구멍을 내 밝게 남긴 뒤 깜빡이는 `ring-accent` 테두리를 두른다. 대상은 `data-tutorial` 속성으로 찾는다: 1 `chat-composer`(대화창·홈의 입력창+보내기) · 2 `proposal-card`(추천 카드) · 3 `sim-stage`(미리보기 장면+버튼) · 4 `apply-steps`. 대상이 현재 화면에 없으면 메뉴 링크 `nav:<href>`를 대신 비추고 `navHint`("메뉴에서 "대화창"을 눌러 주세요")를 보여 준다. 그것도 없으면(모바일에서 `/apply` 등) 전체를 가리고 이동 버튼을 보여 준다. 대상은 DOM 변화(MutationObserver)·스크롤·크기 변화를 따라간다. 카드는 화면 중앙에 두되 대상과 겹치면 아래 → 위 순으로 비킨다(`lib/placeCard.ts`). **대상이 화면을 거의 다 차지해 카드가 겹치지 않게 놓일 자리가 없으면(휴대폰의 추천 카드·미리보기) 대상 안의 눌러야 할 버튼만 비춘다**: 단계의 `focus` 키(2 `proposal-apply` = "이 설정 적용" 버튼, 3 `sim-controls` = 재생·확대·회전 줄). 대상을 찾았을 때 한 번만 `focus ?? target`을 `scrollIntoView({block:'center'})`로 가져오며, 그 뒤 사용자가 스크롤해도 다시 끌어오지 않는다(`chooseSpot`, 2026-11-24 휴대폰 피드백: 코치 카드가 "이 설정 적용"을 덮고 스크롤로도 못 올라옴). 구멍 테두리 모서리는 카드와 동심(`RING_RADIUS` = 12 + 8). **"다음" 버튼은 없다.**
3. **완료 카드** — 네 단계 모두 완료 시 전체를 가리고 중앙에 "네 단계를 모두 마쳤어요" + "닫기"(`dismissTutorial()`).

```
▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒
▒▒ ┌───────────── 밝게 남는 대상 ────────────┐ ▒▒
▒▒ │ [ 예: 우산을 잊지 않게 알려줘          ] │ ▒▒
▒▒ │                         [ 추천받기 ]   │ ▒▒
▒▒ └────────────────────────────────────────┘ ▒▒
▒▒      ┌ (1) 튜토리얼 1 / 4      건너뛰기 ┐    ▒▒
▒▒      │ 자주 잊는 물건 말하기              │    ▒▒
▒▒      │ 자주 두고 가는 물건을 적어 보내 … │    ▒▒
▒▒      │ ● 밝게 표시된 곳에서 해 주세요.     │    ▒▒
▒▒      └──────────────────────────────┘    ▒▒
▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒
```

- 완료 판정(파생, `features/tutorial/lib/tutorialSteps.ts`): 1 = `proposal !== null || config !== null`(메시지를 보내는 것만으로는 안 되고 추천이 도착해야 함) · 2 = `config !== null` · 3 = `tutorial.simulateVisited` · 4 = `tutorial.applied`. `currentTutorialStep()`은 첫 미완료 단계, 모두 완료면 `null`.
- 기록 지점: `SimulatePanel`에서 재생/상황 버튼/프리셋 재생을 **실제로 누를 때** `markSimulateVisited()`(화면을 열기만 해서는 안 됨); `ApplySteps.onSent`에서 `markApplied()`.
- 4단계 예외: 램프가 없는 방문자를 위해 "여기서 마치기"(`dismissTutorial()`)를 둔다.
- 다시 보기: 홈 하단 "튜토리얼 다시 보기" → `restartTutorial()`(`started` 포함 초기화 → 환영 팝업부터). `tutorial.dismissed`일 때만 보인다.
- 스토어: `tutorial.started: boolean` 추가, `startTutorial()`. persist `version: 4`. `migrate(v<4)`: `messages: []`, `proposal: null`(옛 규칙으로 만든 추천이 되살아나 "지갑→열쇠→우산"으로 보이던 문제), `tutorial.started = false`.

### 5.3 빈 상태 화면

| 화면 | 미설정일 때 |
|---|---|
| 홈 `ItemsCard` | "아직 챙길 물건이 없어요" + 링크 "대화로 정하기"(`/chat`), "직접 설정"(`/customize/items`) |
| 홈 `HomePreview` | 플레이어 없이 `LampScene` 정지 자세(pan/tilt 90, LED 꺼짐, 받침판 비어 있음, 라벨 공백, OLED null), 오버레이 "설정 전", 설명 "설정하면 램프 동작을 미리 볼 수 있어요." 훅 조건 분기를 피하기 위해 `ConfiguredPreview`/`EmptyPreview`로 나눈다 |
| `/simulate` `SimulatePanel` | `draft.items.length === 0`이면 카드 "먼저 설정을 만들어 주세요" + 같은 두 링크. 설정이 있으면 기존 화면 |
| `/customize` `SettingsHub` | 준비할 물건 설명 "아직 물건이 없어요 · 추가해 주세요". 하단에 보조 버튼 "처음 상태로 되돌리기"(`resetConfig()` + `clearChat()`, 확인 다이얼로그 1회) — 내 결정: 시연에서 첫 방문을 재현하는 유일한 경로 |
| `/customize/summary` `SettingsSummary` | `config === null`이면 "저장된 설정이 없어요" + 링크 |
| `/customize/detail` | draft 편집 그대로. 저장은 `ConfigIssues`가 "물건을 1개 이상 추가해 주세요"를 보이며 막힌다(`describeIssue`에 items.min 문구 추가) |
| `/apply` `ApplySteps` | `config === null`이면 단계 대신 카드 "먼저 설정을 만들어 주세요" + 링크. `SendStep`은 non-null만 받는다 |
| `ChatPanel` | 변화 없음(인사 문구가 이미 첫 방문용). `PlanCard` 수락 → `acceptProposal` → 설정 생성 |

### 5.4 직접 설정에서 물건 추가·삭제 (`features/customize/components/ItemsPanel.tsx`)

- 표 아래 "물건 추가" 버튼(물건 3개면 비활성, 안내 "받침판은 3개까지"). 인라인 폼: 이름(1~12자), OLED 영문(ASCII 1~10자, 기본값은 이름을 ASCII로 쓸 수 없으니 빈 칸 + placeholder `Wallet`), 받침판은 비어 있는 첫 번호 자동 배정(변경 가능). `id`는 항상 `'custom'`(내 결정: 라벨→id 추측은 하지 않는다). `enabled: true`.
- 각 행에 "삭제" 버튼. 행 `key`는 `item.id`가 중복될 수 있으므로 `switchIndex`로 바꾼다.
- 물건 0개일 때 표 대신 "아직 물건이 없어요. 물건 추가를 눌러 시작해요."
- 저장은 `SaveBar` 그대로(이슈 있으면 비활성).

### 5.5 AI 파이프라인

- `useChat`은 이미 스토어 `config`를 보내므로 null이 자연히 전달된다.
- 프롬프트(`claude.ts` `buildMessages`, `codex.ts` `buildPrompt`, `openaiCompat.ts` `buildMessages`): `currentConfig === null`이면 JSON 대신 `현재 설정: 없음(처음 설정입니다. 사용자가 말한 물건만으로 새 설정을 만듭니다.)`. 공통 헬퍼 `describeCurrentConfig(currentConfig)`를 `planTool.ts`에 두고 셋이 쓴다.
- `stub.ts`: `currentConfig === null`이고 언급 물건이 없으면 `planInput: null`, 메시지 "어떤 물건을 자주 잊으시나요? 예: 지갑, 열쇠, 우산, 에어팟". 언급이 있으면 `DEFAULT_CONFIG`의 동작·타이밍 위에 언급 물건만 올린다.
- `pipeline.ts` `fallbackConfig(null)` → `null`(기본 3종으로 폴백하지 않는다). `runPlan` 검증 2회 실패·route 502 모두 `config: null`, 메시지 `FALLBACK_MESSAGE_EMPTY = '제안을 만들지 못했어요. 다시 말해 주시거나 직접 설정에서 물건을 추가해 주세요.'`. 설정이 있을 때는 기존 폴백 유지.

### 5.6 문서

- 설계서 `docs/02-design/features/departure-assistant-lamp.design.md` §(진입 경로, 401행 근처)에 "첫 방문은 설정 없음 + 첫 실행 안내 4단계" 한 단락과 결정 D8 추가. 오류 처리 표(544행) 폴백 문구를 "설정 없을 땐 폴백 없이 재요청 안내"로 갱신.
- `apps/web/CLAUDE.md`: "`config`는 `LampConfig | null`, `draft`는 항상 객체(`EMPTY_DRAFT`)" 한 줄.
- `docs/superpowers/plans/README.md`에 계획 행 추가.

## 6. 빌더에게 맡기는 것

안내 카드의 정확한 간격·아이콘, 스켈레톤 높이, 삭제 확인 유무(기본: 확인 없음, 저장 전이므로 되돌릴 수 있음), 테스트 파일 분할. 기존 테스트에서 `resetConfig()`로 기본 설정을 기대하는 곳은 `setConfig(DEFAULT_CONFIG)`로 바꾼다.
