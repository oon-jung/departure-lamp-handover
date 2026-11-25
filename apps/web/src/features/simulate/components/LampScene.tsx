'use client';

import { useLayoutEffect, useSyncExternalStore, type ReactNode } from 'react';
import { Canvas, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import { LampModel, type LampModelProps } from './LampModel';

export interface LampSceneProps extends LampModelProps {
  oledText: string | null;
  interactive?: boolean;
  autoRotate?: boolean;
  zoomed?: boolean;
  className?: string;
  overlay?: ReactNode;
}

let cached: boolean | null = null;

/** 클라이언트에서 한 번만 탐지하고 결과를 캐시한다. SSR에서는 항상 false이며 캐시하지 않는다. */
export function isWebGLAvailable(): boolean {
  if (typeof document === 'undefined') return false;
  if (cached !== null) return cached;
  try {
    const canvas = document.createElement('canvas');
    const ctx = (canvas.getContext('webgl2') ?? canvas.getContext('webgl')) as
      WebGLRenderingContext | WebGL2RenderingContext | null;
    cached = Boolean(ctx);
    ctx?.getExtension?.('WEBGL_lose_context')?.loseContext();
  } catch {
    cached = false;
  }
  return cached;
}

export function __resetWebGLProbeForTests(): void {
  cached = null;
}

const subscribeNever = () => () => {};

/** lamp.blend의 Camera / CameraTarget 위치(three 좌표). */
// 블렌더 Camera(1.15, 0.85, 1.75)는 방 전체용이라 램프가 작아, 같은 방향에서 더 가깝게 둔다.
const CAMERA_FAR: [number, number, number] = [0.8, 0.62, 1.2];
const CAMERA_NEAR: [number, number, number] = [0.5, 0.4, 0.75];
const CAMERA_TARGET: [number, number, number] = [0.12, 0.18, -0.05];

/** OrbitControls가 없을 때(홈 미리보기) 카메라를 램프 쪽으로 돌린다. */
function LookAtTarget() {
  const camera = useThree((s) => s.camera);
  useLayoutEffect(() => {
    camera.lookAt(...CAMERA_TARGET);
  }, [camera]);
  return null;
}

export function LampScene({
  oledText,
  interactive = true,
  autoRotate = false,
  zoomed = false,
  className = '',
  overlay,
  ...model
}: LampSceneProps) {
  // 서버·hydration 스냅샷은 false(폴백), 마운트 후 클라이언트 스냅샷으로 전환한다.
  const webgl = useSyncExternalStore(subscribeNever, isWebGLAvailable, () => false);

  return (
    <div
      className={`relative overflow-hidden rounded-card border border-line bg-soft h-60 lg:h-[420px] ${className}`.trim()}
    >
      {webgl ? (
        <Canvas
          // R3F은 camera prop 변경을 다시 적용하지 않으므로 key로 재마운트해 확대를 반영한다.
          key={zoomed ? 'near' : 'far'}
          camera={{ position: zoomed ? CAMERA_NEAR : CAMERA_FAR, fov: 40 }}
          dpr={[1, 1.5]}
          frameloop="always"
        >
          <ambientLight intensity={0.5} />
          <directionalLight position={[1, 2.5, 1.5]} intensity={1.2} />
          <LampModel {...model} />
          {interactive ? (
            <OrbitControls
              target={CAMERA_TARGET}
              enablePan={false}
              minDistance={0.5}
              maxDistance={3}
              autoRotate={autoRotate}
              autoRotateSpeed={1.5}
            />
          ) : (
            <LookAtTarget />
          )}
        </Canvas>
      ) : (
        <p className="p-4 text-sm text-muted">
          3D 미리보기를 표시할 수 없어요. 상태는 아래 텍스트로 확인하세요.
        </p>
      )}
      {overlay && <div className="absolute left-4 top-4 z-10">{overlay}</div>}
      {oledText && (
        <div className="absolute bottom-2 right-2 rounded-card bg-ink px-2 py-1 font-mono text-xs whitespace-pre text-bg">
          {oledText}
        </div>
      )}
    </div>
  );
}
