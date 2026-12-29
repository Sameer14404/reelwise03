'use client';

import { useTransition } from 'react';

/** Shown when a page cannot load, for example while the database is down. */
export default function ErrorPage({ retry }: { error: unknown; retry: () => void }) {
  const [retrying, startRetry] = useTransition();
  return (
    <div className="flex min-h-screen items-center justify-center bg-surface p-gutter-md font-body text-on-surface antialiased">
      <main className="w-full max-w-md rounded-xl border border-outline bg-surface-card p-gutter-xl text-center shadow-[0_24px_60px_-12px_rgba(11,11,11,0.10)]">
        {/* A full page load, so nothing from the failed page is kept. */}
        <a href="/" className="font-display text-headline-md tracking-tight text-on-surface-card focus-visible:outline-primary">
          Reelwise
        </a>
        <div role="alert" className="mt-gutter-xl">
          <h1 className="text-balance font-display text-display-lg-mobile">This page could not load</h1>
          <p className="mt-gutter-sm text-pretty text-body-md text-text-secondary">
            Something went wrong on our side. It is usually temporary, so please try again in a moment.
          </p>
        </div>
        <button
          type="button"
          onClick={() => startRetry(retry)}
          disabled={retrying}
          className="mt-gutter-lg min-h-[48px] w-full rounded-full bg-primary px-gutter-lg py-3 font-label text-label-lg text-on-primary transition-[transform,opacity] duration-state-change ease-state-change hover:opacity-90 focus-visible:outline-primary active:scale-95 disabled:opacity-60"
        >
          <span aria-live="polite">{retrying ? 'Trying again…' : 'Try again'}</span>
        </button>
      </main>
    </div>
  );
}
