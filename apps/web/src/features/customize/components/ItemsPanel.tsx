'use client';

import { Fragment, useState } from 'react';
import type { ItemSlot } from '@lamp/schema';
import { ArrowDownIcon, ArrowUpIcon, TrashIcon } from '@/components/Icons';
import { DesignIcon } from '@/components/DesignIcon';
import { SpatialLayout } from './SpatialLayout';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Toggle } from '@/components/ui/Toggle';
import { useDeviceStore } from '@/store/useDeviceStore';
import { useHydrated } from '@/store/useHydrated';
import { useLampStore } from '@/store/useLampStore';
import { addItem, MAX_ITEMS, nextSwitchIndex, removeItem } from '../lib/itemSlots';
import { reorderItems } from '../lib/reorderItems';
import { SaveBar } from './SaveBar';

const ASCII_ONLY = /^[\x20-\x7E]*$/;
const INPUT =
  'min-h-[44px] w-full rounded-card border border-line bg-surface px-3 text-sm transition focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/15';

function sensorHint(
  item: ItemSlot,
  connected: boolean,
  remaining: (boolean | null)[] | undefined,
): { text: string; tone: 'on' | 'off' | 'unknown' } {
  const r = connected ? remaining?.[item.switchIndex] : null;
  if (typeof r === 'boolean') {
    return {
      text: `받침판 ${item.switchIndex + 1} · ${r ? '물건 있음' : '비어 있음'}`,
      tone: r ? 'on' : 'off',
    };
  }
  return {
    text: `받침판 ${item.switchIndex + 1} · 감지 상태는 연결 후 확인`,
    tone: 'unknown',
  };
}

