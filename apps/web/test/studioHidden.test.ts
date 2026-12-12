import { describe, expect, it } from 'vitest';
import { STUDIO_HIDDEN_NODES } from '@/features/simulate/lib/gltfPose';

describe('STUDIO_HIDDEN_NODES', () => {
  it('hides the room but keeps the lamp, pads and items', () => {
    const hidden = [
      'WallBack',
      'WallLeft',
      'Floor',
      'ConsoleTop',
      'ConsoleLeg0',
      'DoorPivot',
      'DoorPanel',
      'FrameL',
      'Leaf3',
      'Pot',
      'Person',
      'OutsideLight',
      'ReedSwitch',
      'WallCable',
    ];
    const kept = [
      'WalletBody',
      'WalletStitch',
      'Item_wallet',
      'Item_keys',
      'Key1',
      'KeyRing',
      'UmbrellaBody',
      'Pad0',
      'PadLed1',
      'LampRig',
      'Pan',
      'Tilt',
      'ArmHeadShell',
      'ArmBasePlate',
      'ArduinoBoard',
      'ServoBase',
      'LedBead0',
      'OledScreen',
      'OledStand',
      'Bulb',
    ];
    for (const n of hidden) expect(STUDIO_HIDDEN_NODES.test(n), n).toBe(true);
    for (const n of kept) expect(STUDIO_HIDDEN_NODES.test(n), n).toBe(false);
  });
});
