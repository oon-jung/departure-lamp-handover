import { useEffect, useLayoutEffect, useMemo } from 'react';
import { useGLTF } from '@react-three/drei';
import { SpotLight, type Material, type Mesh, type SkinnedMesh } from 'three';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import {
  GLOW_NAMES,
  LAMP_SPOT_NAME,
  PAD_LED_NAMES,
  PAD_X,
  applyLampPose,
  cloneLampMaterials,
  resolveItemModels,
} from '../lib/gltfPose';
import type { LampModelProps } from './LampModel';
import { TextSprite } from './TextSprite';

export const LAMP_GLB_URL = '/models/lamp.glb';

const INDICES = [0, 1, 2] as const;
const ITEM_Z = 0.02;
const LABEL_Y = 0.07;
const LABEL_Z = 0.1;
const COLOR_ACCENT = '#3E6455';

if (typeof window !== 'undefined') useGLTF.preload(LAMP_GLB_URL);

/** Blender lamp.glb를 behavior 키프레임으로 움직인다. 캐시 원본은 건드리지 않고 복제본에만 쓴다. */
export function GltfLampModel({
  pan,
  tilt,
  led,
  remaining,
  doorOpen,
  itemLabels,
  itemIds,
}: LampModelProps) {
  const gltf = useGLTF(LAMP_GLB_URL);
  const scene = useMemo(() => {
    const copy = clone(gltf.scene);
    cloneLampMaterials(copy);
    // 스킨 메시는 rest 경계 상자로 컬링되므로 머리를 돌리면 잘릴 수 있다.
    copy.traverse((o) => {
      if ((o as SkinnedMesh).isSkinnedMesh) o.frustumCulled = false;
    });
    return copy;
  }, [gltf.scene]);

  // 복제본 전용 재질과 스켈레톤(뼈 텍스처)은 R3F가 해제하지 않으므로 언마운트 때 직접 해제한다.
  // 확대/축소가 Canvas를 다시 마운트하므로 빠뜨리면 전환마다 GPU 자원이 샌다. 지오메트리는 캐시와 공유라 건드리지 않는다.
  useEffect(
    () => () => {
      for (const name of [...GLOW_NAMES, ...PAD_LED_NAMES]) {
        const mesh = scene.getObjectByName(name) as Mesh | undefined;
        if (!mesh?.isMesh) continue;
        const mats: Material[] = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        mats.forEach((m) => m.dispose());
      }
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

  const [r0, r1, r2] = remaining;
  const [i0, i1, i2] = itemIds;
  // 스포트라이트 세기도 applyLampPose가 이름(LampSpot)으로 찾아 쓴다.
  useLayoutEffect(() => {
    applyLampPose(scene, {
      pan,
      tilt,
      led,
      remaining: [r0, r1, r2],
      doorOpen,
      itemIds: [i0, i1, i2],
    });
  }, [scene, pan, tilt, led, r0, r1, r2, doorOpen, i0, i1, i2]);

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
