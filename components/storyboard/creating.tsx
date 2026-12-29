'use client';

import { CircleCheck, Clock, FilePenLine, LayoutList, Lightbulb } from 'lucide-react';
import type { Stage } from '@/src/contracts/storyboard';
import { smallButton } from '@/components/app/save-status';

const STAGES = [
  { stage: 'idea', label: 'Reading your idea', Icon: Lightbulb },
  { stage: 'script', label: 'Writing the script', Icon: FilePenLine },
  { stage: 'scenes', label: 'Planning the scenes', Icon: LayoutList },
] as const;

/** From the Stitch screen "Storyboard creating". */
export function Creating({ stage, problem, cancelling, onCancel }: { stage: Stage; problem?: string; cancelling: boolean; onCancel: () => void }) {
  const now = STAGES.findIndex((s) => s.stage === stage);
  const disc = 'inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full';
  return (
    <>
      <div className="flex flex-col gap-2">
        <h1 className="text-balance font-display text-display-lg-mobile lg:text-display-lg">Creating your storyboard</h1>
        <p className="text-body-md text-text-secondary">This usually takes under a minute. You can leave this page and come back.</p>
      </div>

      <section
        aria-label="Storyboard creation progress"
        className="rounded-xl border border-outline bg-surface-card p-4 text-on-surface-card shadow-[0_12px_32px_-8px_rgba(11,11,11,0.08)] sm:p-5"
      >
        <p role="status" className="sr-only">
          {STAGES[now]!.label}
        </p>
        <ol className="flex flex-col gap-3">
          {STAGES.map(({ stage: key, label, Icon }, i) => (
            <li
              key={key}
              aria-current={i === now ? 'step' : undefined}
              className={`flex min-h-[44px] items-center gap-3 text-[15px] ${i === now ? 'rounded-lg border border-primary/25 bg-surface-muted px-3 py-2 font-semibold' : `px-2 ${i > now ? 'text-text-secondary' : ''}`}`}
            >
              <span className={`${disc} ${i === now ? 'bg-primary text-on-primary motion-safe:animate-pulse' : i < now ? 'bg-surface-muted' : 'border border-outline bg-surface'}`}>
                {i < now ? <CircleCheck size={18} aria-hidden="true" /> : i === now ? <Icon size={18} aria-hidden="true" /> : <Clock size={18} aria-hidden="true" />}
              </span>
              {label}
              {i < now && <span className="sr-only">, done</span>}
            </li>
          ))}
        </ol>
      </section>
      <p role="alert" className="text-[14px] text-red-700 empty:hidden">
        {problem}
      </p>

      <div className="flex flex-col gap-4 motion-safe:animate-pulse" aria-hidden="true">
        {['opacity-100', 'opacity-80', 'opacity-60'].map((opacity) => (
          <div key={opacity} className={`flex items-start gap-3.5 rounded-xl border border-outline bg-surface-card/80 p-4 sm:gap-5 sm:p-5 ${opacity}`}>
            <div className="aspect-[9/16] w-[76px] shrink-0 rounded-lg border border-outline bg-surface-muted sm:w-[120px]" />
            <div className="flex min-w-0 flex-1 flex-col gap-3 pt-1">
              <div className="h-4 w-1/3 rounded-full bg-surface-muted" />
              <div className="h-6 w-2/3 rounded-full bg-surface-muted" />
              <div className="h-20 w-full rounded-lg bg-surface-muted/70" />
              <div className="h-4 w-1/2 rounded-full bg-surface-muted max-sm:hidden" />
            </div>
          </div>
        ))}
      </div>

      <div>
        <button type="button" onClick={onCancel} disabled={cancelling} className={`${smallButton} px-5`}>
          Cancel
        </button>
      </div>
    </>
  );
}
