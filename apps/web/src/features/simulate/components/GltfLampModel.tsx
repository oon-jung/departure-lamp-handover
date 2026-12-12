import { useEffect, useLayoutEffect, useMemo } from 'react';
import { useGLTF } from '@react-three/drei';
import { AnimationClip, AnimationMixer, SpotLight, type SkinnedMesh } from 'three';
import {
  LAMP_SPOT_NAME,
  PAD_X,
  applyLampPose,
  composeLampScene,
  disposeLampMaterials,
  resolveItemModels,
  STUDIO_HIDDEN_NODES,
} from '../lib/gltfPose';
import type { LampModelProps } from './LampModel';
import { TextSprite } from './TextSprite';

/** 방·받침판·물건·문·사람과 입장 애니메이션. 안의 옛 램프는 composeLampScene이 떼어낸다. */
export const LAMP_GLB_URL = '/models/lamp.glb?v=timeline-2';
/** 램프 본체(관절 팔·서보·LED 링·OLED). 팀 Blender 파일 departure_lamp_arm v6-2. */
export const LAMP_ARM_GLB_URL = '/models/lamp-arm.glb?v=arm-6-2';
const GLB_URLS = [LAMP_GLB_URL, LAMP_ARM_GLB_URL];

const INDICES = [0, 1, 2] as const;
const ITEM_Z = 0.02;
const LABEL_Y = 0.07;
const LABEL_Z = 0.1;
const COLOR_ACCENT = '#3E6455';

if (typeof window !== 'undefined') useGLTF.preload(GLB_URLS);

/** Blender glb 두 개(환경 lamp.glb + 램프 lamp-arm.glb)를 합쳐 behavior 키프레임으로 움직인다. 캐시 원본은 건드리지 않고 복제본에만 쓴다. */
export function GltfLampModel({
  studio = false,
  entryMotion,
  pan,
  tilt,
  led,
  remaining,
  doorOpen,
  itemLabels,
  itemIds,
}: LampModelProps) {
  const [environment, arm] = useGLTF(GLB_URLS);
  const scene = useMemo(() => {
    const copy = composeLampScene(environment.scene, arm.scene);
    // 스킨 메시는 rest 경계 상자로 컬링되므로 머리를 돌리면 잘릴 수 있다.
    copy.traverse((o) => {
      if ((o as SkinnedMesh).isSkinnedMesh) o.frustumCulled = false;
    });
    // The compact QI stage keeps the lamp rig and objects, with a transparent environment.
    if (studio) {
      copy.traverse((o) => {
        if (STUDIO_HIDDEN_NODES.test(o.name)) o.visible = false;
      });
    }
    return copy;
  }, [environment.scene, arm.scene, studio]);

  // 복제본 전용 재질과 스켈레톤(뼈 텍스처)은 R3F가 해제하지 않으므로 언마운트 때 직접 해제한다.
  // 확대/축소가 Canvas를 다시 마운트하므로 빠뜨리면 전환마다 GPU 자원이 샌다. 지오메트리는 캐시와 공유라 건드리지 않는다.
  useEffect(
    () => () => {
      disposeLampMaterials(scene);
      scene.traverse((o) => {
        if ((o as SkinnedMesh).isSkinnedMesh) (o as SkinnedMesh).skeleton.dispose();
      });
    },
    [scene],
  );

  // 스포트라이트와 타깃은 Tilt 뼈의 자식이어야 머리를 따라간다. 뼈 로컬 +Y가 갓 방향.
  const light = useMemo(() => {
    const l = new SpotLight('#FFDDB0', 0, 3, 0.55, 0.4);
    l.name = LAMP_SPOT_NAME;
    // SpotLight 기본 위치는 (0, 1, 0)이라 그대로 두면 빛이 1 m 앞에서 머리 쪽으로 거꾸로 비춘다. 전구 자리에 둔다.
    l.position.set(0, 0.05, 0);
    l.target.position.set(0, 0.6, 0);
    return l;
  }, []);
  useLayoutEffect(() => {
    const bone = scene.getObjectByName('Tilt');
    if (!bone) return;
    bone.add(light, light.target);
    return () => {
      bone.remove(light, light.target);
    };
  }, [scene, light]);

  const hasEntryMotion = entryMotion !== undefined;
  const entry = useMemo(() => {
    const source = environment.animations?.[0];
    if (!hasEntryMotion || !source) return null;
    const mixer = new AnimationMixer(scene);
    const bind = (name: string) => {
      const nodes = new Set<string>();
      scene.getObjectByName(name)?.traverse((node) => nodes.add(node.name));
      const tracks = source.tracks.filter((track) => nodes.has(track.name.split('.')[0]));
      return mixer.clipAction(new AnimationClip(name, source.duration, tracks));
    };
    const person = bind('Person');
    const door = bind('DoorPivot');
    function sample(personSec: number, doorSec: number) {
      person.time = personSec;
      door.time = doorSec;
      mixer.update(0);
    }
    return { mixer, person, door, sample };
  }, [hasEntryMotion, environment.animations, scene]);
  useLayoutEffect(() => {
    if (!entry) return;
    entry.person.play();
    entry.door.play();
    return () => {
      entry.mixer.stopAllAction();
      entry.mixer.uncacheRoot(scene);
    };
  }, [entry, scene]);
  useLayoutEffect(() => {
    if (!entry || !entryMotion) return;
    entry.sample(entryMotion.personSec, entryMotion.doorSec);
  }, [entry, entryMotion]);

  const [r0, r1, r2] = remaining;
  const [i0, i1, i2] = itemIds;
  // 스포트라이트 세기도 applyLampPose가 이름(LampSpot)으로 찾아 쓴다.
  useLayoutEffect(() => {
    applyLampPose(
      scene,
      {
        pan,
        tilt,
        led,
        remaining: [r0, r1, r2],
        doorOpen,
        itemIds: [i0, i1, i2],
      },
      Boolean(entry),
    );
  }, [scene, pan, tilt, led, r0, r1, r2, doorOpen, i0, i1, i2, entry]);

  const models = resolveItemModels(itemIds);

  return (
    <group>
      <primitive object={scene} />
      {INDICES.map((i) =>
        itemIds[i] !== null && models[i] === null ? (
          // 모델이 없는 물건(이어폰·직접 입력, 중복)은 기본 상자로 보인다.
          <mesh
            key={`box-${i}`}
            name={`ItemBox_${i}`}
            position={[PAD_X[i], 0.027, ITEM_Z]}
            visible={remaining[i]}
          >
            <boxGeometry args={[0.07, 0.03, 0.05]} />
            <meshStandardMaterial color={COLOR_ACCENT} />
          </mesh>
        ) : null,
      )}
      {INDICES.map((i) =>
        itemLabels[i] ? (
          <TextSprite
            key={`label-${i}`}
            text={itemLabels[i]}
            position={[PAD_X[i], LABEL_Y, LABEL_Z]}
          />
        ) : null,
      )}
    </group>
  );
}
