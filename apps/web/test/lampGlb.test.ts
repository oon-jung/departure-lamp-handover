// @vitest-environment node
// GLTFLoader의 GLB 헤더 파싱은 jsdom의 ArrayBuffer 영역에서 깨지므로 Node 환경에서 돌린다.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { Bone, Quaternion, Vector3, type Object3D, type SkinnedMesh } from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import {
  GLOW_NAMES,
  ITEM_MODEL_NAMES,
  PAD_LED_NAMES,
  PAD_X,
  applyLampPose,
  cloneLampMaterials,
  type LampPose,
} from '@/features/simulate/lib/gltfPose';

// 커밋된 public/models/lamp.glb를 실제로 읽어, 코드가 이름으로 찾는 노드가 모델에 있고
// 서보 각도가 받침판을 향하는지 확인한다. 모델을 다시 내보내면 이 테스트가 이름 변경을 잡는다.
const GLB = resolve(process.cwd(), 'public/models/lamp.glb'); // vitest cwd = apps/web

async function loadScene(): Promise<Object3D> {
  const buf = readFileSync(GLB);
  const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
  const gltf = await new Promise<GLTF>((resolve, reject) =>
    new GLTFLoader().parse(ab as ArrayBuffer, '', resolve, reject),
  );
  const scene = clone(gltf.scene);
  cloneLampMaterials(scene);
  return scene;
}

const rest: LampPose = {
  pan: 90,
  tilt: 90,
  led: 0,
  remaining: [true, true, true],
  doorOpen: false,
  itemIds: ['wallet', 'keys', 'umbrella'],
};

/** Tilt 뼈 로컬 +Y(갓 방향)가 책상면(y=0)과 만나는 (x, z). */
function beamHitsDesk(scene: Object3D): { x: number; z: number } {
  scene.updateMatrixWorld(true);
  const tilt = scene.getObjectByName('Tilt')!;
  const head = tilt.getWorldPosition(new Vector3());
  const dir = new Vector3(0, 1, 0).applyQuaternion(tilt.getWorldQuaternion(new Quaternion()));
  const k = -head.y / dir.y;
  return { x: head.x + k * dir.x, z: head.z + k * dir.z };
}

describe('public/models/lamp.glb', () => {
  it('contains every node the pose mapper looks up', async () => {
    const scene = await loadScene();
    const required = [
      'Pan',
      'Tilt',
      'DoorPivot',
      'Person',
      'OledScreen',
      ...Object.values(ITEM_MODEL_NAMES),
      ...GLOW_NAMES,
      ...PAD_LED_NAMES,
    ];
    for (const name of required) expect(scene.getObjectByName(name), name).toBeTruthy();
    expect(scene.getObjectByName('Pan')).toBeInstanceOf(Bone);
    expect(scene.getObjectByName('Tilt')).toBeInstanceOf(Bone);
    // 코드가 그리는 글자와 겹치는 블렌더 글자 객체는 내보내지 않는다.
    expect(scene.getObjectByName('Label_wallet')).toBeUndefined();
    expect(scene.getObjectByName('OLED_Wallet')).toBeUndefined();
  });

  it('aims the beam at pad 0 for servo pan 50 / tilt 110 and at pad 2 for pan 130', async () => {
    const scene = await loadScene();
    applyLampPose(scene, { ...rest, pan: 50, tilt: 110 });
    const left = beamHitsDesk(scene);
    expect(left.x).toBeLessThan(-0.2);
    // 틸트 rest 0.7 rad에서 빛이 받침판 앞쪽 가장자리(약 -0.25)에 닿는다. 받침판 폭 0.2 안.
    expect(Math.abs(left.x - PAD_X[0])).toBeLessThan(0.15);
    expect(left.z).toBeGreaterThan(-0.1);
    expect(left.z).toBeLessThan(0.3);

    applyLampPose(scene, { ...rest, pan: 130, tilt: 110 });
    const right = beamHitsDesk(scene);
    expect(right.x).toBeGreaterThan(0.2);
    expect(Math.abs(right.x - PAD_X[2])).toBeLessThan(0.15);
  });

  it('moves the skinned shade when the bones turn', async () => {
    const scene = await loadScene();
    const shade = scene.getObjectByName('ShadeOuter') as SkinnedMesh;
    expect(shade.isSkinnedMesh).toBe(true);
    const at = (pan: number) => {
      applyLampPose(scene, { ...rest, pan });
      scene.updateMatrixWorld(true);
      shade.skeleton.update();
      return shade.localToWorld(shade.applyBoneTransform(0, new Vector3()));
    };
    const a = at(50);
    const b = at(130);
    expect(a.distanceTo(b)).toBeGreaterThan(0.02);
  });

  it('keeps the useGLTF source untouched: pose writes go to the clone only', async () => {
    const buf = readFileSync(GLB);
    const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
    const gltf = await new Promise<GLTF>((resolve, reject) =>
      new GLTFLoader().parse(ab as ArrayBuffer, '', resolve, reject),
    );
    const copy = clone(gltf.scene);
    cloneLampMaterials(copy);
    applyLampPose(copy, { ...rest, pan: 50, led: 100, remaining: [false, false, false] });
    expect(gltf.scene.getObjectByName('Pan')!.rotation.y).toBe(0);
    expect(gltf.scene.getObjectByName('Item_wallet')!.visible).toBe(true);
    expect(copy.getObjectByName('Item_wallet')!.visible).toBe(false);
  });
});