export function ItemsPanel() {
  const hydrated = useHydrated();
  const items = useLampStore((s) => s.draft.items);
  const updateDraft = useLampStore((s) => s.updateDraft);
  const status = useDeviceStore((s) => s.status);
  const sensors = useDeviceStore((s) => s.sensors);
  const [editing, setEditing] = useState<number | null>(null);
  const [adding, setAdding] = useState(false);
  const [newLabel, setNewLabel] = useState('');
  const [newOled, setNewOled] = useState('');
  const [newSwitch, setNewSwitch] = useState<number>(0);
  const free = nextSwitchIndex(items);
  const freePads = ([0, 1, 2] as const).filter((n) => !items.some((it) => it.switchIndex === n));
  const chosenSwitch = freePads.find((n) => n === newSwitch) ?? free;
  const canAdd = newLabel.trim() !== '' && newOled !== '' && ASCII_ONLY.test(newOled);

  const openForm = () => {
    setNewLabel('');
    setNewOled('');
    setNewSwitch(free ?? 0);
    setAdding(true);
  };
  const submitAdd = () => {
    if (!canAdd) return;
    updateDraft((c) => ({
      ...c,
      items: addItem(c.items, {
        label: newLabel.trim(),
        oledLabel: newOled,
        switchIndex: chosenSwitch ?? undefined,
      }),
    }));
    setAdding(false);
  };
  const remove = (index: number) => {
    setEditing(null);
    updateDraft((c) => ({ ...c, items: removeItem(c.items, index) }));
  };

  const patchItem = (index: number, patch: Partial<ItemSlot>) =>
    updateDraft((c) => ({
      ...c,
      items: c.items.map((it, i) => (i === index ? { ...it, ...patch } : it)),
    }));
  const move = (from: number, to: number) => {
    setEditing(null);
    updateDraft((c) => ({ ...c, items: reorderItems(c.items, from, to) }));
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-1.5">
        <h1 className="page-title">준비할 물건</h1>
        <p className="mt-2 text-[15px] text-muted">받침판에 남아 있는 물건을 순서대로 알려줘요.</p>
      </div>
      <div className="grid items-start gap-8 xl:grid-cols-[minmax(0,1fr)_340px]">
      <div className="min-w-0">
      <p className="mb-4 text-sm text-muted">
        물건을 안내할지 선택하고, 오른쪽 ↑ ↓ 버튼으로 안내 순서를 바꿔요.
      </p>
      {!hydrated ? (
        <div className="h-40 animate-pulse rounded-card bg-soft" />
      ) : items.length === 0 ? (
        <Card className="border-dashed py-10 text-center">
          <p className="text-sm text-muted">아직 물건이 없어요. 물건 추가를 눌러 시작해요.</p>
        </Card>
      ) : (
        <div className="min-w-0">
          <table className="items-table w-full border-separate border-spacing-y-3 text-left text-sm">
            <thead>
              <tr className="text-xs font-normal text-faint">
                <th className="py-2.5 pr-4">물건 / 받침판</th>
                <th className="py-2.5 pr-4">알림 받기</th>
                <th className="py-2.5 pr-4">물건 정보</th>
                <th className="py-2.5">안내 순서</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item, i) => {
                const hint = sensorHint(item, status === 'connected', sensors?.remaining);
                return (
                  <Fragment key={i}>
                    <tr className="item-row bg-surface transition-colors hover:bg-bg/50">
                      <td className="px-3 py-4">
                        <div className="flex items-center gap-3">
                          <span className="text-3xl font-semibold text-forest">{i + 1}</span>
                          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-soft text-accent"><DesignIcon name={item.id === 'wallet' ? 'wallet' : item.id === 'umbrella' ? 'umbrella' : 'key'} size={17} /></span>
                          <p className="font-semibold text-ink">{item.label}</p>
                        </div>
                        <p className="mt-0.5 flex items-center gap-1.5 text-xs text-muted">
                          <span
                            aria-hidden="true"
                            className={`h-1.5 w-1.5 rounded-full ${
                              hint.tone === 'on'
                                ? 'bg-accent'
                                : hint.tone === 'off'
                                  ? 'bg-warn'
                                  : 'bg-muted/50'
                            }`}
                          />
                          {hint.text}
                        </p>
                      </td>
                      <td className="px-3 py-4">
                        <Toggle
                          checked={item.enabled}
                          onChange={(v) => patchItem(i, { enabled: v })}
                          label={`${item.label} 알림 받기`}
                        />
                      </td>
                      <td className="px-3 py-4">
                        <Button
                          variant="ghost"
                          className="px-1 text-xs text-accent"
                          aria-label={`${item.label} 이름 · 받침판 수정`}
                          aria-expanded={editing === i}
                          onClick={() => setEditing(editing === i ? null : i)}
                        >
                          이름 · 받침판 수정
                        </Button>
                      </td>
                      <td className="px-2 py-4">
                        <div className="flex items-center gap-1">
                          <Button
                            variant="ghost"
                            className="px-2.5"
                            aria-label={`${item.label} 위로`}
                            disabled={i === 0}
                            onClick={() => move(i, i - 1)}
                          >
                            <ArrowUpIcon size={16} />
                          </Button>
                          <Button
                            variant="ghost"
                            className="px-2.5"
                            aria-label={`${item.label} 아래로`}
                            disabled={i === items.length - 1}
                            onClick={() => move(i, i + 1)}
                          >
                            <ArrowDownIcon size={16} />
                          </Button>
                          <Button
                            variant="ghost"
                            className="px-2.5 text-muted hover:text-error"
                            aria-label={`${item.label} 삭제`}
                            onClick={() => remove(i)}
                          >
                            <TrashIcon size={16} />
                          </Button>
                        </div>
                      </td>
                    </tr>
                    {editing === i && (
                      <tr className="border-b border-line bg-soft/60">
                        <td colSpan={4} className="p-4">
                          <div className="animate-fade-up grid gap-3 sm:grid-cols-3">
                            <label className="flex flex-col gap-1.5 text-xs font-semibold text-ink">
                              이름 (최대 12자)
                              <input
                                aria-label={`${item.label} 이름`}
                                className={INPUT}
                                maxLength={12}
                                value={item.label}
                                onChange={(e) => patchItem(i, { label: e.target.value })}
                              />
                            </label>
                            <label className="flex flex-col gap-1.5 text-xs font-semibold text-ink">
                              OLED 이름 (영문 10자)
                              <input
                                aria-label={`${item.label} OLED 이름`}
                                className={INPUT}
                                value={item.oledLabel}
                                onChange={(e) => patchItem(i, { oledLabel: e.target.value })}
                              />
                            </label>
                            <label className="flex flex-col gap-1.5 text-xs font-semibold text-ink">
                              받침판
                              <select
                                aria-label={`${item.label} 받침판`}
                                className={INPUT}
                                value={item.switchIndex + 1}
                                onChange={(e) =>
                                  patchItem(i, {
                                    switchIndex: (Number(e.target.value) -
                                      1) as ItemSlot['switchIndex'],
                                  })
                                }
                              >
                                {([0, 1, 2] as const).map((n) => (
                                  <option
                                    key={n}
                                    value={n + 1}
                                    disabled={items.some((o, j) => j !== i && o.switchIndex === n)}
                                  >
                                    {n + 1}번
                                  </option>
                                ))}
                              </select>
                            </label>
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="secondary" disabled={free === null || adding} onClick={openForm}>
            <span aria-hidden="true">+</span>
            물건 추가
          </Button>
          {items.length >= MAX_ITEMS && (
            <span className="text-sm text-muted">받침판은 3개까지</span>
          )}
        </div>
        {adding && (
          <div className="animate-fade-up grid gap-3 rounded-card border border-accent/25 bg-soft/60 p-4 sm:grid-cols-4">
            <label className="flex flex-col gap-1.5 text-xs font-semibold text-ink">
              이름 (최대 12자)
              <input
                aria-label="새 물건 이름"
                className={INPUT}
                maxLength={12}
                value={newLabel}
                onChange={(e) => setNewLabel(e.target.value)}
              />
            </label>
            <label className="flex flex-col gap-1.5 text-xs font-semibold text-ink">
              OLED 영문 (10자)
              <input
                aria-label="새 물건 OLED 영문"
                className={INPUT}
                placeholder="Wallet"
                maxLength={10}
                pattern="[\x20-\x7E]*"
                value={newOled}
                onChange={(e) => setNewOled(e.target.value)}
              />
            </label>
            <label className="flex flex-col gap-1.5 text-xs font-semibold text-ink">
              받침판
              <select
                aria-label="새 물건 받침판"
                className={INPUT}
                value={chosenSwitch === null ? '' : chosenSwitch + 1}
                onChange={(e) => setNewSwitch(Number(e.target.value) - 1)}
              >
                {freePads.map((n) => (
                  <option key={n} value={n + 1}>
                    {n + 1}번
                  </option>
                ))}
              </select>
            </label>
            <div className="flex items-end gap-2">
              <Button variant="primary" disabled={!canAdd} onClick={submitAdd}>
                추가
              </Button>
              <Button variant="secondary" onClick={() => setAdding(false)}>
                취소
              </Button>
            </div>
          </div>
        )}
      </div>
      </div>
      <SpatialLayout />
      </div>
      <SaveBar />
    </div>
  );
}
