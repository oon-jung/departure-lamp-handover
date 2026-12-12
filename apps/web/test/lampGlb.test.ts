// @vitest-environment node
// GLTFLoader의 GLB 헤더 파싱은 jsdom의 ArrayBuffer 영역에서 깨지므로 Node 환경에서 돌린다.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  Bone,
  Quaternion,
  Vector3,
  type MeshStandardMaterial,
  type Object3D,
  type SkinnedMesh,
} from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import {
  ITEM_MODEL_NAMES,
  LEGACY_LAMP_NODES,
  PAD_LED_NAMES,
  PAD_X,
  applyLampPose,
  composeLampScene,
  glowMeshes,
  type LampPose,
} from '@/features/simulate/lib/gltfPose';

// 커밋된 public/models/*.glb를 실제로 읽어, 코드가 이름으로 찾는 노드가 모델에 있고
// 서보 각도가 받침판을 향하는지 확인한다. 모델을 다시 내보내면 이 테스트가 이름 변경을 잡는다.
// lamp.glb = 방·받침판·물건·문·사람(+입장 애니메이션), lamp-arm.glb = 램프 본체(관절 팔).
const ENV_GLB = resolve(process.cwd(), 'public/models/lamp.glb'); // vitest cwd = apps/web
const ARM_GLB = resolve(process.cwd(), 'public/models/lamp-arm.glb');

async function loadGltf(path: string): Promise<GLTF> {
  const buf = readFileSync(path);
  const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
  return new Promise<GLTF>((resolveGltf, reject) =>
    new GLTFLoader().parse(ab as ArrayBuffer, '', resolveGltf, reject),
  );
}

async function loadSources(): Promise<{ env: GLTF; arm: GLTF }> {
  const [env, arm] = await Promise.all([loadGltf(ENV_GLB), loadGltf(ARM_GLB)]);
  return { env, arm };
}

