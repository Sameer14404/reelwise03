'use client';

import { CircleAlert } from 'lucide-react';
import { useRef, useState, type FormEvent } from 'react';

const field =
  'w-full min-h-[48px] rounded-md border border-[#8A857B] bg-surface py-3 pl-gutter-md font-body text-base text-on-surface placeholder:text-text-secondary transition-colors duration-state-change focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary aria-[invalid=true]:border-2 aria-[invalid=true]:border-red-600 aria-[invalid=true]:focus:border-red-700 aria-[invalid=true]:focus:ring-red-700 lg:text-body-md';

/** The server says how long is left, which can be anything up to 15 minutes. */
function lockedMessage(retryAfter: string | null) {
  const minutes = Math.ceil(Number(retryAfter) / 60);
  return minutes > 0 ? `Too many attempts. Try again in ${minutes} ${minutes === 1 ? 'minute' : 'minutes'}.` : null;
}

export function SignInForm({ returnTo }: { returnTo: string }) {
  const [error, setError] = useState('');
  // Only a wrong email or password marks the fields red, not a lost connection or too many attempts.
  const [rejected, setRejected] = useState(false);
  const [busy, setBusy] = useState(false);
  const [visible, setVisible] = useState(false);
  const password = useRef<HTMLInputElement>(null);

  function clearError() {
    setError('');
    setRejected(false);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = new FormData(event.currentTarget);
    setBusy(true);
    clearError();
    try {
      const response = await fetch('/api/session/sign-in', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: form.get('email'), password: form.get('password') }),
      });
      if (response.ok) return window.location.replace(returnTo);
      const body = (await response.json().catch(() => null)) as { error?: { code?: string; message?: string } } | null;
      const locked = response.status === 429 ? lockedMessage(response.headers.get('Retry-After')) : null;
      setError(locked ?? body?.error?.message ?? 'Something went wrong. Please try again.');
      setRejected(body?.error?.code === 'INVALID_CREDENTIALS');
      password.current?.focus();
      password.current?.select();
    } catch {
      setError('Could not reach Reelwise. Check your connection and try again.');
    }
    setBusy(false);
  }

  return (
    // method="post" keeps the password out of the address bar if the page's script has not loaded yet.
    <form method="post" onSubmit={submit} onChange={clearError} className="flex flex-col gap-gutter-md">
      <div className="flex flex-col gap-gutter-md phone-landscape:flex-row">
        <div className="flex flex-1 flex-col gap-gutter-xs lg:gap-gutter-sm">
          <label htmlFor="email" className="font-label text-label-lg">
            Email
          </label>
          <input
            id="email"
            name="email"
            type="email"
            autoComplete="username"
            placeholder="you@studio.com"
            required
            maxLength={254}
            aria-invalid={rejected}
            aria-describedby={rejected ? 'sign-in-error' : undefined}
            className={`${field} pr-gutter-md`}
          />
        </div>
        <div className="flex flex-1 flex-col gap-gutter-xs lg:gap-gutter-sm">
          <label htmlFor="password" className="font-label text-label-lg">
            Password
          </label>
          <div className="relative flex items-center">
            <input
              ref={password}
              id="password"
              name="password"
              type={visible ? 'text' : 'password'}
              autoComplete="current-password"
              placeholder="Enter your password"
              required
              maxLength={128}
              aria-invalid={rejected}
              aria-describedby={error ? 'sign-in-error' : undefined}
              className={`${field} pr-20`}
            />
            <button
              type="button"
              aria-label={visible ? 'Hide password' : 'Show password'}
              onClick={() => setVisible(!visible)}
              className="absolute right-1.5 min-h-[40px] rounded-full px-3 font-label text-label-lg transition-colors duration-state-change hover:bg-surface-muted focus-visible:outline-primary lg:right-2 lg:min-h-[36px]"
            >
              {visible ? 'Hide' : 'Show'}
            </button>
          </div>
        </div>
      </div>
      {/* Always present, so screen readers announce the message when it appears. */}
      <p id="sign-in-error" role="alert" className="flex items-center gap-gutter-sm font-label text-label-lg text-red-700 empty:hidden">
        {error && (
          <>
            <CircleAlert size={18} className="shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </>
        )}
      </p>
      <button
        type="submit"
        disabled={busy}
        className="mt-gutter-xs min-h-[48px] w-full rounded-full bg-primary px-gutter-lg py-3 font-label text-label-lg text-on-primary transition-[transform,opacity] duration-state-change ease-state-change hover:opacity-90 focus-visible:outline-primary active:scale-95 disabled:opacity-60"
      >
        {busy ? 'Signing in…' : 'Sign in'}
      </button>
    </form>
  );
}
