'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { Card } from '@/components/ui/Card';
import { useLampStore } from '@/store/useLampStore';
import { useDeviceStore } from '@/store/useDeviceStore';
import { selectEnabledItems } from '@/store/selectors';
import { useToast } from '../hooks/useToast';

const LINK_SECONDARY =
  'inline-flex min-h-[44px] items-center justify-center rounded-card border border-line bg-surface px-4 text-sm font-semibold hover:bg-soft';
const LINK_PRIMARY =
  'inline-flex min-h-[44px] items-center justify-center rounded-card bg-accent px-6 text-base font-semibold text-surface hover:opacity-90';

interface Row {
  icon: string;
  title: string;
  desc: string;
  action: string;
  href: string;
}

export function SettingsHub() {
  const config = useLampStore((s) => s.config);
  const status = useDeviceStore((s) => s.status);
  const toast = useToast((s) => s.message);
  const clearToast = useToast((s) => s.clear);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(clearToast, 3000);
    return () => clearTimeout(t);
  }, [toast, clearToast]);

  const names = selectEnabledItems(config)
    .map((i) => i.label)
    .join(' · ');
  const rows: Row[] = [
    { icon: '▣', title: '준비할 물건', desc: `${names}의 이름과 안내 순서`, action: '물건 변경', href: '/customize/items' },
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
    </div>
  );
}
