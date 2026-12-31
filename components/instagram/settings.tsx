'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import type { ConnectionView, Outcome } from '@/src/contracts/publish';
import { AccountDialog, AccountRow } from './account';
import { ConnectCard, ConnectNews } from './connect';

/** The Instagram part of Settings. The rest of that screen is not designed yet. */
export function InstagramSettings({ connection, outcome }: { connection: ConnectionView; outcome?: Outcome }) {
  const router = useRouter();
  const [open, setOpen] = useState<'account' | 'disconnect' | undefined>(outcome === 'choose' ? 'account' : undefined);
  return (
    <>
      <ConnectNews outcome={outcome} />
      <section aria-label="Instagram" className="flex flex-col gap-5 rounded-xl border border-outline bg-surface-card p-5 text-on-surface-card shadow-[0_12px_32px_-8px_rgba(11,11,11,0.08)] sm:p-6">
        {connection.state === 'connected' ? (
          <>
            <h2 className="font-headline text-title-lg">Instagram</h2>
            <AccountRow username={connection.account!.username}>
              <button type="button" onClick={() => setOpen('account')} className="min-h-[44px] px-3 text-[14px] underline underline-offset-4 focus-visible:outline-primary">
                Change
              </button>
            </AccountRow>
          </>
        ) : (
          <ConnectCard state={connection.state} onChoose={() => setOpen('account')} onDisconnect={() => setOpen('disconnect')} />
        )}
      </section>
      {open && <AccountDialog connection={connection} disconnect={open === 'disconnect'} onClose={() => setOpen(undefined)} onChanged={async () => router.refresh()} />}
    </>
  );
}
