# Blender 램프 모델(glTF) 연결 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ `) syntax for tracking.

**Goal:** 팀이 만든 `lamp.blend`(방·콘솔·램프·받침판·물건·문·사람)를 glb로 내보내 `/simulate`와 홈 미리보기의 3D 장면으로 쓰고, 지금 프리미티브 모델이 받는 것과 같은 props(pan/tilt/led/remaining/doorOpen/itemLabels)로 뼈·물건·LED·문을 움직인다.

**Architecture:** Blender 헤드리스 스크립트가 `hardware/lamp.blend` → `apps/web/public/models/lamp.glb`를 만든다(애니메이션 제외, +Y up). 웹은 drei `useGLTF`로 읽고 `SkeletonUtils.clone`으로 장면을 복제한 뒤, 순수 함수 `applyLampPose(scene, props)`가 이름으로 노드를 찾아 회전·가시성·발광을 쓴다. `LampModel`은 Suspense + ErrorBoundary로 감싸 glb가 없거나 실패하면 기존 프리미티브 모델로 폴백한다. 동작은 계속 behavior-engine 키프레임이 만든다(블렌더 액션은 쓰지 않음).

**Tech Stack:** Blender 5.3 (`/Applications/Blender.app/Contents/MacOS/Blender -b`), three 0.187, @react-three/fiber 9, @react-three/drei 10 (`useGLTF`, `Html`), Vitest 2 + jsdom.

**Spec:** `docs/02-design/features/departure-assistant-lamp.design.md` §5.6 (이 계획이 실제 모델 이름으로 갱신한다).

## Global Constraints

- UI 카피는 한국어. OLED 문자열은 ASCII만(`oledLabel`).
- Domain 패키지(`packages/*`)는 건드리지 않는다. 변경은 `apps/web`, `hardware`, `tools`, `docs`에 한정.
- 기존 `LampModelProps` 시그니처를 유지한다: `{ pan, tilt, led, remaining:[b,b,b], doorOpen, itemLabels:[s,s,s] }`.
- 각도 변환은 `features/simulate/lib/pose.ts`의 `panToRad`/`tiltToRad`/`doorToRad`/`ledToIntensity`를 재사용한다.
- 작업 트리에 이미 있는 미커밋 변경(`apps/web/vercel.json`, 루트 `.gitignore`, `docs/.pdca-status.json`)은 건드리지도, 커밋에 넣지도 않는다.
- 커밋은 Conventional Commits(`feat(sim): …`, `docs(sim): …`). 각 태스크 끝에 커밋.
- Draco 압축은 쓰지 않는다(디코더 CDN 의존 회피). glb는 2 MB 이하.

## 모델 사실 (lamp.blend 검사 결과, 2026-11-25)

Blender는 Z-up, glb는 +Y up으로 내보내므로 위치는 `(x, y, z)_blender → (x, z, -y)_three`.

| 블렌더 객체 | 종류 | 용도 |
|---|---|---|
| `LampRig` 아마추어, 뼈 `Root` → `Pan` → `Tilt` | 스킨 | `Pan` 뼈 로컬 Y축 = 수직(요), `Tilt` 뼈 로컬 X축 = 피치. 램프 메시 16개가 Pan/Tilt 버텍스 그룹으로 스킨됨 |
| `Item_wallet`(x −0.38), `Item_keys`(x 0), `Item_umbrella`(x +0.38) | Empty + 자식 메시 | 받침판 0·1·2 위 물건. 위치는 three 기준 x 동일, z = +0.02 |
| `Pad0..2`, `PadLed0..2` | 메시 | 받침판과 표시 LED. `PadLed*` 재질 발광색 (0.03,0.45,0.19) |
| `Bulb`, `LedRing`, `ShadeInner`, `LightBeam` | 메시(발광 재질) | 램프 빛. 재질 이름이 메시 이름과 같음. `LightBeam`은 alpha 0.05 반투명 원뿔 |
| `DoorPivot` (three 위치 (0.95, −0.9, −0.43)) → `DoorPanel`, `DoorHandle` | Empty | 경첩. Y축 회전 |
| `OledScreen` (three 위치 (0, 0.034, −0.125), 기울기 X 1.22 rad) | 메시 | OLED 화면 자리. `OLED_*` 글자 객체는 숨김이라 glb에 메시가 없음 → 코드가 글자를 그린다 |
| `Label_wallet/keys/umbrella` | 메시(영문 고정) | 숨긴다. 설정의 한국어 라벨은 코드가 그린다 |
| `Person` (Empty, 자식 7개) | 사람 | `doorOpen`일 때만 보이게 |
| `Camera` three (1.15, 0.85, 1.75), `CameraTarget` three (0.12, 0.18, −0.05) | 참고 | 기본 카메라와 OrbitControls target |
| 방: `Floor`, `WallBack`, `WallLeft`, `OutsideLight`, `Console*`, `Frame*`, `Pot`, `Leaf*`, `ReedSwitch` | 메시 | 그대로 둔다 |

