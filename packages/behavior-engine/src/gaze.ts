import type { ItemId, LampConfig, Situation } from '@lamp/schema';

export interface Pose {
  pan: number;
  tilt: number;
}

export function restPose(config: LampConfig): Pose {
  return { pan: config.calibration.pan.rest, tilt: config.calibration.tilt.rest };
}

export function resolveGaze(
  config: LampConfig,
  situation: Situation,
  gazeItem: ItemId | null,
): Pose {
  const { pan, tilt } = config.calibration;
  if (situation === 'allReady') return { pan: pan.user, tilt: tilt.rest };
  const item = gazeItem === null ? undefined : config.items.find((i) => i.id === gazeItem);
  return { pan: item ? pan.slots[item.switchIndex] : pan.rest, tilt: tilt.down };
}

export function oledTextFor(
  config: LampConfig,
  situation: Situation,
  remaining: ItemId[],
): string | null {
  if (!config.behaviors[situation].showReasonOnOled) return null;
  if (situation === 'allReady') return 'All set!';
  const labels: string[] = [];
  for (const id of remaining) {
    const item = config.items.find((i) => i.id === id);
    if (item) labels.push(item.oledLabel);
  }
  return 'Missing:\n' + labels.join('\n');
}
