'use client';

import { Button } from '@/components/ui/Button';
import { useDevice } from '../hooks/useDevice';
import { StepFrame } from './StepFrame';

function configLoadedLabel(v: boolean | null | undefined): string {
  if (v === true) return '있음';
  if (v === false) return '없음 · 기본값으로 동작 중';
  return '확인 중';
}

export function RecognizeStep({ onNext, onDisconnect }: { onNext(): void; onDisconnect(): void }) {
  const { info } = useDevice();
  return (
    <StepFrame
      title="2. 기기 인식"
      status={{ tone: 'ready', text: '램프 연결됨' }}
      footer={
        <>
          <Button variant="secondary" onClick={onDisconnect}>
            연결 해제
          </Button>
          <Button onClick={onNext}>설정 전송으로</Button>
        </>
      }
    >
      <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
        <dt className="text-muted">펌웨어</dt>
        <dd>{info?.fw ?? '확인 중'}</dd>
        <dt className="text-muted">스키마 버전</dt>
        <dd>{info?.schemaVersion ?? '확인 중'}</dd>
        <dt className="text-muted">저장된 설정</dt>
        <dd>{configLoadedLabel(info?.configLoaded)}</dd>
      </dl>
    </StepFrame>
  );
}
