'use client';

import { CircleCheck } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Handle, Modal } from '@/components/app/modal';
import { send } from '@/components/app/request';
import { dialogBody, dialogCard, pill, Problem, secondary } from '@/components/app/video-dialogs';
import type { ConnectionView } from '@/src/contracts/publish';
import { useConnect } from './connect';

const Disc = ({ username }: { username: string }) => (
  <span aria-hidden="true" className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-surface-dark text-[14px] text-on-surface-dark">
    {username.replace(/[^a-z0-9]/gi, '').slice(0, 2).toUpperCase() || 'IG'}
  </span>
);

export function AccountRow({ username, children }: { username: string; children?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-3 rounded-xl border border-outline bg-surface-card px-4 py-3 lg:bg-surface">
      <div className="flex min-w-0 items-center gap-3">
        <Disc username={username} />
        <div className="flex min-w-0 flex-col leading-tight">
          <span className="truncate text-[15px] font-semibold">@{username}</span>
          <span className="text-[14px] text-text-secondary">Instagram</span>
        </div>
      </div>
      {children}
    </div>
  );
}

/** Pick another of the shared accounts, connect a different one, or disconnect. Not in Stitch yet; it follows the other dialogs. */
export function AccountDialog({ connection, projectId, disconnect = false, onClose, onChanged }: { connection: ConnectionView; projectId?: string; /** Goes straight to that question. */ disconnect?: boolean; onClose: () => void; onChanged: () => Promise<void> }) {
  const meta = useConnect(projectId);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [leaving, setLeaving] = useState(disconnect);
  const { account, choices } = connection;
  async function change(method: 'PATCH' | 'DELETE', body: object) {
    setBusy(true);
    setError(undefined);
    const result = await send('DELETE' === method ? 'DELETE' : 'PATCH', '/api/instagram/connection', body);
    if ('error' in result) {
      setBusy(false);
      return setError(result.error);
    }
    await onChanged();
    onClose();
  }
  const waiting = busy || meta.busy;
  if (leaving) {
    return (
      <Modal label="Disconnect Instagram?" onClose={onClose} className={dialogCard}>
        <div className={dialogBody}>
          <Handle />
          <div className="flex flex-col gap-gutter-sm">
            <h2 className="font-headline text-headline-md">Disconnect Instagram?</h2>
            <p className="text-body-md text-text-secondary">Scheduled posts will stop. Videos that are on Instagram already stay there. You can connect again at any time.</p>
          </div>
          <Problem>{error}</Problem>
          <div className="flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end sm:gap-gutter-sm">
            <button type="button" autoFocus onClick={onClose} className={secondary}>
              Stay connected
            </button>
            <button type="button" onClick={() => void change('DELETE', {})} disabled={waiting} className={`${pill} bg-red-700 text-on-primary hover:bg-red-800 focus-visible:outline-red-700`}>
              {busy ? 'Disconnecting…' : 'Disconnect'}
            </button>
          </div>
        </div>
      </Modal>
    );
  }
  return (
    <Modal label="Instagram account" onClose={onClose} className={dialogCard}>
      <div className={dialogBody}>
        <Handle />
        <div className="flex flex-col gap-gutter-sm">
          <h2 className="font-headline text-headline-md">Instagram account</h2>
          <p className="text-body-md text-text-secondary">Your videos are posted to this account. A scheduled post stops if you change it.</p>
        </div>
        <ul className="flex max-h-[40vh] flex-col gap-2 overflow-y-auto p-0.5">
          {choices.map((choice) => {
            const current = choice.id === account?.id;
            return (
              <li key={choice.id}>
                <button
                  type="button"
                  aria-pressed={current}
                  disabled={waiting}
                  onClick={() => (current ? onClose() : void change('PATCH', { accountId: choice.id }))}
                  className={`flex min-h-[60px] w-full items-center gap-3 rounded-xl border px-4 py-2.5 text-left text-[15px] transition-colors duration-state-change focus-visible:outline-primary disabled:opacity-60 ${current ? 'border-primary bg-surface-muted ring-1 ring-primary' : 'border-outline bg-surface hover:bg-surface-muted'}`}
                >
                  <Disc username={choice.username} />
                  <span className="min-w-0 flex-1 truncate font-semibold">@{choice.username}</span>
                  {current && <CircleCheck size={20} aria-hidden="true" />}
                </button>
              </li>
            );
          })}
        </ul>
        <Problem>{error ?? meta.error}</Problem>
        <div className="flex flex-col gap-2.5">
          <button type="button" onClick={() => void meta.connect()} disabled={waiting} className={secondary}>
            {meta.busy ? 'Opening Meta…' : 'Use a different account'}
          </button>
          <button type="button" onClick={() => setLeaving(true)} disabled={waiting} className="min-h-[44px] text-[15px] text-text-secondary underline underline-offset-4 hover:text-on-surface focus-visible:outline-primary">
            Disconnect
          </button>
        </div>
      </div>
    </Modal>
  );
}
