import type { CSSProperties } from 'react';

export type DesignIconName =
  | 'lamp-mark'
  | 'home'
  | 'chat'
  | 'settings'
  | 'simulation'
  | 'key'
  | 'wallet'
  | 'umbrella'
  | 'arrow-right';

/** Exact SVG assets exported from the Figma QI library, tinted with currentColor. */
export function DesignIcon({
  name,
  size = 20,
  className = '',
}: {
  name: DesignIconName;
  size?: number;
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={`inline-block shrink-0 bg-current ${className}`}
      style={
        {
          width: size,
          height: size,
          mask: `url(/design/${name}.svg) center / contain no-repeat`,
        } as CSSProperties
      }
    />
  );
}
