'use client';

import {
  CircleAlert, CircleCheck, Clock, Ellipsis, FilePenLine, Globe, Hourglass, Pencil, Rows2, SquareArrowOutUpRight, Trash2,
  type LucideIcon,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent, type MouseEvent } from 'react';
import { Handle, Modal, sheet } from '@/components/app/modal';
import { send } from '@/components/app/request';
import type { ProjectStatus } from '@/src/contracts/project';

const STATUS: Record<ProjectStatus, { label: string; icon: LucideIcon }> = {
  creating: { label: 'Creating', icon: Hourglass },
  attention: { label: 'Needs attention', icon: CircleAlert },
  scheduled: { label: 'Scheduled', icon: Clock },
  published: { label: 'Published', icon: Globe },
  ready: { label: 'Ready', icon: CircleCheck },
  draft: { label: 'Draft', icon: FilePenLine },
};

const menuItem =
  'flex min-h-[48px] w-full items-center gap-3 rounded-md px-2 text-left font-label text-label-lg transition-colors duration-state-change focus-visible:outline-primary sm:min-h-[40px] sm:gap-gutter-sm sm:px-gutter-md';
const pill =
  'inline-flex min-h-[48px] items-center justify-center rounded-full px-gutter-lg py-2.5 font-label text-label-lg transition-colors duration-state-change disabled:opacity-60 max-sm:w-full';
const secondary = `${pill} border border-outline-strong bg-surface-card hover:bg-surface-muted focus-visible:outline-primary`;
const dialogCard = `${sheet} sm:m-auto sm:max-w-md sm:rounded-xl sm:border`;
const dialogBody = 'flex flex-col gap-5 px-4 pb-6 pt-3 sm:gap-gutter-lg sm:p-gutter-xl';

type Video = { id: string; title: string; revision: number; status: ProjectStatus; edited: string };

