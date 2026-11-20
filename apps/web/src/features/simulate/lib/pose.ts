export const REST_DEG = 90;

const DEG = Math.PI / 180;

/** Servo pan (deg) -> yaw radians. Slot 0 (50 deg) is positive (appears on the left). */
export function panToRad(panDeg: number): number {
  return (REST_DEG - panDeg) * DEG;
}

/** Servo tilt (deg) -> pitch radians. Down (110 deg) is positive (head leans forward). */
export function tiltToRad(tiltDeg: number): number {
  return (tiltDeg - REST_DEG) * DEG;
}

export function doorToRad(open: boolean): number {
  return open ? 70 * DEG : 0;
}

/** LED brightness 0~100 -> intensity 0~1. */
export function ledToIntensity(led: number): number {
  return led / 100;
}
