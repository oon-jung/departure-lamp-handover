import type { ItemId } from '@lamp/schema';
import type { Light, Material, Mesh, MeshStandardMaterial, Object3D } from 'three';
import { doorToRad, ledToIntensity, panToRad, tiltToRad } from './pose';

/** 받침판 0·1·2의 three x 좌표 (lamp.blend 실측). */
export const PAD_X = [-0.38, 0, 0.38] as const;
export const ITEM_MODEL_NAMES = {
  wallet: 'Item_wallet',
  keys: 'Item_keys',
  umbrella: 'Item_umbrella',
} as const;
export const GLOW_NAMES = ['Bulb', 'LedRing', 'ShadeInner', 'LightBeam'] as const;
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
/** 틸트 rest(서보 90°)에서 머리가 책상 쪽으로 숙이는 기본 각. 블렌더 대기 포즈(0.31 rad)보다 더 숙여 책상 앞쪽을 본다(0.7 rad ≈ 40°). 서보 110°면 받침판에 닿는다. */
export const TILT_REST_RAD = 0.7;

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

/**
 * useGLTF 캐시의 재질은 복제본끼리 공유되므로, 포즈가 바꾸는 발광 재질만 복제본 전용으로 만든다.
 * SkeletonUtils.clone 직후 한 번 호출한다.
 */
export function cloneLampMaterials(scene: Object3D): void {
  for (const name of [...GLOW_NAMES, ...PAD_LED_NAMES]) {
    const m = firstMesh(scene.getObjectByName(name));
    if (!m) continue;
    m.material = Array.isArray(m.material)
      ? m.material.map((x: Material) => x.clone())
      : m.material.clone();
  }
}

/** 복제된 glb 장면에 포즈를 쓴다. 노드가 없으면 조용히 건너뛴다. */
export function applyLampPose(scene: Object3D, pose: LampPose): void {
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
  for (const name of GLOW_NAMES) {
    const mat = standardMaterial(scene.getObjectByName(name));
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
