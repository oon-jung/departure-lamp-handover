import { beforeEach, describe, expect, it } from 'vitest';
import {
  Bone,
  BoxGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  Quaternion,
  SpotLight,
  Vector3,
} from 'three';
import {
  GLOW_NAMES,
  LAMP_SPOT_NAME,
  PAD_LED_EMISSIVE,
  PAD_X,
  PERSON_AT_DOOR,
  SPOT_INTENSITY,
  applyLampPose,
  cloneLampMaterials,
  resolveItemModels,
  type LampPose,
  TILT_REST_RAD,
} from '@/features/simulate/lib/gltfPose';
import { doorToRad, panToRad, tiltToRad } from '@/features/simulate/lib/pose';

const TILT_REST_X = Math.PI / 2; // glb의 Tilt 뼈 rest 회전(X 90°)

function mesh(name: string, emissiveIntensity = 1): Mesh {
  const m = new Mesh(new BoxGeometry(), new MeshStandardMaterial({ emissiveIntensity }));
  m.name = name;
  (m.material as MeshStandardMaterial).name = name;
  return m;
}

function fakeLampScene(): Group {
  const scene = new Group();
  const root = new Bone();
  root.name = 'Root';
  const pan = new Bone();
  pan.name = 'Pan';
  const tilt = new Bone();
  tilt.name = 'Tilt';
  tilt.rotation.x = TILT_REST_X;
  root.add(pan);
  pan.add(tilt);
  scene.add(root);
  scene.add(mesh('Bulb', 9.5), mesh('LedRing', 2.7), mesh('ShadeInner'), mesh('LightBeam'));
  for (const i of [0, 1, 2]) scene.add(mesh(`PadLed${i}`, 1.35));
  for (const n of ['Item_wallet', 'Item_keys', 'Item_umbrella']) {
    const item = new Group();
    item.name = n;
    item.position.set(0, 0.012, 0.02);
    item.add(mesh(`${n}_body`));
    scene.add(item);
  }
  const door = new Group();
  door.name = 'DoorPivot';
  scene.add(door);
  const person = new Group();
  person.name = 'Person';
  person.scale.setScalar(0.001);
  scene.add(person);
  return scene;
}

const rest: LampPose = {
  pan: 90,
  tilt: 90,
  led: 100,
  remaining: [true, true, true],
  doorOpen: false,
  itemIds: ['wallet', 'keys', 'umbrella'],
};

let scene: Group;
const byName = (n: string): Object3D => scene.getObjectByName(n)!;
const mat = (n: string) => (byName(n) as Mesh).material as MeshStandardMaterial;

beforeEach(() => {
  scene = fakeLampScene();
});

