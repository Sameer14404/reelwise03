'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { ProjectHeader } from '@/components/app/project-header';
import { send } from '@/components/app/request';
import { smallButton } from '@/components/app/save-status';
import type { NamedVideo } from '@/components/app/video-dialogs';
import type { StoryboardState } from '@/src/contracts/storyboard';
import { Creating } from './creating';
import { Review } from './review';

const POLL_MS = 1500;
/** By project: when the server read the storyboard that this page was last opened with. */
const opened = new Map<string, number>();

/** Shows the AI at work, the storyboard, or how to get one. */
export function StoryboardScreen({ project, initial }: { project: NamedVideo; initial: StoryboardState }) {
  const router = useRouter();
  const url = `/api/projects/${project.id}/storyboard`;
  const [state, setState] = useState(initial);
  // The page was opened again, or refreshed after a rename.
  const [seen, setSeen] = useState(initial);
  if (seen !== initial) {
    setSeen(initial);
    setState(initial);
  }
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string>();
  const { board, job, failed } = state;

  // The browser's Back button shows the page as it was first loaded, so ask for the latest version.
  const loadedAt = initial.board?.asOf;
  useEffect(() => {
    if (loadedAt === undefined) return;
    if (opened.get(project.id) === loadedAt) router.refresh();
    opened.set(project.id, loadedAt);
  }, [loadedAt, project.id, router]);

  const working = job !== null;
  useEffect(() => {
    if (!working) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    const check = async () => {
      const result = await send<StoryboardState>('GET', url, undefined);
      if (stopped) return;
      // Without an answer the AI still goes on, so this keeps asking.
      setProblem('error' in result ? result.error : undefined);
      if ('data' in result) setState(result.data);
      timer = setTimeout(check, POLL_MS);
    };
    timer = setTimeout(check, POLL_MS);
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [working, url]);

  async function start(replace: boolean) {
    setBusy(true);
    setProblem(undefined);
    const result = await send<StoryboardState>('POST', url, { replace });
    setBusy(false);
    if ('error' in result) return setProblem(result.error);
    setState(result.data);
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  async function cancel() {
    setBusy(true);
    setProblem(undefined);
    const result = await send<StoryboardState>('POST', `${url}/cancel`, {});
    setBusy(false);
    if ('error' in result) return setProblem(result.error);
    setState(result.data);
    if (!result.data.board && !result.data.job) router.push(`/projects/${project.id}/idea`);
  }

  if (board && !job) {
    return <Review project={project} board={board} rewriteProblem={problem ?? failed ?? undefined} rewriting={busy} onRewrite={() => void start(true)} />;
  }
  return (
    <main className="max-w-none px-4 pb-16 pt-4 lg:pl-5 lg:pr-page-margin lg:pt-6">
      <div className="mx-auto flex max-w-4xl flex-col gap-5 lg:gap-6">
        <ProjectHeader project={project} step="storyboard" />
        {job ? (
          <Creating stage={job.stage} problem={problem} cancelling={busy} onCancel={() => void cancel()} />
        ) : (
          <>
            <div className="flex flex-col gap-2">
              <h1 className="text-balance font-display text-display-lg-mobile lg:text-display-lg">{failed ? 'That did not work' : 'No storyboard yet'}</h1>
              <p role={failed ? 'alert' : undefined} className="text-body-md text-text-secondary">
                {failed ?? 'We write the script and plan the scenes from your idea. You can change everything afterwards.'}
              </p>
            </div>
            <p role="alert" className="text-body-md text-red-700 empty:hidden">
              {problem}
            </p>
            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={() => void start(false)}
                disabled={busy}
                className="min-h-[44px] rounded-full border border-primary bg-primary px-5 text-label-lg text-on-primary transition-opacity duration-state-change hover:opacity-90 focus-visible:outline-primary disabled:opacity-50"
              >
                {failed ? 'Try again' : 'Create storyboard'}
              </button>
              <Link href={`/projects/${project.id}/idea`} className={`${smallButton} inline-flex items-center`}>
                Back to your idea
              </Link>
            </div>
          </>
        )}
      </div>
    </main>
  );
}
