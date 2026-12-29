'use client';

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

  return (
    <button
      type="button"
      onClick={signOut}
      disabled={state === 'busy'}
      className="whitespace-nowrap rounded-full border border-on-surface-dark/30 px-gutter-md py-2.5 font-label text-label-lg text-on-surface-dark transition-colors duration-state-change hover:bg-on-surface-dark/10 focus-visible:outline-accent disabled:opacity-60"
    >
      <span aria-live="polite">{{ idle: 'Sign out', busy: 'Signing out…', failed: 'Try again' }[state]}</span>
    </button>
  );
}
