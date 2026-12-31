'use client';

import { Check, LoaderCircle } from 'lucide-react';
import { smallButton } from '@/components/app/save-status';
import type { VideoState } from '@/src/contracts/video';

const STAGES = [
  { stage: 'prepare', label: 'Preparing scenes', detail: 'Getting everything ready' },
  { stage: 'narration', label: 'Creating narration', detail: 'Recording the voice' },
  { stage: 'timing', label: 'Timing visuals and captions', detail: 'Matching each picture to the voice' },
  { stage: 'render', label: 'Rendering video', detail: 'Drawing every frame' },
  { stage: 'check', label: 'Checking the video', detail: 'Making sure picture and sound are right' },
] as const;

/** From the Stitch screen "Video creating". */
export function Making({ job, hasOld, problem, cancelling, onCancel }: { job: NonNullable<VideoState['job']>; hasOld: boolean; problem?: string; cancelling: boolean; onCancel: () => void }) {
  const now = STAGES.findIndex((s) => s.stage === job.stage);
  const disc = 'relative z-10 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full';
  const detail = job.scene ? `Scene ${job.scene.now} of ${job.scene.of}` : job.percent ? `${job.percent}% done` : STAGES[now]!.detail;
  return (
    <>
      <div className="flex flex-col gap-1">
        <h1 className="text-balance font-display text-display-lg-mobile lg:text-display-lg">{hasOld ? 'Making a new version' : 'Making your video'}</h1>
        <p className="text-body-md text-text-secondary">
          This takes a few minutes. You can close this page and come back.{hasOld && ' Your current video stays safe until the new one is ready.'}
        </p>
      </div>
      <div className="grid items-start gap-6 md:grid-cols-[276px_minmax(0,1fr)]">
        <div aria-hidden="true" className="hidden rounded-xl border border-outline bg-surface-card p-3 shadow-[0_12px_32px_-8px_rgba(11,11,11,0.08)] md:block">
          <div className="aspect-[9/16] overflow-hidden rounded-lg border border-dashed border-outline-strong">
            <svg viewBox="0 0 252 448" className="block h-full w-full" fill="none" stroke="#0E7C74" strokeWidth="2">
              <rect width="252" height="448" fill="#F5EFE3" stroke="none" />
              <circle cx="126" cy="212" r="68" strokeOpacity="0.28" strokeWidth="2.5" strokeDasharray="8 6" />
              {[[126, 144], [194, 212], [126, 280], [58, 212]].map(([x, y]) => (
                <circle key={`${x}-${y}`} cx={x} cy={y} r="16" fill="#F5EFE3" strokeOpacity="0.32" />
              ))}
              <path d="M126 186c12 16 18 25 18 34a18 18 0 0 1-36 0c0-9 6-18 18-34z" strokeOpacity="0.32" />
              <rect x="45" y="364" width="162" height="10" rx="5" fill="#0E7C74" fillOpacity="0.14" stroke="none" />
            </svg>
          </div>
        </div>
        <div className="flex flex-col items-start gap-5">
          <section
            aria-label="Video creation stages"
            className="w-full rounded-xl border border-outline bg-surface-card p-5 text-on-surface-card shadow-[0_12px_32px_-8px_rgba(11,11,11,0.08)] sm:p-6"
          >
            <p role="status" className="sr-only">
              {STAGES[now]!.label}
            </p>
            <ol className="relative flex flex-col gap-5 before:absolute before:bottom-5 before:left-4 before:top-5 before:w-px before:bg-outline-strong">
              {STAGES.map(({ stage, label }, i) => (
                <li key={stage} aria-current={i === now ? 'step' : undefined} className={`relative flex min-h-[36px] gap-4 text-[15px] ${i === now ? 'items-start' : 'items-center'}`}>
                  <span className={`${disc} ${i === now ? 'bg-primary text-on-primary' : `border border-outline-strong ${i < now ? 'bg-surface-muted' : 'bg-surface'}`}`}>
                    {i < now ? (
                      <Check size={18} aria-hidden="true" />
                    ) : i === now ? (
                      <LoaderCircle size={18} aria-hidden="true" className="motion-safe:animate-spin" />
                    ) : (
                      <span className="h-2 w-2 rounded-full bg-outline-strong" />
                    )}
                  </span>
                  {i === now ? (
                    <div className="flex min-w-0 flex-1 flex-col gap-0.5 pt-0.5">
                      <span className="font-semibold">{label}</span>
                      <span className="text-[14px] tabular-nums text-text-secondary">{detail}</span>
                      {job.percent !== null && (
                        <progress aria-label="Rendering" max={100} value={job.percent} className="mt-1.5 h-1.5 w-full max-w-sm overflow-hidden rounded-full [&::-moz-progress-bar]:bg-primary [&::-webkit-progress-bar]:bg-outline [&::-webkit-progress-value]:bg-primary" />
                      )}
                    </div>
                  ) : (
                    <span className={i > now ? 'text-text-secondary' : ''}>
                      {label}
                      {i < now && <span className="sr-only">, done</span>}
                    </span>
                  )}
                </li>
              ))}
            </ol>
          </section>
          <p role="alert" className="text-[14px] text-red-700 empty:hidden">
            {problem}
          </p>
          <button type="button" onClick={onCancel} disabled={cancelling} className={`${smallButton} px-5 font-normal`}>
            Cancel
          </button>
        </div>
      </div>
    </>
  );
}
