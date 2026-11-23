'use client';

import { useState } from 'react';
import { EmptyState } from '@/components/ui/EmptyState';
import { SETUP_LINKS } from '@/lib/setupLinks';
import { useHydrated } from '@/store/useHydrated';
import { useLampStore } from '@/store/useLampStore';
import { useDevice } from '../hooks/useDevice';
import { ConnectStep } from './ConnectStep';
import { DeviceStatus } from './DeviceStatus';
import { DoneStep } from './DoneStep';
import { RecognizeStep } from './RecognizeStep';
import { SendStep } from './SendStep';
import { SensorCheckStep } from './SensorCheckStep';

type Step = 1 | 2 | 3 | 4 | 5;

const LOST = '연결이 끊겼어요. 케이블을 확인하고 다시 연결해 주세요';

export function ApplySteps() {
  const hydrated = useHydrated();
  const { status, disconnect } = useDevice();
  const config = useLampStore((s) => s.config);
  const markApplied = useLampStore((s) => s.markApplied);
  const [step, setStep] = useState<Step>(() => (status === 'connected' ? 2 : 1));
  const [prevStatus, setPrevStatus] = useState(status);
  const [notice, setNotice] = useState<string | null>(null);

  // Adjust state while rendering when the device drops: back to step 1 with an error bar.
  if (status !== prevStatus) {
    setPrevStatus(status);
    if (prevStatus === 'connected' && status !== 'connected') {
      if (step >= 2) setNotice(LOST);
      setStep(1);
    }
  }

  const go = (s: Step) => {
    setNotice(null);
    setStep(s);
  };

  const leave = () => {
    setStep(1); // before disconnect so an intentional disconnect shows no error bar
    void disconnect();
  };

  if (!hydrated) return <div className="h-40 rounded-card bg-soft" />;

  return (
    <>
      <p className="hidden rounded-card border border-line bg-surface p-4 text-sm max-[599px]:block">
        {config === null
          ? '아직 저장된 설정이 없어요. 먼저 설정을 만든 뒤 PC에서 램프에 보내 주세요.'
          : '실물 램프 적용은 PC에서 해 주세요. 설정은 이 기기에 저장되어 있어요.'}
      </p>
      {config === null ? (
        <div className="max-[599px]:hidden">
          <EmptyState
            title="먼저 설정을 만들어 주세요"
            description="설정을 저장한 뒤 램프에 보낼 수 있어요."
            links={SETUP_LINKS}
          />
        </div>
      ) : (
        <div data-tutorial="apply-steps" className="flex flex-col gap-6 max-[599px]:hidden">
          {step === 1 && <ConnectStep notice={notice} onConnected={() => go(2)} />}
          {step === 2 && <RecognizeStep onNext={() => go(3)} onDisconnect={leave} />}
          {step === 3 && (
            <SendStep
              config={config}
              onBackToDevice={() => go(1)}
              onCancel={() => go(2)}
              onSent={() => {
                markApplied();
                go(4);
              }}
            />
          )}
          {step === 4 && (
            <DoneStep onRetry={() => go(3)} onReconnect={() => go(1)} onNext={() => go(5)} />
          )}
          {step === 5 && <SensorCheckStep onBack={() => go(4)} />}
          <DeviceStatus />
        </div>
      )}
    </>
  );
}
