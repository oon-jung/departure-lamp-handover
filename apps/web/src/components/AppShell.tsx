'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { useLampStore } from '@/store/useLampStore';
import { selectIsDirty } from '@/store/selectors';
import { OwnerBadge } from '@/features/auth/components/OwnerBadge';
import { TutorialCoach, useTutorialCoachActive } from '@/features/tutorial/components/TutorialCoach';
import { NavigationGuardContext } from './NavigationGuard';
import { Sidebar } from './Sidebar';
import { TopBar } from './TopBar';
import { UnsavedChangesDialog } from './UnsavedChangesDialog';

export interface AppShellProps {
  title: string;
  aside?: ReactNode;
  ownerSlot?: ReactNode;
  children: ReactNode;
}

export function AppShell({ title, aside, ownerSlot, children }: AppShellProps) {
  const router = useRouter();
  const dirty = useLampStore(selectIsDirty);
  const discardDraft = useLampStore((s) => s.discardDraft);
  const [pending, setPending] = useState<string | null>(null);
  const coachActive = useTutorialCoachActive();

  useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [dirty]);

  const navigate = (href: string) => {
    if (dirty) setPending(href);
    else router.push(href);
  };

  return (
    <NavigationGuardContext.Provider value={navigate}>
      <div className="flex min-h-screen">
        <Sidebar onNavigate={navigate} />
        <div className={`flex min-w-0 flex-1 flex-col ${coachActive ? 'pb-56 lg:pb-48' : 'pb-16 lg:pb-0'}`}>
          <TopBar title={title} ownerSlot={ownerSlot ?? <OwnerBadge />} />
          <div className="flex flex-1 gap-6 p-6">
            <main className="min-w-0 flex-1">{children}</main>
            {aside}
          </div>
        </div>
        <TutorialCoach />
        <UnsavedChangesDialog
          open={pending !== null}
          onStay={() => setPending(null)}
          onDiscard={() => {
            const href = pending;
            discardDraft();
            setPending(null);
            if (href) router.push(href);
          }}
        />
      </div>
    </NavigationGuardContext.Provider>
  );
}
