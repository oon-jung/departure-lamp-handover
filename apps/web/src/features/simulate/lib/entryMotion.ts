import type { Scenario } from '@lamp/schema';

// Source ranges in lamp.blend at 30 fps. A sensor transition can interrupt either
// movement. Sampling from the scenario clock also handles pause and backward seeks.
const WALK_TO_TABLE = 48;
const WALK_TO_DOOR = 33;
const OPEN_DOOR = 18;
const CLOSE_DOOR = 21;
const FPS = 30;

function approach(value: number, target: number, distance: number) {
  return value + Math.sign(target - value) * Math.min(Math.abs(target - value), distance);
}

export function entryMotionAt(scenario: Scenario, timeMs: number) {
  let pir = false;
  let open = false;
  let walk = 0;
  let door = 0;
  let previousMs = 0;

  function advance(toMs: number) {
    const frames = ((toMs - previousMs) * FPS) / 1000;
    walk = approach(walk, open ? WALK_TO_TABLE + WALK_TO_DOOR : pir ? WALK_TO_TABLE : 0, frames);
    door = approach(door, open ? 1 : 0, frames / (open ? OPEN_DOOR : CLOSE_DOOR));
    previousMs = toMs;
  }

  // Presets and live injections may have multiple events at the same timestamp.
  for (const event of scenario.events.slice().sort((a, b) => a.tMs - b.tMs)) {
    if (event.tMs > timeMs) break;
    if (event.type === 'switch') continue;
    advance(event.tMs);
    if (event.type === 'door') open = event.open;
    if (event.type === 'pir') pir = event.value;
  }
  advance(timeMs);
  const personFrame =
    walk === 0 && !pir && !open
      ? 1
      : walk <= WALK_TO_TABLE
        ? 34 + walk
        : 899 + walk - WALK_TO_TABLE;
  const doorFrame = open ? 932 + door * OPEN_DOOR : 1299 + (1 - door) * CLOSE_DOOR;
  return { personSec: personFrame / FPS, doorSec: doorFrame / FPS };
}
