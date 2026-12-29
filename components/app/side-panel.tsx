'use client';

import { useSyncExternalStore, type ReactNode } from 'react';
import { Modal } from './modal';

const WIDE = '(min-width: 1280px)';
function watchWide(listener: () => void) {
  const query = window.matchMedia(WIDE);
  query.addEventListener('change', listener);
  return () => query.removeEventListener('change', listener);
}
/** Whether a panel fits beside the page. */
export const useWide = () => useSyncExternalStore(watchWide, () => window.matchMedia(WIDE).matches, () => true);

/** Beside the page on wide screens, where the page leaves room for it; over the page on others. */
export function SidePanel({ label, wide, onClose, children }: { label: string; wide: boolean; onClose: () => void; children: ReactNode }) {
  return wide ? (
    <aside
      aria-label={label}
      onKeyDown={(event) => event.key === 'Escape' && onClose()}
      className="fixed bottom-4 right-4 top-4 z-20 w-[360px] overflow-hidden rounded-xl border border-outline bg-surface-card shadow-[0_16px_40px_-10px_rgba(11,11,11,0.16)]"
    >
      {children}
    </aside>
  ) : (
    <Modal
      label={label}
      onClose={onClose}
      className="m-0 ml-auto h-dvh max-h-none w-full max-w-none bg-surface-card text-on-surface-card backdrop:bg-surface-dark/55 sm:w-[400px]"
    >
      {children}
    </Modal>
  );
}
