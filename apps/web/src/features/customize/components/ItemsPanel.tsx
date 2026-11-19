'use client';

import { Fragment, useState } from 'react';
import type { ItemSlot } from '@lamp/schema';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Toggle } from '@/components/ui/Toggle';
import { useLampStore } from '@/store/useLampStore';
import { useDeviceStore } from '@/store/useDeviceStore';
import { reorderItems } from '../lib/reorderItems';
import { SaveBar } from './SaveBar';

const INPUT = 'min-h-[44px] w-full rounded-card border border-line bg-surface px-3 text-sm';

function sensorHint(item: ItemSlot, connected: boolean, remaining: (boolean | null)[] | undefined): string {
  const r = connected ? remaining?.[item.switchIndex] : null;
  const state = typeof r === 'boolean' ? (r ? '물건 있음' : '비어 있음') : '감지 상태는 연결 후 확인';
  return `받침판 ${item.switchIndex + 1} · ${state}`;
}

export function ItemsPanel() {
  const items = useLampStore((s) => s.draft.items);
  const updateDraft = useLampStore((s) => s.updateDraft);
  const status = useDeviceStore((s) => s.status);
  const sensors = useDeviceStore((s) => s.sensors);
  const [editing, setEditing] = useState<string | null>(null);

  const patchItem = (index: number, patch: Partial<ItemSlot>) =>
    updateDraft((c) => ({
      ...c,
      items: c.items.map((it, i) => (i === index ? { ...it, ...patch } : it)),
    }));
  const move = (from: number, to: number) => updateDraft((c) => ({ ...c, items: reorderItems(c.items, from, to) }));

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-2xl font-bold">준비할 물건</h1>
        <p className="mt-1 text-muted">받침판에 남아 있는 물건을 순서대로 알려줘요.</p>
      </div>
      <p className="rounded-card bg-soft px-4 py-3 text-sm">
        물건을 안내할지 선택하고, 오른쪽 ↑ ↓ 버튼으로 안내 순서를 바꿔요.
      </p>
      <Card className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-line text-muted">
              <th className="py-2 pr-4 font-medium">물건 / 받침판</th>
              <th className="py-2 pr-4 font-medium">알림 받기</th>
              <th className="py-2 pr-4 font-medium">물건 정보</th>
              <th className="py-2 font-medium">안내 순서</th>
            </tr>
          </thead>
          <tbody>
            {items.map((item, i) => (
              <Fragment key={item.id}>
                <tr className="border-b border-line">
                  <td className="py-2 pr-4">
                    <p className="font-semibold">{`${i + 1}. ${item.label}`}</p>
                    <p className="text-muted">
                      {sensorHint(item, status === 'connected', sensors?.remaining)}
                    </p>
                  </td>
                  <td className="py-2 pr-4">
                    <Toggle
                      checked={item.enabled}
                      onChange={(v) => patchItem(i, { enabled: v })}
                      label={`${item.label} 알림 받기`}
                    />
                  </td>
                  <td className="py-2 pr-4">
                    <Button
                      variant="secondary"
                      aria-label={`${item.label} 이름 · 받침판 수정`}
                      aria-expanded={editing === item.id}
                      onClick={() => setEditing(editing === item.id ? null : item.id)}
                    >
                      이름 · 받침판 수정
                    </Button>
                  </td>
                  <td className="py-2">
                    <div className="flex gap-1">
                      <Button
                        variant="ghost"
                        aria-label={`${item.label} 위로`}
                        disabled={i === 0}
                        onClick={() => move(i, i - 1)}
                      >
                        ↑
                      </Button>
                      <Button
                        variant="ghost"
                        aria-label={`${item.label} 아래로`}
                        disabled={i === items.length - 1}
                        onClick={() => move(i, i + 1)}
                      >
                        ↓
                      </Button>
                    </div>
                  </td>
                </tr>
                {editing === item.id && (
                  <tr className="border-b border-line bg-soft">
                    <td colSpan={4} className="p-4">
                      <div className="grid gap-3 sm:grid-cols-3">
                        <label className="flex flex-col gap-1 text-sm font-medium">
                          이름 (최대 12자)
                          <input
                            aria-label={`${item.label} 이름`}
                            className={INPUT}
                            maxLength={12}
                            value={item.label}
                            onChange={(e) => patchItem(i, { label: e.target.value })}
                          />
                        </label>
                        <label className="flex flex-col gap-1 text-sm font-medium">
                          OLED 이름 (영문 10자)
                          <input
                            aria-label={`${item.label} OLED 이름`}
                            className={INPUT}
                            value={item.oledLabel}
                            onChange={(e) => patchItem(i, { oledLabel: e.target.value })}
                          />
                        </label>
                        <label className="flex flex-col gap-1 text-sm font-medium">
                          받침판
                          <select
                            aria-label={`${item.label} 받침판`}
                            className={INPUT}
                            value={item.switchIndex + 1}
                            onChange={(e) =>
                              patchItem(i, { switchIndex: (Number(e.target.value) - 1) as ItemSlot['switchIndex'] })
                            }
                          >
                            <option value={1}>1번</option>
                            <option value={2}>2번</option>
                            <option value={3}>3번</option>
                          </select>
                        </label>
                      </div>
                    </td>
                  </tr>
                )}
              </Fragment>
            ))}
          </tbody>
        </table>
      </Card>
      <SaveBar />
    </div>
  );
}