/** From the Stitch dashboard cards. Covers, lengths and progress arrive with real videos in Part 5. */
export function VideoCard({ video }: { video: Video }) {
  const [open, setOpen] = useState<'menu' | 'rename' | 'delete' | null>(null);
  const [spot, setSpot] = useState({ x: 0, y: 0 });
  const close = () => setOpen(null);
  const { label, icon: Icon } = STATUS[video.status];
  const draft = video.status === 'draft';
  const href = `/projects/${video.id}/idea`;

  function openMenu(event: MouseEvent<HTMLButtonElement>) {
    const button = event.currentTarget.getBoundingClientRect();
    const [width, height] = [192, 150];
    const below = button.bottom + 4;
    setSpot({
      x: Math.max(8, button.right - width),
      y: below + height > window.innerHeight ? Math.max(8, button.top - height - 4) : below,
    });
    setOpen('menu');
  }

  return (
    <article className="relative flex h-full flex-col rounded-xl border border-outline bg-surface-card p-2.5 text-on-surface-card shadow-[0_12px_32px_-8px_rgba(11,11,11,0.08)] sm:p-3.5">
      <div
        className={`relative flex aspect-[9/16] items-center justify-center overflow-hidden rounded-lg ${draft ? 'border border-outline bg-surface' : 'bg-surface-dark'}`}
      >
        <span
          className={`absolute left-2 top-2 inline-flex items-center gap-1.5 rounded-full px-2 py-1 text-[14px] leading-tight sm:left-2.5 sm:top-2.5 sm:px-2.5 ${
            draft ? 'border border-outline bg-surface-chip' : video.status === 'attention' ? 'bg-red-700 text-on-primary' : 'bg-surface-card'
          }`}
        >
          <Icon size={16} aria-hidden="true" />
          {label}
        </span>
        {draft && (
          <span className="flex h-14 w-14 items-center justify-center rounded-xl border border-outline bg-surface-card text-text-secondary">
            <Rows2 size={28} aria-hidden="true" />
          </span>
        )}
      </div>
      <div className="mt-3 flex items-start justify-between gap-1 sm:gap-2">
        <div className="flex min-w-0 flex-col gap-1">
          <h2 className="line-clamp-2 break-words font-headline text-[15px] font-semibold leading-snug sm:text-title-lg sm:leading-snug">
            {/* Stretched over the whole card. */}
            <Link href={href} className="after:absolute after:inset-0 after:rounded-xl focus-visible:outline-none focus-visible:after:outline focus-visible:after:outline-2 focus-visible:after:outline-primary">
              {video.title}
            </Link>
          </h2>
          <p className="text-[14px] leading-snug text-text-secondary">{video.edited}</p>
        </div>
        <button
          type="button"
          onClick={openMenu}
          aria-haspopup="dialog"
          aria-label={`Options for ${video.title}`}
          className="relative z-10 -mr-1.5 -mt-1.5 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition-colors duration-state-change hover:bg-surface-muted focus-visible:outline-primary"
        >
          <Ellipsis size={20} aria-hidden="true" />
        </button>
      </div>

      {open === 'menu' && (
        <Modal
          label={`Options for ${video.title}`}
          onClose={close}
          style={{ '--x': `${spot.x}px`, '--y': `${spot.y}px` } as React.CSSProperties}
          className={`${sheet} sm:left-[var(--x)] sm:top-[var(--y)] sm:mt-0 sm:w-48 sm:rounded-lg sm:border sm:backdrop:bg-transparent`}
        >
          <div className="flex flex-col gap-0.5 px-4 pb-6 pt-3 sm:p-gutter-sm">
            <Handle />
            <p className="line-clamp-2 break-words border-b border-outline px-2 pb-3 pt-2 font-headline text-title-lg sm:hidden">{video.title}</p>
            <Link href={href} className={`${menuItem} hover:bg-surface-muted`}>
              <SquareArrowOutUpRight size={18} aria-hidden="true" />
              Open
            </Link>
            <button type="button" onClick={() => setOpen('rename')} className={`${menuItem} hover:bg-surface-muted`}>
              <Pencil size={18} aria-hidden="true" />
              Rename
            </button>
            <div role="separator" className="my-1 border-t border-outline" />
            <button type="button" onClick={() => setOpen('delete')} className={`${menuItem} text-red-700 hover:bg-red-50`}>
              <Trash2 size={18} aria-hidden="true" />
              Delete
            </button>
          </div>
        </Modal>
      )}
      {open === 'rename' && <RenameDialog video={video} onClose={close} />}
      {open === 'delete' && <DeleteDialog video={video} onClose={close} />}
    </article>
  );
}

/** Sends one change, then reloads the list. A failure stays in the dialog. */
function useChange(video: Video, onDone: () => void) {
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

const Problem = ({ children }: { children?: string }) => (
  <p role="alert" className="text-label-lg text-red-700 empty:hidden">
    {children}
  </p>
);

function RenameDialog({ video, onClose }: { video: Video; onClose: () => void }) {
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

function DeleteDialog({ video, onClose }: { video: Video; onClose: () => void }) {
  const { busy, error, run } = useChange(video, () => {
    onClose();
    // The card is about to disappear, so move the keyboard somewhere that stays, once the dialog has closed.
    requestAnimationFrame(() => document.getElementById('page-title')?.focus());
  });
  return (
    <Modal label="Delete this video?" onClose={onClose} className={dialogCard}>
      <div className={dialogBody}>
        <Handle />
        <div className="flex flex-col gap-gutter-sm">
          <h2 className="text-balance font-headline text-headline-md">Delete this video?</h2>
          <p className="text-pretty break-words text-body-md text-text-secondary">
            “{video.title}” and its script will be removed from Reelwise.
            {video.status === 'published' && ' The post on Instagram will stay online.'}
          </p>
        </div>
        <Problem>{error}</Problem>
        <div className="flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end sm:gap-gutter-sm">
          {/* First in the page, so it has the focus when the dialog opens. */}
          <button type="button" onClick={onClose} className={secondary}>
            Keep video
          </button>
          <button
            type="button"
            onClick={() => run('DELETE', { confirm: true })}
            disabled={busy}
            className={`${pill} bg-red-700 text-on-primary hover:bg-red-800 focus-visible:outline-red-700`}
          >
            {busy ? 'Deleting…' : 'Delete video'}
          </button>
        </div>
      </div>
    </Modal>
  );
}