램프 높이 0.445 m, 삼각형 16,350개, glb 약 1.2 MB(이름 유지, 애니메이션 제외 시 더 작음).

## Review Focus

1. glb 로딩 실패(404, 네트워크) → 프리미티브 모델로 폴백하고 콘솔 에러 1회만. 테스트: ErrorBoundary 폴백.
2. `remaining`이 바뀌었는데 같은 물건 모델이 두 받침판에 매핑될 수 있는 설정(예: `custom` 둘) → 모델은 한 번만 쓰고 나머지는 기본 상자. 테스트: `resolveItemModels`.
3. 홈과 `/simulate`가 번갈아 마운트될 때 `useGLTF` 캐시의 원본 장면을 직접 바꾸면 이전 포즈가 남는다 → 반드시 복제본에만 쓴다. 테스트: `applyLampPose`가 전달받은 객체만 바꾸는지.
4. `led = 0`일 때 발광 재질이 완전히 꺼지고 spotLight intensity 0. 테스트: `applyLampPose`.
5. 휴대폰(390px)에서 라벨 `Html`이 캔버스 밖으로 넘치지 않도록 `pointer-events: none`, 작은 글꼴. (시각 확인 단계)

---

### Task 1: 에셋 파이프라인 (blend → glb)

**Files:**
- Create: `hardware/lamp.blend` (원본 `/Users/woon/Downloads/lamp.blend` 복사, 338 KB)
- Create: `tools/export_lamp_glb.py` (Blender 안에서 실행되는 파이썬)
- Create: `tools/export-lamp-glb.sh`
- Create: `apps/web/public/models/lamp.glb` (스크립트 산출물, 커밋한다)

**Interfaces:**
- Produces: `/models/lamp.glb` URL, 위 표의 노드 이름 그대로.

- [ ] **Step 1: 파이썬 내보내기 스크립트**

`tools/export_lamp_glb.py`:

```python
import bpy, sys
out = sys.argv[sys.argv.index("--") + 1]
# 숨긴 글자 객체·카메라·조명은 빼고, 애니메이션은 내보내지 않는다.
for o in list(bpy.data.objects):
    if o.type in {"CAMERA", "LIGHT"} or o.name.startswith("OLED_") or o.name.startswith("Label_"):
        bpy.data.objects.remove(o, do_unlink=True)
bpy.ops.export_scene.gltf(
    filepath=out, export_format="GLB", export_yup=True, export_apply=True,
    export_animations=False, export_skins=True, export_lights=False, export_cameras=False,
)
print("EXPORTED", out)
```

`CameraTarget`은 Empty라 남지만 코드는 좌표 상수를 쓴다(아래 Task 3).

- [ ] **Step 2: 셸 스크립트**

`tools/export-lamp-glb.sh`:

```bash
#!/usr/bin/env bash
# hardware/lamp.blend -> apps/web/public/models/lamp.glb (Blender 헤드리스)
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
BLENDER="${BLENDER_BIN:-/Applications/Blender.app/Contents/MacOS/Blender}"
mkdir -p "$ROOT/apps/web/public/models"
"$BLENDER" -b "$ROOT/hardware/lamp.blend" --python "$ROOT/tools/export_lamp_glb.py" -- "$ROOT/apps/web/public/models/lamp.glb" | grep -E "EXPORTED|Error|Traceback"
ls -la "$ROOT/apps/web/public/models/lamp.glb"
```

`chmod +x`.

- [ ] **Step 3: 실행하고 산출물 확인**

