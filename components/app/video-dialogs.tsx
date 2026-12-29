'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { Handle, Modal, sheet } from './modal';
import { send } from './request';

export type NamedVideo = { id: string; title: string; revision: number };

export const pill =
  'inline-flex min-h-[48px] items-center justify-center rounded-full px-gutter-lg py-2.5 font-label text-label-lg transition-colors duration-state-change disabled:opacity-60 max-sm:w-full';
export const secondary = `${pill} border border-outline-strong bg-surface-card hover:bg-surface-muted focus-visible:outline-primary`;
export const dialogCard = `${sheet} sm:m-auto sm:max-w-md sm:rounded-xl sm:border`;
export const dialogBody = 'flex flex-col gap-5 px-4 pb-6 pt-3 sm:gap-gutter-lg sm:p-gutter-xl';

/** Sends one change, then reloads the list. A failure stays in the dialog. */
export function useChange(video: NamedVideo, onDone: () => void) {
  const router = useRouter();
  const [state, setState] = useState<{ busy: boolean; error?: string }>({ busy: false });
  async function run(method: 'PATCH' | 'DELETE', body: object) {
    if (state.busy) return;
    setState({ busy: true });
    const result = await send(method, `/api/projects/${video.id}`, { expectedRevision: video.revision, ...body });
    // Also after a failure: another tab may have renamed or deleted it.
    router.refresh();
    if ('error' in result) return setState({ busy: false, error: result.error });
    onDone();
  }
  return { ...state, run };
}

export const Problem = ({ children }: { children?: string }) => (
  <p role="alert" className="text-label-lg text-red-700 empty:hidden">
    {children}
  </p>
);

export function RenameDialog({ video, onClose }: { video: NamedVideo; onClose: () => void }) {
  const { busy, error, run } = useChange(video, onClose);
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const title = String(new FormData(event.currentTarget).get('title')).trim();
    if (!title || title === video.title) return onClose();
    void run('PATCH', { title });
  }
  return (
    <Modal label="Rename video" onClose={onClose} className={dialogCard}>
      <form onSubmit={submit} className={dialogBody}>
        <Handle />
        <div className="flex flex-col gap-gutter-sm">
          <h2 className="font-headline text-headline-md">Rename video</h2>
          <input
            name="title"
            aria-label="Video name"
            defaultValue={video.title}
            maxLength={100}
            autoFocus
            onFocus={(event) => event.target.select()}
            className="min-h-[48px] w-full rounded-md border border-[#8A857B] bg-surface px-gutter-md py-3 text-base focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
          />
        </div>
        <Problem>{error}</Problem>
        <div className="flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end sm:gap-gutter-sm">
          <button type="button" onClick={onClose} className={secondary}>
            Cancel
          </button>
          <button type="submit" disabled={busy} className={`${pill} bg-primary text-on-primary hover:opacity-90 focus-visible:outline-primary`}>
            {busy ? 'Saving…' : 'Save'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
