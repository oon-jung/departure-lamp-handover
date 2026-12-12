import type { LampState } from '@lamp/behavior-engine';
import { ExpandIcon, PauseIcon, PlayIcon, RotateIcon } from '@/components/Icons';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { STATE_LABELS } from '@/lib/labels';

export interface PlayerControlsProps {
  playing: boolean;
  tMs: number;
  endMs: number;
  state: LampState;
  onToggle(): void;
  onSeek?(tMs: number): void;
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
  const pct = p.endMs > 0 ? Math.min(100, Math.max(0, (p.tMs / p.endMs) * 100)) : 0;

  return (
    <div
      data-tutorial="sim-controls"
      className="flex flex-col gap-3 rounded-card border border-line/90 bg-surface p-3.5 shadow-2xs"
    >
      {p.endMs > 0 ? (
        <div className="flex items-center gap-3">
          {p.onSeek ? (
            <input
              type="range"
              aria-label="타임라인 위치"
              min={0}
              max={p.endMs}
              step={50}
              value={Math.min(p.tMs, p.endMs)}
              onChange={(e) => p.onSeek?.(Number(e.target.value))}
              className="lamp-slider h-5 flex-1"
              style={{
                backgroundImage: `linear-gradient(to right, var(--color-accent) ${pct}%, var(--color-line) ${pct}%)`,
                backgroundSize: '100% 6px',
                backgroundRepeat: 'no-repeat',
                backgroundPosition: 'center',
              }}
            />
          ) : (
            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-line">
              <div
                className="h-full rounded-full bg-accent transition-[width] duration-100"
                style={{ width: `${pct}%` }}
              />
            </div>
          )}
          <span className="shrink-0 text-xs font-medium tabular-nums text-muted">
            {formatTime(p.tMs)} / {formatTime(p.endMs)}
          </span>
        </div>
      ) : null}

      <div className="flex flex-wrap items-center gap-2">
        <Button variant={p.playing ? 'secondary' : 'primary'} onClick={p.onToggle}>
          {p.playing ? <PauseIcon size={15} /> : <PlayIcon size={15} />}
          {p.playing ? '일시정지' : '재생'}
        </Button>
        <Button variant="secondary" aria-pressed={p.zoomed} onClick={p.onZoom}>
          <ExpandIcon size={15} />
          {p.zoomed ? '축소' : '확대'}
        </Button>
        <Button
          variant="secondary"
          aria-pressed={p.autoRotate}
          onClick={p.onRotate}
          className={p.autoRotate ? 'border-accent/40 bg-soft/70 text-accent' : ''}
        >
          <RotateIcon size={15} />
          {p.autoRotate ? '회전 멈춤' : '회전'}
        </Button>
        <div className="ml-auto flex items-center gap-2">
          {p.endMs === 0 ? (
            <span className="text-xs tabular-nums text-muted">
              {formatTime(p.tMs)} / {formatTime(p.endMs)}
            </span>
          ) : null}
          <Badge tone={p.state === 'DOOR_WARNING' ? 'warn' : p.state === 'ALL_READY' ? 'ready' : 'neutral'}>
            {STATE_LABELS[p.state]}
          </Badge>
        </div>
      </div>
    </div>
  );
}
