'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/Button';
import { useDevice } from '../hooks/useDevice';
import { StepFrame } from './StepFrame';

const LINK_SECONDARY =
  'inline-flex min-h-[44px] items-center justify-center rounded-card border border-line bg-surface px-4 text-sm font-semibold hover:bg-soft';

export function ConnectStep({ onConnected, notice }: { onConnected(): void; notice?: string | null }) {
  const { connect, supported, status } = useDevice();
  const [failed, setFailed] = useState(false);
  const connecting = status === 'connecting';

  const start = async () => {
    setFailed(false);
    try {
      await connect();
      onConnected();
    } catch {
      setFailed(true);
    }
  };

  const statusBar = failed
    ? { tone: 'error' as const, text: '연결에 실패했어요. 케이블과 포트를 확인해 주세요' }
    : notice
      ? { tone: 'error' as const, text: notice }
      : { tone: 'neutral' as const, text: 'USB 연결 안 됨' };

  return (
    <StepFrame
      title="1. 램프 연결"
      subtitle="USB로 램프를 연결한 뒤 저장한 설정을 전송합니다."
      action={
        <Link href="/customize" className={LINK_SECONDARY}>
          설정으로
        </Link>
      }
      status={statusBar}
      footer={
        <Button disabled={!supported || connecting} loading={connecting} onClick={start}>
          {failed ? '다시 연결' : '연결 시작'}
        </Button>
      }
    >
      <h3 className="text-lg font-bold">램프와 PC를 준비하세요</h3>
      <p className="text-sm">USB 연결 → 기기 인식 → 설정 전송</p>
      <p className="text-sm text-muted">물건·조명·방향 설정은 세부 설정에서 변경합니다.</p>
      {!supported ? (
        <p className="text-sm font-medium text-error">Chrome/Edge 데스크톱에서 USB로 연결해 주세요</p>
      ) : null}
    </StepFrame>
  );
}
