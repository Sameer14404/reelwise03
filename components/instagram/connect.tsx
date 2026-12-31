'use client';

import { Camera, Check } from 'lucide-react';
import { useEffect, useState } from 'react';
import { send } from '@/components/app/request';
import { messageBox } from '@/components/app/save-status';
import type { ConnectionView, Outcome } from '@/src/contracts/publish';

/** Goes to the official Meta page. `projectId` is where the person comes back to; without it, Settings. */
export function useConnect(projectId?: string) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  // Coming back with the browser's Back button can show this page as it was left.
  useEffect(() => {
    const back = (event: PageTransitionEvent) => event.persisted && setBusy(false);
    window.addEventListener('pageshow', back);
    return () => window.removeEventListener('pageshow', back);
  }, []);
  async function connect() {
    setBusy(true);
    setError(undefined);
    const result = await send<{ url: string }>('POST', '/api/instagram/connect', { projectId });
    if ('data' in result) return window.location.assign(result.data.url);
    setBusy(false);
    setError(result.error);
  }
  return { busy, error, connect };
}

const NEWS: Record<Outcome, string> = {
  connected: 'Your Instagram account is connected.',
  choose: 'You are signed in. Check which account your videos go to.',
  cancelled: 'You did not finish signing in, so nothing was connected.',
  expired: 'That sign-in took too long or was opened twice. Please connect again.',
  empty: 'No Instagram account was shared with Reelwise. Connect again and tick your account on the Meta page. It must be a Business or Creator account.',
  taken: 'This Instagram account cannot be connected here. Connect a different one.',
  busy: 'The account was not changed, because a video is still being posted or needs an answer from you. Finish that first.',
  failed: 'Instagram did not finish the connection. Please try again in a few minutes.',
};

/** What happened on the Meta page. The address is cleaned, so a reload does not say it again. */
export function ConnectNews({ outcome }: { outcome: Outcome | undefined }) {
  useEffect(() => {
    if (!outcome) return;
    // After Next.js has set up its own handling of the address, which would put it back.
    const timer = setTimeout(() => window.history.replaceState(null, '', window.location.pathname));
    return () => clearTimeout(timer);
  }, [outcome]);
  if (!outcome) return null;
  const good = outcome === 'connected' || outcome === 'choose';
  return (
    <p role={good ? 'status' : 'alert'} className={`${messageBox} ${good ? 'border-outline-strong' : 'border-red-700'}`}>
      {NEWS[outcome]}
    </p>
  );
}

const PROMISES = ['Works with Business and Creator accounts', 'Nothing is posted until you say so', 'Disconnect at any time'];

/** From the Stitch screen "Publish connect". */
export function ConnectCard({ state, projectId, onChoose, onDisconnect }: { state: Exclude<ConnectionView['state'], 'connected'>; projectId?: string; onChoose: () => void; onDisconnect?: () => void }) {
  const { busy, error, connect } = useConnect(projectId);
  const [title, text, label] = {
    off: ['Instagram is not set up yet', 'Posting from Reelwise needs a few settings from the Meta app first. Until then, download the video and post it in the Instagram app.', ''],
    none: ['Connect your Instagram', 'You sign in on the official Meta page. Reelwise never sees your password.', 'Connect Instagram'],
    choose: ['Choose your Instagram account', 'You shared more than one account. Pick the one your videos go to.', 'Choose account'],
    expired: ['Instagram needs you to sign in again', 'Your connection ended. You sign in on the official Meta page. Reelwise never sees your password.', 'Connect again'],
  }[state] as [string, string, string];
  return (
    <div className="flex flex-1 flex-col items-start gap-6">
      <span className="inline-flex h-14 w-14 items-center justify-center rounded-full border border-outline bg-surface">
        <Camera size={26} aria-hidden="true" />
      </span>
      <div className="flex flex-col gap-2">
        <h2 className="font-headline text-[24px] font-bold leading-tight">{title}</h2>
        <p className="text-[16px] leading-relaxed text-text-secondary">{text}</p>
      </div>
      {state !== 'off' && (
        <>
          <ul className="flex flex-col gap-4">
            {PROMISES.map((promise) => (
              <li key={promise} className="flex items-center gap-3.5 text-[16px]">
                <Check size={22} className="shrink-0" aria-hidden="true" />
                {promise}
              </li>
            ))}
          </ul>
          <div className="mt-auto flex flex-wrap items-center gap-x-4 gap-y-2 max-sm:w-full max-sm:flex-col">
            <button
              type="button"
              onClick={() => (state === 'choose' ? onChoose() : void connect())}
              disabled={busy}
              className="inline-flex min-h-14 items-center justify-center rounded-full bg-primary px-8 text-[16px] text-on-primary transition-opacity duration-state-change hover:opacity-90 focus-visible:outline-primary disabled:opacity-60 max-sm:w-full"
            >
              {busy ? 'Opening Meta…' : label}
            </button>
            {state === 'expired' && onDisconnect && (
              <button type="button" onClick={onDisconnect} disabled={busy} className="min-h-[44px] px-3 text-[15px] text-text-secondary underline underline-offset-4 hover:text-on-surface focus-visible:outline-primary">
                Disconnect
              </button>
            )}
          </div>
        </>
      )}
      <p role="alert" className="text-body-md text-red-700 empty:hidden">
        {error}
      </p>
    </div>
  );
}
