'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';

/** Loads the page's data again every few seconds, while a card on it is still being made. */
export function KeepFresh() {
  const router = useRouter();
  useEffect(() => {
    const timer = setInterval(() => !document.hidden && router.refresh(), 5000);
    return () => clearInterval(timer);
  }, [router]);
  return null;
}
