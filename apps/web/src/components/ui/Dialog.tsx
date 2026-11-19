'use client';

import { useEffect, useId, useRef, type ReactNode } from 'react';

export interface DialogProps {
  open: boolean;
  title: string;
  onClose(): void; // Escape / 바깥 닫기
  children: ReactNode;
}

/** `<dialog>` 기반. showModal()이 있으면 네이티브 focus trap·Escape를 쓰고, 없는 환경(jsdom)에서는 open 속성으로 대체한다. */
export function Dialog({ open, title, onClose, children }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const el = ref.current;
    if (!el || !open) return;
    if (typeof el.showModal === 'function') {
      if (!el.open) el.showModal();
    } else {
      el.setAttribute('open', '');
    }
    return () => {
      if (typeof el.close === 'function') el.close();
      else el.removeAttribute('open');
    };
  }, [open]);

  if (!open) return null;
  return (
    <dialog
      ref={ref}
      role="dialog"
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') onClose();
      }}
      className="m-auto w-full max-w-sm rounded-card border border-line bg-surface p-6 text-ink backdrop:bg-ink/40"
    >
      <h2 id={titleId} className="mb-2 text-lg font-bold">
        {title}
      </h2>
      {children}
    </dialog>
  );
}
