'use client';

import { useEffect } from 'react';
import { useLampStore } from './useLampStore';

/** Restores the persisted store after hydration so the first client render matches the server HTML. */
export function StoreHydrator() {
  useEffect(() => {
    void useLampStore.persist.rehydrate();
  }, []);
  return null;
}
