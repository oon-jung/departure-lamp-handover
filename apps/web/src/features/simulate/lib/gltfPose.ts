import type { ItemId } from '@lamp/schema';
import { Group } from 'three';
import type { Light, Material, Mesh, MeshStandardMaterial, Object3D } from 'three';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { doorToRad, ledToIntensity, panToRad, tiltToRad } from './pose';

/** 받침판 0·1·2의 three x 좌표 (lamp.blend 실측). */
export const PAD_X = [-0.38, 0, 0.38] as const;
export const ITEM_MODEL_NAMES = {
  wallet: 'Item_wallet',
  keys: 'Item_keys',
  umbrella: 'Item_umbrella',
} as const;
/** LED 세기에 따라 발광하는 메시. 노드 이름(옛 램프) 또는 재질 이름(새 램프 `lamp-arm.glb`)으로 찾는다. */
export const GLOW_NAMES = ['Bulb', 'LedRing', 'ShadeInner', 'LightBeam'] as const;
export const GLOW_MATERIALS = GLOW_NAMES;
/**
 * `lamp.glb`(방·받침판·물건·문·사람)에서 떼어내는 옛 램프 노드. 램프 본체는 `lamp-arm.glb`가 대신한다.
 * `OLED_*` 글자 객체는 `userData.lampOledText`로 찾아 함께 뗀다.
 */
export const LEGACY_LAMP_NODES = ['LampRig', 'OledScreen', 'OledStand'] as const;
export const PAD_LED_NAMES = ['PadLed0', 'PadLed1', 'PadLed2'] as const;
/** PadLed 켜짐 세기. */
export const PAD_LED_EMISSIVE = 3;
/** GltfLampModel이 Tilt 뼈 아래에 붙이는 스포트라이트 이름과 최대 세기. */
export const LAMP_SPOT_NAME = 'LampSpot';
export const SPOT_INTENSITY = 4;
/** 문이 열렸을 때 사람이 서는 자리 (블렌더 애니메이션 frame 932 위치를 three 좌표로). */
export const PERSON_AT_DOOR = [1.35, -0.9, 0] as const;

/**
 * 블렌더 모델의 회전 부호. 램프 머리는 +Z(받침판 쪽)를 보고, 받침판 0은 x<0에 있다.
 * three에서 +Y 회전은 +Z를 +X 쪽으로 돌리므로 slot 0(panToRad>0)을 보려면 부호를 뒤집는다.
 * 문은 블렌더 애니메이션에서 Z -1.2 rad로 열린다(three Y 음수).
 */
const PAN_SIGN = -1;
const DOOR_SIGN = -1;
/**
 * 틸트 rest(서보 90°)에서 머리가 숙이는 기본 각. lamp-arm.glb의 머리는 책상에서 0.17 m 높이라
 * 조금만 숙인다(0.2 rad ≈ 11°): 대기 중에는 거의 정면(사용자 쪽)을 보고, 서보 110°(`tilt.down`)에서
 * 빛이 받침판(x ±0.38)에 닿는다. 옛 램프(머리 높이 0.45 m)는 0.7 rad이었다.
 */
export const TILT_REST_RAD = 0.2;

type Slots<T> = [T, T, T];

export interface LampPose {
  pan: number;
  tilt: number;
  led: number;
  remaining: Slots<boolean>;
  doorOpen: boolean;
  itemIds: Slots<ItemId | null>;
}

/** 받침판 i에 쓸 모델 노드 이름. 같은 모델은 한 번만, 없으면 null(기본 상자). */
export function resolveItemModels(itemIds: LampPose['itemIds']): Slots<string | null> {
  const used = new Set<string>();
  return itemIds.map((id) => {
    if (id === null || !(id in ITEM_MODEL_NAMES)) return null;
    const name = ITEM_MODEL_NAMES[id as keyof typeof ITEM_MODEL_NAMES];
    if (used.has(name)) return null;
    used.add(name);
    return name;
  }) as Slots<string | null>;
}

function firstMesh(obj: Object3D | undefined): Mesh | undefined {
  if (!obj) return undefined;
  let found: Mesh | undefined;
  obj.traverse((o) => {
    if (!found && (o as Mesh).isMesh) found = o as Mesh;
  });
  return found;
}

function standardMaterial(obj: Object3D | undefined): MeshStandardMaterial | undefined {
  const m = firstMesh(obj);
  if (!m) return undefined;
  const mat = Array.isArray(m.material) ? m.material[0] : m.material;
  return mat && 'emissiveIntensity' in mat ? (mat as MeshStandardMaterial) : undefined;
}

/** 처음 본 값을 userData에 저장해 두고 그 값을 돌려준다. */
function remember(store: Record<string, unknown>, key: string, initial: number): number {
  if (typeof store[key] !== 'number') store[key] = initial;
  return store[key] as number;
}

function materialName(m: Mesh): string {
  const mat = Array.isArray(m.material) ? m.material[0] : m.material;
  return mat?.name ?? '';
}

/** 발광 메시 전부. 새 램프의 LED 비드 12개는 노드 이름이 `LedBead*`이지만 재질이 `LedRing`이다. */
export function glowMeshes(scene: Object3D): Mesh[] {
  const names = new Set<string>(GLOW_NAMES);
  const found: Mesh[] = [];
  scene.traverse((o) => {
    const m = o as Mesh;
    if (m.isMesh && (names.has(m.name) || names.has(materialName(m)))) found.push(m);
  });
  return found;
}