Run: `cp /Users/woon/Downloads/lamp.blend hardware/lamp.blend && tools/export-lamp-glb.sh`
Expected: `EXPORTED …/lamp.glb`, 파일 2 MB 이하. 노드 이름 확인:

```bash
python3 -I -c "import json,struct,sys;f=open('apps/web/public/models/lamp.glb','rb');f.read(12);n,_=struct.unpack('<II',f.read(8));j=json.loads(f.read(n));print(sorted(x.get('name') for x in j['nodes']))"
```

Expected: `Pan`, `Tilt`, `Item_wallet`, `Item_keys`, `Item_umbrella`, `PadLed0..2`, `DoorPivot`, `OledScreen`, `Person`, `Bulb`, `LedRing`, `ShadeInner`, `LightBeam` 포함. `OLED_*`, `Label_*`, `Camera`, `LampSpot`, `WindowLight` 없음.

- [ ] **Step 4: Commit**

```bash
git add hardware/lamp.blend tools/export_lamp_glb.py tools/export-lamp-glb.sh apps/web/public/models/lamp.glb
git commit -m "feat(sim): Blender lamp model and headless glb export script"
```

---

### Task 2: 순수 포즈 함수 `applyLampPose` + 물건 매핑 (TDD)

**Files:**
- Create: `apps/web/src/features/simulate/lib/gltfPose.ts`
- Test: `apps/web/test/gltfPose.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export const PAD_X = [-0.38, 0, 0.38] as const;           // three x
  export const ITEM_MODEL_NAMES = { wallet: 'Item_wallet', keys: 'Item_keys', umbrella: 'Item_umbrella' } as const;
  export const GLOW_NAMES = ['Bulb', 'LedRing', 'ShadeInner', 'LightBeam'] as const;
  export const PAD_LED_EMISSIVE = 3; // PadLed 켜짐 세기
  export interface LampPose { pan: number; tilt: number; led: number; remaining: [boolean, boolean, boolean]; doorOpen: boolean; itemIds: [ItemId | null, ItemId | null, ItemId | null]; }
  /** 받침판 i에 쓸 모델 노드 이름. 같은 모델은 한 번만, 없으면 null(기본 상자). */
  export function resolveItemModels(itemIds: LampPose['itemIds']): [string | null, string | null, string | null];
  /** 복제된 glb 장면에 포즈를 쓴다. 노드가 없으면 조용히 건너뛴다. */
  export function applyLampPose(scene: Object3D, pose: LampPose): void;
  ```
- Consumes: `panToRad`, `tiltToRad`, `doorToRad`, `ledToIntensity` (`lib/pose.ts`), `ItemId` (`@lamp/schema`).

- [ ] **Step 1: 실패하는 테스트**

`test/gltfPose.test.ts` — three 객체로 가짜 장면을 만든다(`Group`/`Bone`/`Mesh`+`MeshStandardMaterial`, `name`만 맞추면 됨). 발광 재질은 `emissiveIntensity`를 초기값(Bulb 9.5)으로 두고, `applyLampPose`는 **처음 본 값을 `userData.baseEmissive`에 저장**한 뒤 `base * ledToIntensity(led)`를 쓴다.

```ts
it('rotates Pan around Y and Tilt around X from servo degrees', () => {
  applyLampPose(scene, { ...rest, pan: 50, tilt: 110 });
  expect(byName('Pan').rotation.y).toBeCloseTo(panToRad(50));
  expect(byName('Tilt').rotation.x).toBeCloseTo(tiltToRad(110));
});
it('shows only remaining items, placed on their pads', () => {
  applyLampPose(scene, { ...rest, itemIds: ['keys', 'wallet', null], remaining: [true, false, true] });
  expect(byName('Item_keys').visible).toBe(true);  expect(byName('Item_keys').position.x).toBeCloseTo(PAD_X[0]);
  expect(byName('Item_wallet').visible).toBe(false); expect(byName('Item_wallet').position.x).toBeCloseTo(PAD_X[1]);
  expect(byName('Item_umbrella').visible).toBe(false);
});
it('scales glow materials by led and keeps the base value', () => {
  applyLampPose(scene, { ...rest, led: 50 }); expect(mat('Bulb').emissiveIntensity).toBeCloseTo(9.5 * 0.5);
  applyLampPose(scene, { ...rest, led: 0 });  expect(mat('Bulb').emissiveIntensity).toBe(0);
  applyLampPose(scene, { ...rest, led: 100 }); expect(mat('Bulb').emissiveIntensity).toBeCloseTo(9.5);
});
it('lights pad LEDs for remaining items and opens the door', () => { /* PadLed1 emissiveIntensity PAD_LED_EMISSIVE vs 0; DoorPivot.rotation.y = doorToRad(true); Person.visible = doorOpen */ });
it('resolveItemModels uses each model once and falls back to null', () => {
  expect(resolveItemModels(['custom', 'custom', 'earbuds'])).toEqual([null, null, null]);
  expect(resolveItemModels(['keys', 'keys', 'wallet'])).toEqual(['Item_keys', null, 'Item_wallet']);
});
it('ignores missing nodes', () => { expect(() => applyLampPose(new Group(), rest)).not.toThrow(); });
```

