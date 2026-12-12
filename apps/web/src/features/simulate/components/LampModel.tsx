import { Component, Suspense, useMemo, type ReactNode } from 'react';
import type { ItemId } from '@lamp/schema';
import { Object3D } from 'three';
import { doorToRad, ledToIntensity, panToRad, tiltToRad } from '../lib/pose';
import { GltfLampModel } from './GltfLampModel';

// 3D 머티리얼 색은 globals.css @theme 토큰과 같은 값.
const COLOR_ACCENT = '#3E6455';
const COLOR_SOFT = '#E9EFE9';
const COLOR_LINE = '#DEE2DB';
const COLOR_INK = '#252D2A';
const COLOR_BG = '#F7F6F2';

const PAD_X = [-0.18, 0, 0.18] as const;
const PAD_Z = 0.22;
const INDICES = [0, 1, 2] as const;

export interface LampModelProps {
  studio?: boolean;
  entryMotion?: { personSec: number; doorSec: number };
  pan: number;
  tilt: number;
  led: number;
  remaining: [boolean, boolean, boolean];
  doorOpen: boolean;
  itemLabels: [string, string, string];
  itemIds: [ItemId | null, ItemId | null, ItemId | null];
}

/** glb가 없거나 로딩에 실패하면 fallback(프리미티브 모델)을 그리고 경고를 한 번 남긴다. */
export class GlbErrorBoundary extends Component<
  { fallback: ReactNode; children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch() {
    console.warn('lamp.glb 로딩 실패, 기본 모델로 표시');
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

/** Blender glb 모델. 로딩 중이거나 실패하면 프리미티브 모델로 대신 그린다. */
export function LampModel(props: LampModelProps) {
  const fallback = <PrimitiveLampModel {...props} />;
  return (
    <GlbErrorBoundary fallback={fallback}>
      <Suspense fallback={fallback}>
        <GltfLampModel {...props} />
      </Suspense>
    </GlbErrorBoundary>
  );
}

export function PrimitiveLampModel({ pan, tilt, led, remaining, doorOpen }: LampModelProps) {
  const intensity = ledToIntensity(led);
  // 스포트라이트 타깃은 Head의 자식이어야 틸트를 따라간다.
  const target = useMemo(() => new Object3D(), []);
  return (
    <group>
      <mesh name="Desk" rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[1.2, 0.8]} />
        <meshStandardMaterial color={COLOR_SOFT} />
      </mesh>

      <mesh name="Base" position={[0, 0.01, 0]}>
        <cylinderGeometry args={[0.09, 0.09, 0.02, 32]} />
        <meshStandardMaterial color={COLOR_INK} />
      </mesh>

      <group name="Pan_Pivot" position={[0, 0.02, 0]} rotation={[0, panToRad(pan), 0]}>
        <mesh name="Arm_Lower" position={[0, 0.09, -0.02]} rotation={[-0.2, 0, 0]}>
          <boxGeometry args={[0.03, 0.18, 0.03]} />
          <meshStandardMaterial color={COLOR_LINE} />
        </mesh>
        <mesh name="Arm_Upper" position={[0, 0.25, -0.05]}>
          <boxGeometry args={[0.03, 0.16, 0.03]} />
          <meshStandardMaterial color={COLOR_LINE} />
        </mesh>
        <group name="Head" position={[0, 0.34, -0.05]} rotation={[tiltToRad(tilt), 0, 0]}>
          <mesh position={[0, 0, 0.04]} rotation={[Math.PI / 2, 0, 0]}>
            <coneGeometry args={[0.06, 0.08, 24]} />
            <meshStandardMaterial
              color={COLOR_ACCENT}
              emissive={COLOR_ACCENT}
              emissiveIntensity={intensity}
            />
          </mesh>
          <primitive object={target} position={[0, -0.3, 0.4]} />
          <spotLight
            position={[0, 0, 0.06]}
            target={target}
            color={COLOR_ACCENT}
            intensity={intensity * 3}
            angle={0.6}
            penumbra={0.5}
          />
        </group>
      </group>

      {INDICES.map((i) => (
        <mesh key={`pad-${i}`} name={`Pad_${i}`} position={[PAD_X[i], 0.005, PAD_Z]}>
          <boxGeometry args={[0.08, 0.01, 0.08]} />
          <meshStandardMaterial color={COLOR_LINE} />
        </mesh>
      ))}
      {INDICES.map((i) => (
        <mesh
          key={`item-${i}`}
          name={`Item_${i}`}
          position={[PAD_X[i], 0.025, PAD_Z]}
          visible={remaining[i]}
        >
          <boxGeometry args={[0.05, 0.03, 0.04]} />
          <meshStandardMaterial color={COLOR_ACCENT} />
        </mesh>
      ))}

      <group name="Door" position={[0.5, 0, 0]} rotation={[0, doorToRad(doorOpen), 0]}>
        <mesh position={[0.15, 0.3, 0]}>
          <planeGeometry args={[0.3, 0.6]} />
          <meshStandardMaterial color={COLOR_BG} side={2} />
        </mesh>
      </group>
    </group>
  );
}
