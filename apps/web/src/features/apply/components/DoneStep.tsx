'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { useLampStore } from '@/store/useLampStore';
import { deepEqual } from '@/store/selectors';
import { useDevice } from '../hooks/useDevice';
import { StepFrame } from './StepFrame';

const REASONS: Record<string, string> = {
  timeout: '램프가 응답하지 않았어요',
  disconnected: '연결이 끊겼어요',
  protocol: '램프와 통신 중 오류가 났어요',
};

export function DoneStep({
  onRetry,
  onReconnect,
  onNext,
}: {
  onRetry(): void;
  onReconnect(): void;
  onNext(): void;
}) {
  const { lastResult, verify, disconnect } = useDevice();
  const [reconnecting, setReconnecting] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [match, setMatch] = useState<boolean | null>(null);

  const check = async () => {
    setVerifying(true);
    try {
      const deviceConfig = await verify();
      const saved = useLampStore.getState().config;
      setMatch(deviceConfig !== null && saved !== null && deepEqual(deviceConfig, saved));
    } finally {
      setVerifying(false);
    }
  };

  const reconnect = async () => {
    setReconnecting(true);
    try {
      await disconnect(); // drop the broken transport so the next connect creates a new one
    } finally {
      setReconnecting(false);
      onReconnect();
    }
  };

  const failed = lastResult !== null && !lastResult.ok;
  const unpersisted = lastResult?.ok === true && lastResult.persisted === false;
  const message = failed
    ? `전송에 실패했어요 · ${REASONS[lastResult.error ?? ''] ?? lastResult.error ?? '알 수 없는 오류'}`
    : unpersisted
      ? '저장은 안 됐지만 지금은 동작합니다. 재부팅하면 이전 설정으로 돌아갑니다'
      : '설정을 램프에 저장했어요';
  const status = failed
    ? { tone: 'error' as const, text: '전송 실패' }
    : unpersisted
      ? { tone: 'warn' as const, text: '전송됨 · 저장 안 됨' }
      : { tone: 'ready' as const, text: '전송 완료' };

  return (
    <StepFrame
      title="4. 전송 완료"
      action={
        failed ? undefined : (
          <Button variant="secondary" loading={verifying} onClick={check}>
            저장 확인
          </Button>
        )
      }
      status={status}
      footer={
        failed ? (
          <>
            <Button variant="secondary" loading={reconnecting} onClick={reconnect}>
              다시 연결
            </Button>
            <Button onClick={onRetry}>다시 시도</Button>
          </>
        ) : (
          <Button onClick={onNext}>센서·동작 점검으로</Button>
        )
      }
    >
      <h3 className="text-lg font-bold">{failed ? '전송에 실패했어요' : '전송 결과'}</h3>
      <p className={`text-sm ${failed ? 'font-medium text-error' : unpersisted ? 'font-medium text-warn' : ''}`}>{message}</p>
      {match === null ? null : (
        <p className={`text-sm font-medium ${match ? '' : 'text-error'}`} role="status">
          {match ? '램프 설정이 저장본과 같아요' : '달라요 · 다시 전송해 주세요'}
        </p>
      )}
    </StepFrame>
  );
}