/**
 * useGLTF 캐시의 재질은 복제본끼리 공유되므로, 포즈가 바꾸는 발광 재질만 복제본 전용으로 만든다.
 * 같은 재질을 쓰는 메시(LED 비드 12개)는 복제본 하나를 함께 쓴다. 장면을 합친 직후 한 번 호출한다.
 */
export function cloneLampMaterials(scene: Object3D): void {
  const shared = new Map<Material, Material>();
  const cloneOne = (mat: Material) => {
    let c = shared.get(mat);
    if (!c) {
      c = mat.clone();
      shared.set(mat, c);
    }
    return c;
  };
  const targets = [...glowMeshes(scene)];
  for (const name of PAD_LED_NAMES) {
    const m = firstMesh(scene.getObjectByName(name));
    if (m) targets.push(m);
  }
  for (const m of targets) {
    m.material = Array.isArray(m.material) ? m.material.map(cloneOne) : cloneOne(m.material);
  }
}

/** 발광 재질 복제본을 해제한다. 지오메트리는 캐시와 공유라 건드리지 않는다. */
export function disposeLampMaterials(scene: Object3D): void {
  const seen = new Set<Material>();
  const targets = [...glowMeshes(scene)];
  for (const name of PAD_LED_NAMES) {
    const m = firstMesh(scene.getObjectByName(name));
    if (m) targets.push(m);
  }
  for (const m of targets) {
    for (const mat of Array.isArray(m.material) ? m.material : [m.material]) {
      if (seen.has(mat)) continue;
      seen.add(mat);
      mat.dispose();
    }
  }
}

/**
 * 두 glb를 한 장면으로 합친다. `environment`(lamp.glb)에서 옛 램프를 떼고 `arm`(lamp-arm.glb)의 램프 본체를 넣는다.
 * 둘 다 Blender 원점이 같아(받침판 z≈0, 램프 Root z=-0.25) 그대로 겹친다. 캐시 원본은 복제만 하고 바꾸지 않는다.
 */
export function composeLampScene(environment: Object3D, arm: Object3D): Group {
  const env = cloneSkinned(environment);
  const legacy: Object3D[] = [];
  env.traverse((o) => {
    if ((LEGACY_LAMP_NODES as readonly string[]).includes(o.name) || o.userData.lampOledText) {
      legacy.push(o);
    }
  });
  for (const node of legacy) node.parent?.remove(node);

  const group = new Group();
  group.name = 'LampScene';
  group.add(env, cloneSkinned(arm));
  cloneLampMaterials(group);
  return group;
}

/** 복제된 glb 장면에 포즈를 쓴다. 노드가 없으면 조용히 건너뛴다. */
export function applyLampPose(scene: Object3D, pose: LampPose, animatedEntry = false): void {
  const pan = scene.getObjectByName('Pan');
  if (pan) {
    const base = remember(pan.userData, 'restRotY', pan.rotation.y);
    pan.rotation.y = base + PAN_SIGN * panToRad(pose.pan);
  }
  const tilt = scene.getObjectByName('Tilt');
  if (tilt) {
    const base = remember(tilt.userData, 'restRotX', tilt.rotation.x);
    tilt.rotation.x = base + TILT_REST_RAD + tiltToRad(pose.tilt);
  }

  const models = resolveItemModels(pose.itemIds);
  for (const name of Object.values(ITEM_MODEL_NAMES)) {
    const node = scene.getObjectByName(name);
    if (!node) continue;
    const slot = models.indexOf(name);
    if (slot === -1) {
      node.visible = false;
      continue;
    }
    node.position.x = PAD_X[slot];
    node.visible = pose.remaining[slot];
  }

  const level = ledToIntensity(pose.led);
  for (const mesh of glowMeshes(scene)) {
    const mat = standardMaterial(mesh);
    if (!mat) continue;
    const base = remember(mat.userData, 'baseEmissive', mat.emissiveIntensity);
    mat.emissiveIntensity = base * level;
  }
  const spot = scene.getObjectByName(LAMP_SPOT_NAME) as Light | undefined;
  if (spot?.isLight) spot.intensity = level * SPOT_INTENSITY;
  const beam = scene.getObjectByName('LightBeam');
  if (beam) beam.visible = level > 0;

  PAD_LED_NAMES.forEach((name, i) => {
    const mat = standardMaterial(scene.getObjectByName(name));
    if (mat) mat.emissiveIntensity = pose.remaining[i] ? PAD_LED_EMISSIVE : 0;
  });

  if (animatedEntry) return;
  const door = scene.getObjectByName('DoorPivot');
  if (door) {
    const base = remember(door.userData, 'restRotY', door.rotation.y);
    door.rotation.y = base + DOOR_SIGN * doorToRad(pose.doorOpen);
  }

  const person = scene.getObjectByName('Person');
  if (person) {
    person.visible = pose.doorOpen;
    if (pose.doorOpen) {
      // glb는 frame 1 상태(scale 0.001, 문 밖)로 내보내지므로 크기와 자리를 다시 쓴다.
      person.scale.setScalar(1);
      person.position.set(...PERSON_AT_DOOR);
    }
  }
}

/**
 * 홈의 컴팩트 무대(studio)에서 숨기는 환경 노드. 램프·받침판·물건은 남긴다.
 * 벽은 `WallBack`/`WallLeft`만 가리킨다. 접두사 `Wall`로 쓰면 지갑(`WalletBody`)까지 사라진다.
 * 바닥까지 늘어지는 전원선(`WallCable`)은 바닥이 없는 무대에서는 숨긴다.
 */
export const STUDIO_HIDDEN_NODES =
  /^(Console|Door|Floor$|Frame|Wall(Back|Left|Cable)$|Leaf|Pot$|Person$|OutsideLight$|ReedSwitch$)/;
