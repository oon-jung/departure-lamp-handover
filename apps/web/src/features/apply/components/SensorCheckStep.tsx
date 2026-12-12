'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Toggle } from '@/components/ui/Toggle';
import { STATE_LABELS } from '@/lib/labels';
import { useDevice } from '../hooks/useDevice';
import { StepFrame } from './StepFrame';

const PENDING = '연결 후 확인';

function Row({
  label,
  value,
  tone = 'neutral',
}: {
  label: string;
  value: string;
  tone?: 'neutral' | 'ready' | 'warn';
}) {
  const dot =
    tone === 'ready' ? 'bg-accent' : tone === 'warn' ? 'bg-warn' : 'bg-muted/50';
  return (
    <div className="flex min-h-[44px] items-center justify-between gap-4 border-b border-line/80 last:border-b-0">
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="inline-flex items-center gap-2 text-sm font-semibold text-ink">
        <span aria-hidden="true" className={`h-2 w-2 rounded-full ${dot}`} />
        <span>{value}</span>
      </dd>
    </div>
  );
}

const present = (v: boolean | null | undefined, yes: string, no: string) =>
  v === true ? yes : v === false ? no : PENDING;

const DEMO_STEPS = [
  '1) 노트북 USB로 적용 후 저장 확인',
  '2) arm 끄고 물건을 받침판에 올린 뒤 PIR 범위 밖으로 이동',
  '3) arm 켜고 심사자가 접근',
  '4) 물건 집기·문 열기 시연',
];

export function SensorCheckStep({ onBack }: { onBack(): void }) {
  const router = useRouter();
  const { status, sensors, armed, refreshSensors, setArmed, testMotion } = useDevice();
  const connected = status === 'connected';
  const [feedback, setFeedback] = useState<string | null>(null);
  const UNSUPPORTED = '램프가 이 명령을 아직 지원하지 않아요';
  const run = async (action: () => Promise<boolean>) => {
    setFeedback((await action()) ? null : UNSUPPORTED);
  };

  useEffect(() => {
    if (!connected) return;
    let inflight = false;
    const poll = () => {
      if (inflight) return; // never queue polls behind a slow reply
      inflight = true;
      void refreshSensors().finally(() => {
        inflight = false;
      });
    };
    poll();
    const id = setInterval(poll, 1000);
    return () => clearInterval(id);
  }, [connected, refreshSensors]);

  const stateLabel = sensors?.state
    ? (STATE_LABELS as Record<string, string>)[sensors.state] ?? sensors.state
    : PENDING;

  return (
    <StepFrame
      title="5. 센서·동작 점검"
      subtitle="연결된 램프의 감지 상태와 동작을 확인합니다."
      action={
        <Button variant="secondary" onClick={onBack}>
          완료 화면으로
        </Button>
      }
      status={connected ? { tone: 'ready', text: '램프 연결됨' } : { tone: 'warn', text: 'USB 연결 안 됨' }}
      footer={<Button onClick={() => router.push('/')}>점검 마치고 홈으로</Button>}
    >
      <dl aria-live="polite" className="flex flex-col">
        <Row
          label="사람 감지"
          value={present(sensors?.pir, '감지됨', '없음')}
          tone={sensors?.pir === true ? 'ready' : 'neutral'}
        />
        {[0, 1, 2].map((i) => (
          <Row
            key={i}
            label={`물건 감지 · 받침판 ${i + 1}`}
            value={present(sensors?.remaining[i], '물건 있음', '비어 있음')}
            tone={sensors?.remaining[i] === true ? 'warn' : sensors?.remaining[i] === false ? 'ready' : 'neutral'}
          />
        ))}
        <Row
          label="문 센서"
          value={present(sensors?.door, '열림', '닫힘')}
          tone={sensors?.door === true ? 'warn' : sensors?.door === false ? 'ready' : 'neutral'}
        />
        <Row label="현재 동작" value={stateLabel} tone={sensors?.state ? 'ready' : 'neutral'} />
      </dl>

      <Card className="flex flex-col gap-3 bg-soft/70">
        <h3 className="text-base font-bold">동작 테스트</h3>
        <p className="text-sm text-muted">아래 버튼으로 램프 동작을 확인합니다.</p>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" disabled={!connected} onClick={() => void run(() => testMotion('missingItem'))}>
            가리키기
          </Button>
          <Button variant="secondary" disabled={!connected} onClick={() => void run(() => testMotion('allReady'))}>
            끄덕이기
          </Button>
          <Button variant="secondary" disabled={!connected} onClick={() => void run(() => testMotion('doorWarning'))}>
            흔들기
          </Button>
        </div>
        {feedback ? (
          <p role="status" className="text-sm font-medium text-warn">
            {feedback}
          </p>
        ) : null}
      </Card>

      <Card className="flex flex-col gap-3 bg-soft/70">
        <div className="flex items-center justify-between gap-3">
          <h3 className="text-base font-bold">시연 준비</h3>
          <Toggle checked={armed} onChange={(b) => void run(() => setArmed(b))} label="arm" />
        </div>
        <ul className="flex flex-col gap-1.5 text-sm text-ink/90">
          {DEMO_STEPS.map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ul>
      </Card>
    </StepFrame>
  );
}
