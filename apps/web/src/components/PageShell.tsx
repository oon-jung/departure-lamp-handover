import type { ReactNode } from 'react';
import { Stepper, type StepRoute } from './Stepper';

export function PageShell({ route, title, children }: { route: StepRoute; title: string; children: ReactNode }) {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-6 p-6">
      <h1 className="text-2xl font-bold">{title}</h1>
      <Stepper current={route} />
      <section className="rounded-xl border border-zinc-300 p-6">{children}</section>
    </main>
  );
}