- [ ] **Step 2: 실패 확인** — `pnpm --filter ./apps/web exec vitest run test/gltfPose.test.ts` → import 실패.
- [ ] **Step 3: 구현** — `scene.getObjectByName`으로 찾는다. 재질은 `Mesh.material`이 배열일 수 있으니 첫 요소만. `Label_*`는 glb에 없으니 신경 쓰지 않는다.
- [ ] **Step 4: 통과 확인.**
- [ ] **Step 5: Commit** `feat(sim): pure glTF pose mapper for the Blender lamp`

---

### Task 3: `GltfLampModel` + 폴백 + 라벨

**Files:**
- Create: `apps/web/src/features/simulate/components/GltfLampModel.tsx`
- Modify: `apps/web/src/features/simulate/components/LampModel.tsx` — 기존 본문을 `PrimitiveLampModel`로 이름 바꾸고(export 유지), `LampModel`은 `<ErrorBoundary fallback={<PrimitiveLampModel/>}><Suspense fallback={<PrimitiveLampModel/>}><GltfLampModel/></Suspense></ErrorBoundary>`.
- Modify: `apps/web/src/features/simulate/components/LampScene.tsx` — 카메라·컨트롤 타깃·조명을 실측 방 기준으로.
- Modify: `apps/web/src/features/simulate/components/SimulatePanel.tsx`와 홈 미리보기(`LampScene` 쓰는 곳 grep) — `itemIds` prop 전달.
- Test: `apps/web/test/LampModel.test.tsx` (신규), `apps/web/test/LampScene.test.tsx` 수정(drei mock에 `Html`, `useGLTF` 추가).

**Interfaces:**
- `LampModelProps`에 `itemIds: [ItemId|null, ItemId|null, ItemId|null]` 추가(필수). `SimulatePanel`의 `labels`와 같은 방식으로 `draft.items.find(switchIndex===i)?.id ?? null`.
- `GltfLampModel`: `useGLTF(LAMP_GLB_URL)` (`export const LAMP_GLB_URL = '/models/lamp.glb'`), `useMemo(() => SkeletonUtils.clone(gltf.scene))`, `useLayoutEffect`로 props 변경마다 `applyLampPose`. `<primitive object={scene} />`. `Tilt` 뼈 아래에 `spotLight`(target은 Tilt 자식, 로컬 (0, 0.6, 0)) — `intensity = ledToIntensity(led) * 4`, `angle 0.55`, `penumbra 0.4`, `color '#FFDDB0'`, `distance 3`. 뼈에 spotLight를 붙이려면 `useLayoutEffect`에서 `tilt.add(light)`, cleanup에서 `remove`.
- 라벨: drei `<Html center distanceFactor={1.2} style={{pointerEvents:'none'}}>`로 받침판 i 위 `(PAD_X[i], 0.03, 0.12)`에 `itemLabels[i]`(빈 문자열이면 생략), OLED 글자는 `(0, 0.045, -0.125)`에 모노스페이스 `oledText`… **단, `oledText`는 `LampScene`이 이미 오버레이로 보여주므로 3D OLED에는 그리지 않는다**(중복 회피). OLED 화면 메시는 그대로 둔다.
- `LampScene`: `camera={{ position: zoomed ? [0.55, 0.45, 0.85] : [1.15, 0.85, 1.75], fov: 40 }}`, `OrbitControls target={[0.12, 0.18, -0.05]} minDistance={0.5} maxDistance={3}`, `ambientLight 0.5`, `directionalLight position [1, 2.5, 1.5] intensity 1.2`. `useGLTF.preload(LAMP_GLB_URL)`를 `GltfLampModel` 모듈에서 호출(`typeof window !== 'undefined'` 가드).
- ErrorBoundary: 작은 클래스 컴포넌트 `GlbErrorBoundary`를 `LampModel.tsx` 안에 둔다. `componentDidCatch`에서 `console.warn('lamp.glb 로딩 실패, 기본 모델로 표시')` 한 번.

