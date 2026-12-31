'use client';

import { ArrowLeft, Check, Pencil } from 'lucide-react';
import Link from 'next/link';
import { useState, type ReactNode } from 'react';
import type { Step } from '@/src/contracts/project';
import { RenameDialog, type NamedVideo } from './video-dialogs';

const STEPS = [
  { slug: 'idea', label: 'Idea' },
  { slug: 'storyboard', label: 'Storyboard' },
  { slug: 'video', label: 'Video' },
  { slug: 'publish', label: 'Publish' },
] as const;

/** From the Stitch "Idea" screens: the video's name, what the page wants to say about saving, and the four steps. */
export function ProjectHeader({ project, step, open = [], children }: { project: NamedVideo; step: Step; /** Later steps that can be opened too. */ open?: Step[]; children?: ReactNode }) {
  const [renaming, setRenaming] = useState(false);
  const now = STEPS.findIndex(({ slug }) => slug === step);
  const number = 'inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[14px]';
  return (
    <header className="flex flex-col gap-5 lg:gap-4">
      {/* On smaller screens the menu button of the app shell sits at the left of this row. */}
      <div className="flex min-h-[44px] items-center justify-between gap-2 max-lg:pl-[52px] lg:gap-4">
        <div className="flex min-w-0 items-center gap-3">
          <Link
            href="/dashboard"
            className="hidden min-h-[44px] shrink-0 items-center gap-1.5 rounded-full px-3 text-[15px] transition-colors duration-state-change hover:bg-surface-muted focus-visible:outline-primary lg:inline-flex"
          >
            <ArrowLeft size={18} aria-hidden="true" />
            All videos
          </Link>
          <span className="hidden text-outline-strong lg:inline" aria-hidden="true">
            /
          </span>
          <div className="flex min-w-0 items-center gap-1.5">
            <p title={project.title} className="truncate font-headline text-[15px] font-semibold lg:text-[18px]">
              {project.title}
            </p>
            <button
              type="button"
              onClick={() => setRenaming(true)}
              aria-label="Rename video"
              className="-ml-1.5 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-text-secondary transition-colors duration-state-change hover:bg-surface-muted hover:text-on-surface focus-visible:outline-primary lg:ml-0"
            >
              <Pencil size={18} aria-hidden="true" />
            </button>
          </div>
        </div>
        <div className="shrink-0">{children}</div>
      </div>

      <nav aria-label="Video creation steps">
        <ol className="flex items-center gap-2">
          {STEPS.map(({ slug, label }, i) => {
            const shape = `inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full text-[15px] ${i === now ? 'px-4' : 'max-sm:w-11 sm:px-4'}`;
            const text = <span className={i === now ? '' : 'max-sm:sr-only'}>{label}</span>;
            return (
              <li key={slug}>
                {i === now ? (
                  <span aria-current="step" className={`${shape} bg-primary text-on-primary`}>
                    <span className={`${number} bg-on-primary/20`}>{i + 1}</span>
                    {text}
                  </span>
                ) : i < now || open.includes(slug) ? (
                  <Link
                    href={`/projects/${project.id}/${slug}`}
                    className={`${shape} border border-outline-strong bg-surface-card transition-colors duration-state-change hover:bg-surface-muted focus-visible:outline-primary`}
                  >
                    <span className={`${number} sm:bg-outline`}>{i < now ? <Check size={16} aria-hidden="true" /> : i + 1}</span>
                    {text}
                  </Link>
                ) : (
                  <span aria-disabled="true" className={`${shape} cursor-not-allowed border border-outline/70 bg-surface-muted/60 text-text-secondary`}>
                    <span className={`${number} sm:bg-outline/70`}>{i + 1}</span>
                    {text}
                  </span>
                )}
              </li>
            );
          })}
        </ol>
      </nav>
      {renaming && <RenameDialog video={project} onClose={() => setRenaming(false)} />}
    </header>
  );
}
