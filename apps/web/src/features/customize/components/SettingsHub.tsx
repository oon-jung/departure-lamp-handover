'use client';

import { useEffect, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { CheckIcon, UsbPlugIcon } from '@/components/Icons';
import { Button } from '@/components/ui/Button';
import { DesignIcon } from '@/components/DesignIcon';
import { ConfigPreview } from '@/features/simulate/components/ConfigPreview';
import { INTENSITY_LABELS } from '@/lib/labels';
import { Dialog } from '@/components/ui/Dialog';
import { LINK_PRIMARY, LINK_SECONDARY } from '@/components/ui/linkStyles';
import { cancelChatRequest } from '@/features/chat/hooks/useChat';
import { selectEnabledItems } from '@/store/selectors';
import { useDeviceStore } from '@/store/useDeviceStore';
import { useHydrated } from '@/store/useHydrated';
import { useLampStore } from '@/store/useLampStore';
import { useToast } from '../hooks/useToast';

interface Row {
  icon: ReactNode;
  title: string;
  desc: string;
  action: string;
  href: string;
  value: string;
}

export function SettingsHub() {
  const hydrated = useHydrated();
  const config = useLampStore((s) => s.config);
  const status = useDeviceStore((s) => s.status);
  const resetConfig = useLampStore((s) => s.resetConfig);
  const clearChat = useLampStore((s) => s.clearChat);
  const restartTutorial = useLampStore((s) => s.restartTutorial);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const toast = useToast((s) => s.message);
  const showToast = useToast((s) => s.show);
  const clearToast = useToast((s) => s.clear);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(clearToast, 3000);
    return () => clearTimeout(t);
  }, [toast, clearToast]);

  const names = (config ? selectEnabledItems(config) : []).map((i) => i.label).join(' · ');

  const reset = () => {
    resetConfig();
    cancelChatRequest();
    clearChat();
    restartTutorial();
    setConfirmOpen(false);
    showToast('처음 상태로 돌아왔어요');
  };

  const rows: Row[] = [
    {
      icon: <DesignIcon name="key" size={19} />,
      title: '준비할 물건',
      desc: names ? `${names}의 이름과 안내 순서` : '아직 물건이 없어요 · 추가해 주세요',
      action: '물건 변경',
      href: '/customize/items',
      value: `${config ? selectEnabledItems(config).length : 0} / 3`,
    },
    {
      icon: <DesignIcon name="settings" size={19} />,
      title: '세부 설정',
      desc: '몸짓 · 조명 · 속도와 반복 설정',
      action: '세부 설정 열기',
      href: '/customize/detail',
      value: config ? INTENSITY_LABELS[config.behaviors.missingItem.intensity] : '설정 전',
    },
    {
      icon: <UsbPlugIcon size={19} />,
      title: '램프 연결',
      desc: status === 'connected' ? '램프 연결됨' : '연결 안 됨 · USB로 연결하면 자동 인식',
      action: '기기 연결',
      href: '/apply',
      value: status === 'connected' ? '연결됨' : '연결 안 됨',
    },
    {
      icon: <DesignIcon name="chat" size={19} />,
      title: 'AI 대화 설정',
      desc: '대화로 물건 알림과 램프 반응 설정',
      action: 'AI 대화 열기',
      href: '/chat',
      value: '온라인 필요',
    },
  ];

  if (!hydrated) return <div className="h-40 animate-pulse rounded-card bg-soft" />;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="page-title">설정</h1>
          <p className="mt-2 text-[15px] text-muted">
            매일 챙길 물건부터 램프 반응까지, 필요한 항목만 바꿔보세요.
          </p>
        </div>
        <Link href="/customize/summary" className={`${LINK_PRIMARY} w-full sm:w-auto`}>
          전체 설정 확인
        </Link>
      </div>
      {toast && (
        <div
          role="status"
          className="animate-fade-up flex items-center gap-2 rounded-card border border-accent/25 bg-soft px-4 py-3 text-sm font-semibold text-accent"
        >
          <CheckIcon size={16} />
          <span>{toast}</span>
        </div>
      )}
      <div className="grid items-start gap-8 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div>
          <p className="mb-3 text-xs text-faint">Settings</p>
          <ul className="divide-y divide-line border-y border-line">
            {rows.map((r) => (
              // 폰: [아이콘 | 제목·설명] 줄 아래 [값 | 버튼] 줄. sm 이상: 한 줄.
              <li
                key={r.title}
                className="grid grid-cols-[48px_minmax(0,1fr)] items-center gap-x-4 gap-y-3 py-5 sm:flex sm:py-7"
              >
                <span
                  aria-hidden="true"
                  className="flex h-12 w-12 shrink-0 items-center justify-center rounded-card bg-soft text-accent"
                >
                  {r.icon}
                </span>
                <div className="min-w-0 sm:flex-1">
                  <p className="text-lg font-bold tracking-tight sm:text-xl">{r.title}</p>
                  <p className="mt-1 text-sm text-muted">{r.desc}</p>
                </div>
                <div className="col-span-2 flex items-center justify-between gap-3 sm:contents">
                  <span className="text-base font-semibold tracking-tight text-forest sm:text-xl">
                    {r.value}
                  </span>
                  <Link href={r.href} className={`${LINK_SECONDARY} shrink-0`}>
                    {r.action}
                  </Link>
                </div>
              </li>
            ))}
          </ul>
          <Button
            variant="ghost"
            className="mt-5 text-xs text-faint hover:text-error"
            onClick={() => setConfirmOpen(true)}
          >
            처음 상태로 되돌리기
          </Button>
        </div>
        {config ? (
          <div>
            <ConfigPreview config={config} />
            <Link href="/simulate" className={`${LINK_SECONDARY} mt-2`}>
              가상 시뮬레이션
            </Link>
          </div>
        ) : (
          <div className="rounded-card border border-line bg-surface p-6 text-sm text-muted">
            <p className="mb-2 text-xs text-faint">Current lamp</p>설정을 저장하면 램프 반응을
            확인할 수 있어요.
          </div>
        )}
      </div>
      <Dialog
        open={confirmOpen}
        title="모든 설정을 지울까요?"
        onClose={() => setConfirmOpen(false)}
      >
        <p className="text-sm leading-relaxed text-muted">
          저장된 설정과 대화가 사라지고 첫 방문 상태로 돌아가요.
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setConfirmOpen(false)}>
            취소
          </Button>
          <Button variant="primary" onClick={reset}>
            지우기
          </Button>
        </div>
      </Dialog>
    </div>
  );
}
