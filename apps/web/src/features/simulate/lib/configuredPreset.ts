import { SCENARIOS, type ItemSlot, type Scenario, type ScenarioId } from '@lamp/schema';
import { SCENARIO_LABELS } from '@/lib/labels';

export function needsTwoItems(id: ScenarioId) {
  return id === 'TWO_MISSING_REPEAT' || id === 'PARTIAL_PICKUP_DURING_ALERT';
}

// The fixture uses slot 1 for the missing item, and slots 0/1 for the priority pair.
// Resolve both the initial switches and subsequent pickups before starting the player.
export function configuredPreset(id: ScenarioId, active: ItemSlot[], target?: ItemSlot): Scenario {
  const source = SCENARIOS[id];
  const binding = needsTwoItems(id) ? active.slice(0, 2) : [undefined, target];
  const initialRemaining: Scenario['initialRemaining'] = [false, false, false];
  binding.forEach((item, index) => {
    if (item) initialRemaining[item.switchIndex] = source.initialRemaining[index];
  });
  const events: Scenario['events'] = [];
  for (const event of source.events) {
    if (event.type !== 'switch') events.push(event);
    else {
      const item = binding[event.index];
      if (item) events.push({ ...event, index: item.switchIndex });
    }
  }
  return { ...source, label: presetLabel(id, target), initialRemaining, events };
}

export function presetLabel(id: ScenarioId, target?: ItemSlot) {
  return id === 'ITEM_MISSING_KEYS' && target ? `${target.label} 두고 가기` : SCENARIO_LABELS[id];
}
