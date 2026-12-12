import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { renderToString } from 'react-dom/server';

const gltf = vi.hoisted(() => ({ fail: false }));

vi.mock('@react-three/drei', async () => {
  const { Bone: B, Group: G } = await import('three');
  // GltfLampModel은 [환경 lamp.glb, 램프 lamp-arm.glb] 배열로 부른다. 둘 다 Pan/Tilt 뼈만 둔 빈 장면을 준다.
  const useGLTF = Object.assign(
    (path: string | string[]) => {
      if (gltf.fail) throw new Error('404');
      const make = () => {
        const scene = new G();
        const pan = new B();
        pan.name = 'Pan';
        const tilt = new B();
        tilt.name = 'Tilt';
        pan.add(tilt);
        scene.add(pan);
        return { scene, animations: [] };
      };
      return Array.isArray(path) ? path.map(make) : make();
    },
    { preload: () => {} },
  );
  return { useGLTF, Html: () => null };
});

import {
  GlbErrorBoundary,
  LampModel,
  type LampModelProps,
} from '@/features/simulate/components/LampModel';

const props: LampModelProps = {
  pan: 90,
  tilt: 90,
  led: 50,
  remaining: [true, true, true],
  doorOpen: false,
  itemLabels: ['지갑', '열쇠', '우산'],
  itemIds: ['wallet', 'keys', 'umbrella'],
};

// R3F 엘리먼트(<mesh> 등)를 react-dom이 HTML 태그로 그리며 내는 경고는 무시한다.
function quietDom() {
  vi.spyOn(console, 'error').mockImplementation(() => {});
}

afterEach(() => {
  cleanup();
  gltf.fail = false;
  vi.restoreAllMocks();
});

describe('LampModel', () => {
  it('renders the glTF model without throwing', () => {
    quietDom();
    const html = renderToString(<LampModel {...props} />);
    expect(html).not.toContain('Pan_Pivot');
  });

  it('falls back to the primitive model when the glb fails to load', () => {
    quietDom();
    gltf.fail = true;
    const html = renderToString(<LampModel {...props} />);
    expect(html).toContain('Pan_Pivot');
  });
});

describe('GlbErrorBoundary', () => {
  function Boom(): never {
    throw new Error('404');
  }

  it('renders the fallback and warns once when a child throws', () => {
    quietDom();
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    render(
      <GlbErrorBoundary fallback={<p>기본 모델</p>}>
        <Boom />
      </GlbErrorBoundary>,
    );
    expect(screen.getByText('기본 모델')).toBeTruthy();
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it('renders children when nothing throws', () => {
    render(
      <GlbErrorBoundary fallback={<p>기본 모델</p>}>
        <p>glb 모델</p>
      </GlbErrorBoundary>,
    );
    expect(screen.getByText('glb 모델')).toBeTruthy();
  });
});
