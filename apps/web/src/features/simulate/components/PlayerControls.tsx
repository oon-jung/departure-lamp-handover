import type { LampState } from '@lamp/behavior-engine';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { STATE_LABELS } from '@/lib/labels';

export interface PlayerControlsProps {
  playing: boolean;
  tMs: number;
  endMs: number;
  state: LampState;
  onToggle(): void;
  zoomed: boolean;
  onZoom(): void;
  autoRotate: boolean;
  onRotate(): void;
}

export function formatTime(ms: number): string {
  const tenths = Math.floor(Math.max(0, ms) / 100);
  const m = Math.floor(tenths / 600);
  const s = (tenths % 600) / 10;
  return `${m}:${s < 10 ? '0' : ''}${s.toFixed(1)}`;
}

export function PlayerControls(p: PlayerControlsProps) {
  return (
    <div data-tutorial="sim-controls" className="flex flex-wrap items-center gap-2">
      <Button variant="secondary" onClick={p.onToggle}>
        {p.playing ? '일시정지' : '재생'}
      </Button>
      <Button variant="secondary" onClick={p.onZoom}>
        {p.zoomed ? '축소' : '확대'}
      </Button>
      <Button variant="secondary" aria-pressed={p.autoRotate} onClick={p.onRotate}>
        {p.autoRotate ? '회전 멈춤' : '회전'}
      </Button>
      <span className="ml-auto text-sm tabular-nums text-muted">
        {formatTime(p.tMs)} / {formatTime(p.endMs)}
      </span>
      <Badge>{STATE_LABELS[p.state]}</Badge>
    </div>
  );
}
