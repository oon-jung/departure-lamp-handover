'use client';

import { PageShell } from '@/components/PageShell';
import { useLampStore } from '@/store/useLampStore';

export default function Page() {
  const config = useLampStore((s) => s.config);
  return (
    <PageShell route="customize" title="직접 다듬기">
      <p className="mb-3 font-semibold">{config.name}</p>
      <ul className="list-disc pl-5">
        {config.items.map((item) => (
          <li key={item.id}>{item.label}</li>
        ))}
      </ul>
    </PageShell>
  );
}
