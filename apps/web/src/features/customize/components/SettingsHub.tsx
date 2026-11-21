'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Dialog } from '@/components/ui/Dialog';
import { cancelChatRequest } from '@/features/chat/hooks/useChat';
import { useHydrated } from '@/store/useHydrated';
import { useLampStore } from '@/store/useLampStore';
import { useDeviceStore } from '@/store/useDeviceStore';
import { selectEnabledItems } from '@/store/selectors';
import { useToast } from '../hooks/useToast';
import { LINK_PRIMARY, LINK_SECONDARY } from '@/components/ui/linkStyles';

interface Row {
  icon: string;
  title: string;
  desc: string;
  action: string;
  href: string;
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
    { icon: '▣', title: '준비할 물건', desc: names ? `${names}의 이름과 안내 순서` : '아직 물건이 없어요 · 추가해 주세요', action: '물건 변경', href: '/customize/items' },
    { icon: '⚙', title: '세부 설정', desc: '몸짓 · 조명 · 속도와 반복 설정', action: '세부 설정 열기', href: '/customize/detail' },
    {
      icon: '⌁',
      title: '램프 연결',
      desc: status === 'connected' ? '램프 연결됨' : '연결 안 됨 · USB로 연결하면 자동 인식',
      action: '기기 연결',
      href: '/apply',
    },
    { icon: '✦', title: 'AI 대화 설정', desc: '대화로 물건 알림과 램프 반응 설정', action: 'AI 대화 열기', href: '/chat' },
  ];

  if (!hydrated) return <div className="h-40 rounded-card bg-soft" />;

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold">설정</h1>
        <p className="mt-1 text-muted">매일 챙길 물건부터 램프 반응까지, 필요한 항목만 바꿔보세요.</p>
      </div>
      {toast && (
        <p role="status" className="rounded-card bg-soft px-4 py-3 text-sm font-semibold text-accent">
          {toast}
        </p>
      )}
      <Card className="flex flex-col gap-2">
        <h2 className="text-lg font-bold">목록</h2>
        <ul className="divide-y divide-line">
          {rows.map((r) => (
            <li key={r.title} className="flex flex-wrap items-center gap-4 py-3">
              <span aria-hidden="true" className="flex h-11 w-11 items-center justify-center rounded-card bg-soft text-lg">
                {r.icon}
              </span>
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{r.title}</p>
                <p className="text-sm text-muted">{r.desc}</p>
              </div>
              <Link href={r.href} className={LINK_SECONDARY}>
                {r.action}
              </Link>
            </li>
          ))}
        </ul>
      </Card>
      <div className="flex justify-end">
        <Link href="/customize/summary" className={LINK_PRIMARY}>
          전체 설정 확인
        </Link>
      </div>
      <div className="flex justify-start">
        <Button variant="ghost" onClick={() => setConfirmOpen(true)}>
          처음 상태로 되돌리기
        </Button>
      </div>
      <Dialog open={confirmOpen} title="모든 설정을 지울까요?" onClose={() => setConfirmOpen(false)}>
        <p className="text-sm text-muted">저장된 설정과 대화가 사라지고 첫 방문 상태로 돌아가요.</p>
        <div className="mt-4 flex justify-end gap-2">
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
