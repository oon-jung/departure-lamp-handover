'use client';

import { createContext, useContext, type ComponentProps } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';

export type GuardedNavigate = (href: string) => void;

export const NavigationGuardContext = createContext<GuardedNavigate | null>(null);

/** Guarded navigate from AppShell when present; plain router.push otherwise. */
export function useGuardedNavigate(): GuardedNavigate {
  const router = useRouter();
  const guarded = useContext(NavigationGuardContext);
  return guarded ?? ((href) => router.push(href));
}

type GuardedLinkProps = Omit<ComponentProps<typeof Link>, 'href'> & { href: string };

export function GuardedLink({ href, onClick, children, ...rest }: GuardedLinkProps) {
  const navigate = useGuardedNavigate();
  return (
    <Link
      {...rest}
      href={href}
      onClick={(e) => {
        onClick?.(e);
        if (e.defaultPrevented) return;
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return; // let the browser open new tabs
        e.preventDefault();
        navigate(href);
      }}
    >
      {children}
    </Link>
  );
}
