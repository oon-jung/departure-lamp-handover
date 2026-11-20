import { Button } from '@/components/ui/Button';
import { SITUATION_BUTTONS, type SituationButtonId } from '../lib/sandbox';

export interface ScenarioButtonsProps {
  onPress(id: SituationButtonId): void;
  disabled?: boolean;
}

export function ScenarioButtons({ onPress, disabled }: ScenarioButtonsProps) {
  return (
    <div className="grid grid-cols-2 gap-2">
      {SITUATION_BUTTONS.map((b) => (
        <Button
          key={b.id}
          variant={b.id === 'reset' ? 'secondary' : 'primary'}
          className="min-h-11"
          disabled={disabled}
          onClick={() => onPress(b.id)}
        >
          {b.label}
        </Button>
      ))}
    </div>
  );
}
