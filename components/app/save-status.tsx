import { CircleAlert, CircleCheck, LoaderCircle } from 'lucide-react';

export type SaveKind = 'saved' | 'saving' | 'invalid' | 'failed' | 'conflict';

export function SaveStatus({ kind }: { kind: SaveKind }) {
  const [Icon, text] = kind === 'saved' ? ([CircleCheck, 'Saved'] as const) : kind === 'saving' ? ([LoaderCircle, 'Saving…'] as const) : ([CircleAlert, 'Not saved'] as const);
  const bad = kind !== 'saved' && kind !== 'saving';
  return (
    <p className={`flex items-center gap-1.5 text-[14px] ${bad ? 'text-red-700' : 'text-text-secondary'}`}>
      <Icon size={16} aria-hidden="true" className={bad ? '' : `text-on-surface ${kind === 'saving' ? 'motion-safe:animate-spin' : ''}`} />
      {text}
    </p>
  );
}

export const smallButton =
  'min-h-[44px] rounded-full border border-outline-strong bg-surface-card px-4 text-label-lg transition-colors duration-state-change hover:bg-surface-muted focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-50';
export const messageBox = 'flex flex-col gap-3 rounded-lg border bg-surface-card px-4 py-3 text-body-md';

/** Says why something is not saved, and what to do about it. */
export function SaveFailed({ failed, onRetry }: { failed: { message: string; code?: string } | null; onRetry: () => void }) {
  const message =
    failed?.code === 'UNAUTHENTICATED'
      ? 'You have been signed out. Sign in again in a new tab, then come back and try again.'
      : failed?.code === 'NOT_FOUND'
        ? 'This video was deleted, so changes can no longer be saved.'
        : failed && `Your last change is not saved. ${failed.message}`;
  return (
    <div role="alert" className="empty:hidden">
      {failed && (
        <div className={`${messageBox} border-red-700 sm:flex-row sm:items-center sm:justify-between`}>
          <p>{message}</p>
          {failed.code !== 'NOT_FOUND' && (
            <div className="flex shrink-0 flex-wrap gap-2">
              {failed.code === 'UNAUTHENTICATED' && (
                <a href="/sign-in" target="_blank" className={`${smallButton} inline-flex items-center`}>
                  Sign in
                </a>
              )}
              <button type="button" onClick={onRetry} className={smallButton}>
                Try again
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