async function loadScene(): Promise<Object3D> {
  const { env, arm } = await loadSources();
  return composeLampScene(env.scene, arm.scene);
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

function countByName(scene: Object3D, name: string): number {
  let n = 0;
  scene.traverse((o) => {
    if (o.name === name) n++;
  });
  return n;
}

describe('composeLampScene(lamp.glb, lamp-arm.glb)', () => {
  it('keeps the environment nodes and takes the lamp from lamp-arm.glb only', async () => {
    const scene = await loadScene();
    const required = [
      'Pan',
      'Tilt',
      'DoorPivot',
      'Person',
      'OledScreen',
      'ArmHeadShell',
      'ArduinoBoard',
      'ServoBase',
      'LedBead0',
      'LedBead11',
      'WallCable',
      'Pad0',
      'Pad2',
      ...Object.values(ITEM_MODEL_NAMES),
      ...PAD_LED_NAMES,
    ];
    for (const name of required) expect(scene.getObjectByName(name), name).toBeTruthy();
    expect(scene.getObjectByName('Pan')).toBeInstanceOf(Bone);
    expect(scene.getObjectByName('Tilt')).toBeInstanceOf(Bone);
    // 옛 램프(ShadeOuter 등)와 OLED 글자 객체는 떼어내고, 뼈·OLED는 새 램프 것 하나만 남는다.
    for (const name of ['ShadeOuter', 'LampBase', 'LightBeam', 'OLED_Wallet', 'Label_wallet']) {
      expect(scene.getObjectByName(name), name).toBeUndefined();
    }
    for (const name of ['Pan', 'Tilt', 'LampRig', 'OledScreen', 'Bulb']) {
      expect(countByName(scene, name), name).toBe(1);
    }
    expect(LEGACY_LAMP_NODES).toContain('LampRig');
  });

  it('finds the glow meshes by material: bulb, lens and 12 LED beads', async () => {
    const scene = await loadScene();
    const names = glowMeshes(scene)
      .map((m) => m.name)
      .sort();
    expect(names).toContain('Bulb');
    expect(names).toContain('ArmLens');
    expect(names.filter((n) => n.startsWith('LedBead'))).toHaveLength(12);
  });

  it('dims every glow material to 0 at led 0 and restores it at led 100', async () => {
    const scene = await loadScene();
    const mats = () => glowMeshes(scene).map((m) => m.material as MeshStandardMaterial);
    applyLampPose(scene, { ...rest, led: 0 });
    for (const m of mats()) expect(m.emissiveIntensity).toBe(0);
    applyLampPose(scene, { ...rest, led: 100 });
    for (const m of mats()) expect(m.emissiveIntensity).toBeGreaterThan(0);
    // LED 비드 12개는 복제된 재질 하나를 함께 쓴다(세기 조절 한 번에).
    const beads = glowMeshes(scene).filter((m) => m.name.startsWith('LedBead'));
    expect(new Set(beads.map((m) => m.material)).size).toBe(1);
  });

  it('aims the beam at pad 0 for servo pan 50 / tilt 110 and at pad 2 for pan 130', async () => {
    const scene = await loadScene();
    applyLampPose(scene, { ...rest, pan: 50, tilt: 110 });
    const left = beamHitsDesk(scene);
    expect(left.x).toBeLessThan(-0.2);
    expect(Math.abs(left.x - PAD_X[0])).toBeLessThan(0.15);
    expect(left.z).toBeGreaterThan(-0.1);
    expect(left.z).toBeLessThan(0.3);

    applyLampPose(scene, { ...rest, pan: 130, tilt: 110 });
    const right = beamHitsDesk(scene);
    expect(right.x).toBeGreaterThan(0.2);
    expect(Math.abs(right.x - PAD_X[2])).toBeLessThan(0.15);
  });

  it('moves the skinned lamp head when the bones turn', async () => {
    const scene = await loadScene();
    const head = scene.getObjectByName('ArmHeadShell') as SkinnedMesh;
    expect(head.isSkinnedMesh).toBe(true);
    const at = (pan: number) => {
      applyLampPose(scene, { ...rest, pan });
      scene.updateMatrixWorld(true);
      head.skeleton.update();
      return head.localToWorld(head.applyBoneTransform(0, new Vector3()));
    };
    const a = at(50);
    const b = at(130);
    expect(a.distanceTo(b)).toBeGreaterThan(0.02);
  });

  it('keeps the useGLTF sources untouched: pose writes go to the composed clone only', async () => {
    const { env, arm } = await loadSources();
    const bulb = arm.scene.getObjectByName('Bulb') as SkinnedMesh;
    const sourceEmissive = (bulb.material as MeshStandardMaterial).emissiveIntensity;
    const copy = composeLampScene(env.scene, arm.scene);
    applyLampPose(copy, { ...rest, pan: 50, led: 0, remaining: [false, false, false] });
    expect(arm.scene.getObjectByName('Pan')!.rotation.y).toBe(0);
    expect(env.scene.getObjectByName('LampRig'), 'env source keeps its old lamp').toBeTruthy();
    expect(env.scene.getObjectByName('Item_wallet')!.visible).toBe(true);
    expect(copy.getObjectByName('Item_wallet')!.visible).toBe(false);
    // 발광 재질은 복제본에서만 0이 되고 원본 세기는 그대로다.
    expect((bulb.material as MeshStandardMaterial).emissiveIntensity).toBe(sourceEmissive);
    const copyBulb = copy.getObjectByName('Bulb') as SkinnedMesh;
    expect((copyBulb.material as MeshStandardMaterial).emissiveIntensity).toBe(0);
  });
});

it('ships the synchronized authored motion and display timeline in lamp.glb', async () => {
  const bytes = readFileSync(ENV_GLB);
  const json = JSON.parse(bytes.toString('utf8', 20, 20 + bytes.readUInt32LE(12)));
  expect(json.animations).toHaveLength(1);
  const names = json.animations[0].channels.map(
    (channel: { target: { node: number } }) => json.nodes[channel.target.node].name,
  );
  for (const name of ['Pan', 'Tilt', 'DoorPivot', 'Person', ...Object.values(ITEM_MODEL_NAMES)]) {
    expect(names).toContain(name);
  }
  const timeline = JSON.parse(json.scenes[0].extras.lampTimeline);
  expect(timeline.frames).toHaveLength(1794);
  expect(timeline.frames.some((frame: unknown[]) => frame.includes('Wallet'))).toBe(true);
});

it('lamp-arm.glb has the Root/Pan/Tilt rig and no animation of its own', () => {
  const bytes = readFileSync(ARM_GLB);
  const json = JSON.parse(bytes.toString('utf8', 20, 20 + bytes.readUInt32LE(12)));
  expect(json.animations ?? []).toHaveLength(0);
  expect(json.skins).toHaveLength(1);
  expect(json.skins[0].joints.map((j: number) => json.nodes[j].name)).toEqual([
    'Root',
    'Pan',
    'Tilt',
  ]);
  expect(bytes.length).toBeLessThan(2 * 1024 * 1024);
});
