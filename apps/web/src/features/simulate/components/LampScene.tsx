'use client';

import { useLayoutEffect, useSyncExternalStore, type ReactNode } from 'react';
import { Canvas, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import { LampModel, type LampModelProps } from './LampModel';

export interface LampSceneProps extends LampModelProps {
  oledText: string | null;
  interactive?: boolean;
  autoRotate?: boolean;
  wide?: boolean;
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
const CAMERA_ROOM: [number, number, number] = [1.35, 0.95, 2.75];
const CAMERA_TARGET: [number, number, number] = [0.12, 0.18, -0.05];

const ROOM_TARGET: [number, number, number] = [0.52, 0.06, -0.05];

/** 방 전체 보기(wide)에서 세로로 긴 화면이면 카메라를 같은 방향으로 더 물려 방이 잘리지 않게 한다. OrbitControls target은 그대로. */
function FitRoomCamera() {
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  useLayoutEffect(() => {
    const aspect = size.width / Math.max(1, size.height);
    const k = Math.max(1, 1.45 / aspect);
    camera.position.set(
      ...(CAMERA_ROOM.map(
        (value, index) => ROOM_TARGET[index] + (value - ROOM_TARGET[index]) * k,
      ) as [number, number, number]),
    );
    camera.lookAt(...ROOM_TARGET);
  }, [camera, size.width, size.height]);
  return null;
}

/** OrbitControls가 없을 때(홈 미리보기) 카메라를 램프 쪽으로 돌린다. */
function LookAtTarget({ studio = false }: { studio?: boolean }) {
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  useLayoutEffect(() => {
    if (studio) {
      const distance = Math.max(1, 1.25 / (size.width / Math.max(1, size.height)));
      camera.position.set(
        ...(CAMERA_FAR.map(
          (value, index) => CAMERA_TARGET[index] + (value - CAMERA_TARGET[index]) * distance,
        ) as [number, number, number]),
      );
    }
    camera.lookAt(...CAMERA_TARGET);
  }, [camera, size.width, size.height, studio]);
  return null;
}

export function LampScene({
  oledText,
  interactive = true,
  autoRotate = false,
  wide = false,
  className = '',
  overlay,
  ...model
}: LampSceneProps) {
  // 서버·hydration 스냅샷은 false(폴백), 마운트 후 클라이언트 스냅샷으로 전환한다.
  const webgl = useSyncExternalStore(subscribeNever, isWebGLAvailable, () => false);

  return (
    <div
      className={`lamp-stage relative h-72 overflow-hidden rounded-xl bg-forest lg:h-[460px] ${className}`.trim()}
    >
      {webgl ? (
        <Canvas
          camera={{ position: wide ? CAMERA_ROOM : CAMERA_FAR, fov: 40 }}
          dpr={[1, 1.5]}
          frameloop="always"
        >
          <ambientLight intensity={0.55} />
          <directionalLight position={[1, 2.5, 1.5]} intensity={1.25} />
          <LampModel {...model} />
          {wide ? <FitRoomCamera /> : null}
          {interactive ? (
            <OrbitControls
              target={wide ? ROOM_TARGET : CAMERA_TARGET}
              enablePan={false}
              minDistance={0.5}
              maxDistance={wide ? 5 : 3}
              autoRotate={autoRotate}
              autoRotateSpeed={1.5}
            />
          ) : (
            <LookAtTarget studio={model.studio} />
          )}
        </Canvas>
      ) : (
        <div className="flex h-full items-center justify-center p-6 text-center">
          <p className="text-sm text-on-dark-muted">
            3D 미리보기를 표시할 수 없어요. 상태는 아래 텍스트로 확인하세요.
          </p>
        </div>
      )}
      {overlay && <div className="absolute top-4 left-4 z-10">{overlay}</div>}
      {interactive && webgl ? (
        <span className="pointer-events-none absolute bottom-3 left-3 z-10 rounded-full bg-forest/80 px-2.5 py-1 text-[11px] font-medium text-on-dark-muted backdrop-blur-xs">
          드래그로 회전 · 휠로 확대
        </span>
      ) : null}
      {oledText && (
        <div className="absolute right-3 bottom-3 z-10 rounded-lg border border-surface/15 bg-[#1B2220]/95 px-2.5 py-1.5 font-mono text-xs whitespace-pre text-[#D6F5E3] shadow-md">
          {oledText}
        </div>
      )}
    </div>
  );
}