describe('applyLampPose', () => {
  it('rotates Pan around Y (toward slot 0 on the -x side) and Tilt around X on top of its rest', () => {
    applyLampPose(scene, { ...rest, pan: 50, tilt: 110 });
    // 받침판 0(x<0)을 보려면 +Z를 보던 머리가 -X 쪽으로 돌아야 하므로 요 각도는 음수.
    expect(byName('Pan').rotation.y).toBeCloseTo(-panToRad(50));
    expect(byName('Pan').rotation.y).toBeLessThan(0);
    expect(byName('Tilt').rotation.x).toBeCloseTo(TILT_REST_X + TILT_REST_RAD + tiltToRad(110));
    // 다시 적용해도 rest가 누적되지 않는다.
    applyLampPose(scene, { ...rest, pan: 90, tilt: 90 });
    expect(byName('Pan').rotation.y).toBeCloseTo(0);
    expect(byName('Tilt').rotation.x).toBeCloseTo(TILT_REST_X + TILT_REST_RAD);
  });

  it('turns the head toward pad 0 in world space when pan is the slot-0 angle', () => {
    applyLampPose(scene, { ...rest, pan: 50 });
    scene.updateMatrixWorld(true);
    const forward = new Vector3(0, 0, 1).applyQuaternion(
      byName('Pan').getWorldQuaternion(new Quaternion()),
    );
    expect(Math.sign(forward.x)).toBe(Math.sign(PAD_X[0]));
  });

  it('shows only remaining items, placed on their pads', () => {
    applyLampPose(scene, {
      ...rest,
      itemIds: ['keys', 'wallet', null],
      remaining: [true, false, true],
    });
    expect(byName('Item_keys').visible).toBe(true);
    expect(byName('Item_keys').position.x).toBeCloseTo(PAD_X[0]);
    expect(byName('Item_wallet').visible).toBe(false);
    expect(byName('Item_wallet').position.x).toBeCloseTo(PAD_X[1]);
    expect(byName('Item_umbrella').visible).toBe(false);
  });

  it('scales glow materials by led and keeps the base value', () => {
    applyLampPose(scene, { ...rest, led: 50 });
    expect(mat('Bulb').emissiveIntensity).toBeCloseTo(9.5 * 0.5);
    expect(mat('LedRing').emissiveIntensity).toBeCloseTo(2.7 * 0.5);
    applyLampPose(scene, { ...rest, led: 0 });
    for (const n of GLOW_NAMES) expect(mat(n).emissiveIntensity).toBe(0);
    expect(byName('LightBeam').visible).toBe(false);
    applyLampPose(scene, { ...rest, led: 100 });
    expect(mat('Bulb').emissiveIntensity).toBeCloseTo(9.5);
    expect(byName('LightBeam').visible).toBe(true);
  });

  it('sets the spotlight under Tilt from led, and to 0 when off', () => {
    const spot = new SpotLight();
    spot.name = LAMP_SPOT_NAME;
    byName('Tilt').add(spot);
    applyLampPose(scene, { ...rest, led: 50 });
    expect(spot.intensity).toBeCloseTo(SPOT_INTENSITY * 0.5);
    applyLampPose(scene, { ...rest, led: 0 });
    expect(spot.intensity).toBe(0);
  });

  it('lights pad LEDs for remaining items and opens the door with the person', () => {
    applyLampPose(scene, { ...rest, remaining: [false, true, false], doorOpen: true });
    expect(mat('PadLed0').emissiveIntensity).toBe(0);
    expect(mat('PadLed1').emissiveIntensity).toBe(PAD_LED_EMISSIVE);
    expect(mat('PadLed2').emissiveIntensity).toBe(0);
    // 블렌더 애니메이션에서 문은 Z(three Y) 음수 방향으로 열린다.
    expect(byName('DoorPivot').rotation.y).toBeCloseTo(-doorToRad(true));
    const person = byName('Person');
    expect(person.visible).toBe(true);
    expect(person.scale.x).toBe(1);
    expect(person.position.toArray()).toEqual([...PERSON_AT_DOOR]);

    applyLampPose(scene, { ...rest, doorOpen: false });
    expect(byName('DoorPivot').rotation.y).toBeCloseTo(0);
    expect(byName('Person').visible).toBe(false);
  });

  it('writes only to the scene it is given', () => {
    const other = fakeLampScene();
    cloneLampMaterials(scene);
    applyLampPose(scene, { ...rest, pan: 50, led: 0, doorOpen: true });
    expect(other.getObjectByName('Pan')!.rotation.y).toBe(0);
    expect(other.getObjectByName('DoorPivot')!.rotation.y).toBe(0);
    const otherBulb = (other.getObjectByName('Bulb') as Mesh).material as MeshStandardMaterial;
    expect(otherBulb.emissiveIntensity).toBe(9.5);
  });

  it('ignores missing nodes', () => {
    expect(() => applyLampPose(new Group(), rest)).not.toThrow();
  });
});

describe('cloneLampMaterials', () => {
  it('gives glow and pad LED meshes their own material copies', () => {
    const shared = new MeshStandardMaterial({ emissiveIntensity: 4 });
    (byName('Bulb') as Mesh).material = shared;
    cloneLampMaterials(scene);
    expect(mat('Bulb')).not.toBe(shared);
    mat('Bulb').emissiveIntensity = 0;
    expect(shared.emissiveIntensity).toBe(4);
  });
});

describe('resolveItemModels', () => {
  it('uses each model once and falls back to null', () => {
    expect(resolveItemModels(['custom', 'custom', 'earbuds'])).toEqual([null, null, null]);
    expect(resolveItemModels(['keys', 'keys', 'wallet'])).toEqual([
      'Item_keys',
      null,
      'Item_wallet',
    ]);
    expect(resolveItemModels([null, 'umbrella', null])).toEqual([null, 'Item_umbrella', null]);
  });
});