- [ ] **Step 1: 실패하는 테스트** `test/LampModel.test.tsx`:
  - drei를 mock: `useGLTF`는 `{ scene }`을 돌려주고(세 객체 가짜 장면, `Bone` 이름 `Tilt` 포함), `Html: () => null`. fiber mock은 기존 LampScene 테스트와 같게 하되 `useThree`는 필요 없음. R3F 엘리먼트(`<primitive>`, `<spotLight>`)는 jsdom에서 렌더되지 않으므로 **컴포넌트 렌더 테스트 대신** `LampModel`을 `renderToString`으로 돌려 예외가 없고, `useGLTF`가 던지면(`throw new Error('404')`) 폴백 문자열(프리미티브 모델의 `name="Pan_Pivot"`)이 나오는지 확인한다. 또 `GlbErrorBoundary`를 직접 렌더해 자식이 던질 때 fallback을 그리는지 검증.
- [ ] **Step 2: 실패 확인.**
- [ ] **Step 3: 구현** (위 인터페이스대로). `LampScene.test.tsx`의 drei mock에 `Html: () => null, useGLTF: Object.assign(() => ({ scene: new Group() }), { preload: () => {} })` 추가.
- [ ] **Step 4: 전체 웹 테스트·타입·린트** — `pnpm --filter ./apps/web test`, `pnpm --filter ./apps/web exec tsc --noEmit`, `pnpm lint`.
- [ ] **Step 5: Commit** `feat(sim): drive the Blender lamp glb from behavior keyframes with primitive fallback`

---

### Task 4: 시각 보정 (컨트롤러가 Orca 브라우저로 확인)

구현자는 건너뛴다. 컨트롤러가 `http://localhost:3000/simulate`에서 확인할 항목:
- 1단계 `ITEM_MISSING_KEYS`: 헤드가 받침판 쪽(앞)을 보고, 지갑→열쇠로 팬이 왼쪽/오른쪽 올바르게 돈다. 틀리면 `applyLampPose`의 부호를 뒤집고 테스트 기대값도 수정.
- 틸트 110°에서 헤드가 아래로 숙인다.
- 문 열림 시 문이 바깥쪽으로 70° 열리고 사람이 보인다.
- 카메라 기본/확대 구도, 휴대폰 폭 390.

---

### Task 5: 문서

**Files:**
- Modify: `docs/02-design/features/departure-assistant-lamp.design.md` §5.6 — "Blender 작업 규칙"의 이름을 실제 모델 이름(아마추어 `LampRig` 뼈 `Pan`/`Tilt`, `Item_wallet|keys|umbrella`, `Pad0..2`, `PadLed0..2`, `DoorPivot`, `OledScreen`, `Person`)으로 바꾸고, 내보내기 줄을 `tools/export-lamp-glb.sh`(Draco 없음, 애니메이션 없음)로, R3F 연결 줄을 `applyLampPose`/`GltfLampModel`/폴백으로 갱신. §5 표의 `LampScene, LampModel` 행에 "2차 glb 완료(2026-11-25)".
- Modify: `apps/web/CLAUDE.md` — 시뮬레이션 항목에 "3D 모델은 `hardware/lamp.blend`가 원본. 수정 후 `tools/export-lamp-glb.sh`로 glb 재생성. 노드 이름은 `lib/gltfPose.ts` 상수와 맞춘다" 추가.
- Modify: `docs/superpowers/plans/README.md` — Plan 6 행 추가(B 트랙).
- Modify: `hardware/mechanics.md` — 맨 아래에 "3D 모델: `lamp.blend`(Blender 5.3). 파츠 이름 표는 설계서 §5.6" 한 줄.

- [ ] Step 1: 위 수정. Step 2: Commit `docs(sim): glTF lamp model pipeline and node names`.
