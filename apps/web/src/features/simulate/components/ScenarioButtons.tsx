import { Button } from '@/components/ui/Button';
import { SITUATION_BUTTONS, type SituationButtonId } from '../lib/sandbox';

export interface ScenarioButtonsProps {
  onPress(id: SituationButtonId): void;
  disabled?: boolean;
  itemLabel?: string;
}

const DOT_TONE: Record<SituationButtonId, string> = {
  approach: 'bg-accent',
  keysMissing: 'bg-warn',
  keysTaken: 'bg-accent',
  allPacked: 'bg-[#2E7D5B]',
  doorOpen: 'bg-error',
  reset: 'bg-muted',
};

export function ScenarioButtons({ onPress, disabled, itemLabel }: ScenarioButtonsProps) {
  return (
    <div className="flex flex-col gap-2">
      {SITUATION_BUTTONS.map((b) => {
        if (!itemLabel && (b.id === 'keysMissing' || b.id === 'keysTaken')) return null;
        const label = itemLabel && b.id === 'keysMissing' ? `${itemLabel} 누락`
          : itemLabel && b.id === 'keysTaken' ? `${itemLabel} 챙기기` : b.label;
        const isReset = b.id === 'reset';
        return (
          <Button
            key={b.id}
            variant={isReset ? 'primary' : 'secondary'}
            className={`min-h-11 justify-start px-3 text-left text-xs sm:text-sm ${
              isReset
                ? 'justify-center'
                : `hover:border-accent/50 hover:bg-soft/70 ${b.id === 'doorOpen' ? 'border-error/60! text-error!' : ''}`
            }`}
            disabled={disabled}
            onClick={() => onPress(b.id)}
          >
            <span aria-hidden="true" className={`h-2 w-2 shrink-0 rounded-full ${DOT_TONE[b.id]}`} />
            <span className="truncate">{label}</span>
          </Button>
        );
      })}
    </div>
  );
}
