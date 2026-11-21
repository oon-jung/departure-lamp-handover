'use client';

import { useState } from 'react';
import type { LampConfig } from '@lamp/schema';
import { Button } from '@/components/ui/Button';
import { SettingsSummary } from '@/features/customize/components/SettingsSummary';
import { useDeviceStore } from '@/store/useDeviceStore';
import { useLampStore } from '@/store/useLampStore';
import { selectConfigIssues, selectIsDirty } from '@/store/selectors';
import { useDevice } from '../hooks/useDevice';
import { StepFrame } from './StepFrame';

export function SendStep({
  config,
  onBackToDevice,
  onCancel,
  onSent,
}: {
  config: LampConfig;
  onBackToDevice(): void;
  onCancel(): void;
  onSent(): void;
}) {
  const { apply, session } = useDevice();
  const dirty = useLampStore(selectIsDirty);
  const hasIssues = selectConfigIssues(config).length > 0;
  const [sending, setSending] = useState(false);
  const [showAll, setShowAll] = useState(false);

  const send = async () => {
    setSending(true);
    try {
      const started = session();
      await apply();
      // A disconnect (or reconnect) while sending ends this session; do not advance a stale flow.
      if (session() === started && useDeviceStore.getState().status === 'connected') onSent();
    } catch {
      // invalid_config: the button is disabled in that case, nothing to show here
    } finally {
      setSending(false);
    }
  };

  return (
    <StepFrame
      title="3. 설정 전송"
      subtitle="저장한 설정을 연결된 램프에 전송합니다."
      action={
        <Button variant="secondary" disabled={sending} onClick={onBackToDevice}>
          기기 관리로
        </Button>
      }
      status={
        hasIssues
          ? { tone: 'error', text: '저장된 설정에 오류가 있어 전송할 수 없어요' }
          : dirty
            ? { tone: 'warn', text: '저장하지 않은 변경은 전송되지 않아요' }
            : { tone: 'ready', text: '전송 준비됨' }
      }
      footer={
        <>
          <Button variant="secondary" disabled={sending} onClick={onCancel}>
            취소
          </Button>
          <Button disabled={hasIssues || sending} onClick={send}>
            {sending ? '전송 중' : '램프에 전송'}
          </Button>
        </>
      }
    >
      <h3 className="text-lg font-bold">전송 전 확인</h3>
      <p className="text-sm">저장한 물건·알림·조명·방향 설정을 함께 전송합니다.</p>
      <p className="text-sm text-muted">전송 중에는 USB 케이블을 분리하지 마세요.</p>
      <div>
        <Button variant="secondary" aria-expanded={showAll} onClick={() => setShowAll((v) => !v)}>
          전체 설정 보기
        </Button>
      </div>
      {showAll ? <SettingsSummary readOnly /> : null}
    </StepFrame>
  );
}
