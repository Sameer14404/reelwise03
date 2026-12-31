'use client';

import {
  CircleAlert, CircleCheck, Clock, Download, Ellipsis, FilePenLine, Globe, Hourglass, Pencil, Rows2, SquareArrowOutUpRight, Trash2,
  type LucideIcon,
} from 'lucide-react';
import Link from 'next/link';
import { useState, type MouseEvent } from 'react';
import { flushSync } from 'react-dom';
import { Handle, Modal, sheet } from '@/components/app/modal';
import { dialogBody, dialogCard, pill, Problem, RenameDialog, secondary, useChange, type NamedVideo } from '@/components/app/video-dialogs';
import type { ProjectStatus, Step } from '@/src/contracts/project';
import { clock, videoFile } from '@/src/contracts/video';

const STATUS: Record<ProjectStatus, { label: string; icon: LucideIcon }> = {
  creating: { label: 'Creating', icon: Hourglass },
  posting: { label: 'Posting', icon: Hourglass },
  attention: { label: 'Needs attention', icon: CircleAlert },
  scheduled: { label: 'Scheduled', icon: Clock },
  published: { label: 'Published', icon: Globe },
  ready: { label: 'Ready', icon: CircleCheck },
  draft: { label: 'Draft', icon: FilePenLine },
};

const menuItem =
  'flex min-h-[48px] w-full items-center gap-3 rounded-md px-2 text-left font-label text-label-lg transition-colors duration-state-change focus-visible:outline-primary sm:min-h-[40px] sm:gap-gutter-sm sm:px-gutter-md';

type Video = NamedVideo & { status: ProjectStatus; edited: string; /** The page to open. */ step: Step; file: { id: string; seconds: number } | null };

/** From the Stitch dashboard cards. The cover is a picture from the finished video. */
export function VideoCard({ video }: { video: Video }) {
  const [open, setOpen] = useState<'menu' | 'rename' | 'delete' | null>(null);
  const [spot, setSpot] = useState({ x: 0, y: 0 });
  const close = () => setOpen(null);
  const { label, icon: Icon } = STATUS[video.status];
  const draft = video.status === 'draft';
  const href = `/projects/${video.id}/${video.step}`;

  function openMenu(event: MouseEvent<HTMLButtonElement>) {
    const button = event.currentTarget.getBoundingClientRect();
    const [width, height] = [192, video.file ? 190 : 150];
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
        className={`relative flex aspect-[9/16] items-center justify-center overflow-hidden rounded-lg ${draft ? 'border border-outline bg-surface' : video.file ? 'bg-[#F5EFE3]' : 'bg-surface-dark'}`}
      >
        {video.file && (
          // eslint-disable-next-line @next/next/no-img-element -- private, and already the right size
          <img src={videoFile(video.id, video.file.id, 'poster.jpg')} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover" />
        )}
        {video.file && (
          <span className="absolute bottom-2 right-2 rounded-full bg-surface-dark px-2 py-0.5 font-mono text-[14px] tabular-nums text-on-primary sm:bottom-2.5 sm:right-2.5">
            <span className="sr-only">Length </span>
            {clock(video.file.seconds)}
          </span>
        )}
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
            {video.file && (
              <a href={`${videoFile(video.id, video.file.id, 'video.mp4')}?download`} download onClick={close} className={`${menuItem} hover:bg-surface-muted`}>
                <Download size={18} aria-hidden="true" />
                Download
              </a>
            )}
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

function DeleteDialog({ video, onClose }: { video: Video; onClose: () => void }) {
  const { busy, error, run } = useChange(video, () => {
    // The card is about to disappear, so move the keyboard somewhere that stays. Closing the dialog moves it too, so that must be finished first.
    flushSync(onClose);
    document.getElementById('page-title')?.focus();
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
            {video.status === 'scheduled' && ' It will not be posted.'}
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
