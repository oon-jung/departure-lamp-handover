import { useLayoutEffect, useMemo } from 'react';
import { Html, useGLTF } from '@react-three/drei';
import { SpotLight, type SkinnedMesh } from 'three';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import {
  LAMP_SPOT_NAME,
  PAD_X,
  applyLampPose,
  cloneLampMaterials,
  resolveItemModels,
} from '../lib/gltfPose';
import type { LampModelProps } from './LampModel';

export const LAMP_GLB_URL = '/models/lamp.glb';

const INDICES = [0, 1, 2] as const;
const ITEM_Z = 0.02;
const LABEL_Y = 0.03;
const LABEL_Z = 0.12;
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

  // 스포트라이트와 타깃은 Tilt 뼈의 자식이어야 머리를 따라간다. 뼈 로컬 +Y가 갓 방향.
  const light = useMemo(() => {
    const l = new SpotLight('#FFDDB0', 0, 3, 0.55, 0.4);
    l.name = LAMP_SPOT_NAME;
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
          <Html
            key={`label-${i}`}
            position={[PAD_X[i], LABEL_Y, LABEL_Z]}
            center
            distanceFactor={1.2}
            style={{ pointerEvents: 'none' }}
          >
            <span className="whitespace-nowrap rounded-card bg-surface/90 px-1.5 py-0.5 text-[10px] font-semibold text-ink">
              {itemLabels[i]}
            </span>
          </Html>
        ) : null,
      )}
    </group>
  );
}
