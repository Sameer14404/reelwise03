import { Clapperboard, Plus } from 'lucide-react';
import { CreateVideo } from '@/components/app/create-video';

const EXAMPLE = 'How do solar panels work?';
const frame = 'absolute h-28 w-16 rounded-md border border-outline bg-surface-muted sm:h-32 sm:w-20';

/** From the Stitch screens "Dashboard empty". */
export function EmptyLibrary() {
  return (
    <section
      aria-label="No videos yet"
      className="mx-auto flex w-full max-w-2xl flex-col items-center gap-5 rounded-xl border border-outline bg-surface-card p-6 text-center text-on-surface-card shadow-[0_12px_32px_-8px_rgba(11,11,11,0.08)] sm:gap-gutter-lg sm:p-section-md"
    >
      <div className="relative flex h-32 w-32 items-center justify-center sm:h-36 sm:w-36" aria-hidden="true">
        <div className={`${frame} -translate-x-4 -rotate-12 sm:-translate-x-5`} />
        <div className={`${frame} translate-x-4 rotate-12 sm:translate-x-5`} />
        <div className="relative flex h-28 w-16 items-center justify-center rounded-md border border-outline-strong bg-surface text-text-secondary shadow-sm sm:h-32 sm:w-20">
          <Clapperboard size={24} />
        </div>
      </div>
      <div className="flex max-w-md flex-col gap-gutter-sm">
        <h2 className="text-balance font-headline text-headline-md sm:text-headline-lg">Make your first video</h2>
        <p className="text-pretty text-body-md text-text-secondary">Start with a topic you know. You approve the script before anything is made.</p>
      </div>
      <div>
        <CreateVideo
          title={EXAMPLE}
          className="rounded-full border border-outline bg-surface-chip px-gutter-md py-2 font-label text-label-lg transition-colors duration-state-change hover:bg-outline focus-visible:outline-primary"
        >
          Try: {EXAMPLE}
        </CreateVideo>
      </div>
      <div className="w-full sm:w-auto">
        <CreateVideo className="inline-flex min-h-[48px] w-full items-center justify-center gap-gutter-sm rounded-full bg-accent px-gutter-xl py-3 font-label text-label-lg text-on-accent transition-transform duration-state-change ease-state-change hover:brightness-95 focus-visible:outline-primary active:scale-95">
          <Plus size={18} aria-hidden="true" />
          Create video
        </CreateVideo>
      </div>
    </section>
  );
}
