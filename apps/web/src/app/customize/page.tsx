'use client';

import { AppShell } from '@/components/AppShell';
import { useLampStore } from '@/store/useLampStore';

export default function Page() {
  const draft = useLampStore((s) => s.draft);
  return (
    <AppShell title="나의 현관">
      <p className="mb-3 font-semibold">{draft.name}</p>
      <ul className="list-disc pl-5">
        {draft.items.map((item) => (
          <li key={item.id}>{item.label}</li>
        ))}
      </ul>
    </AppShell>
  );
}
