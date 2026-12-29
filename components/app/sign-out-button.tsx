'use client';

import { CircleAlert, LogOut } from 'lucide-react';
import { useState } from 'react';

export function SignOutButton() {
  const [state, setState] = useState<'idle' | 'busy' | 'failed'>('idle');

  async function signOut() {
    setState('busy');
    const response = await fetch('/api/session/sign-out', { method: 'POST' }).catch(() => null);
    // A full page load also clears anything private still held in memory.
    if (response?.ok) window.location.replace('/sign-in');
    else setState('failed');
  }

  const failed = state === 'failed';
  return (
    <button
      type="button"
      onClick={signOut}
      disabled={state === 'busy'}
      aria-label={failed ? 'Sign out failed. Try again' : 'Sign out'}
      title={failed ? 'Sign out failed. Try again' : 'Sign out'}
      className="inline-flex h-11 shrink-0 items-center justify-center gap-1 rounded-full px-3 text-label-md text-on-surface-dark/80 transition-colors duration-state-change hover:bg-on-surface-dark/10 hover:text-on-surface-dark focus-visible:outline-accent disabled:opacity-60"
    >
      {failed ? <CircleAlert size={20} aria-hidden="true" /> : <LogOut size={20} aria-hidden="true" />}
      <span role="status" className="empty:hidden">
        {failed ? 'Retry' : ''}
      </span>
    </button>
  );
}
