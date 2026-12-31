'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { ProjectHeader } from '@/components/app/project-header';
import { send } from '@/components/app/request';
import { smallButton } from '@/components/app/save-status';
import { useRefreshOnBack } from '@/components/app/use-refresh-on-back';
import type { NamedVideo } from '@/components/app/video-dialogs';
import type { Step } from '@/src/contracts/project';
import type { VideoState } from '@/src/contracts/video';
import { newest, remember } from './latest-video';
import { Making } from './making';
import { VideoReview } from './video-review';

const POLL_MS = 2000;

/** Shows the video being made, the finished video, or how to get one. */
export function VideoScreen({ project, open, initial }: { project: NamedVideo; /** The steps with something in them. */ open: Step[]; initial: VideoState }) {
  const router = useRouter();
  const url = `/api/projects/${project.id}/video`;
  const [state, show] = useState(() => newest(project.id, initial));
  const setState = useCallback((next: VideoState) => show(remember(project.id, next)), [project.id]);
  // The page was opened again, or refreshed after a rename.
  const [seen, setSeen] = useState(initial);
  if (seen !== initial) {
    setSeen(initial);
    show(newest(project.id, initial));
  }
  useRefreshOnBack(url, initial.asOf);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string>();
  const [gone, setGone] = useState(false);
  const { video, job, failed, storyboard } = state;

  const working = job !== null;
  useEffect(() => {
    if (!working || gone) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    const check = async () => {
      const result = await send<VideoState>('GET', url, undefined);
      if (stopped) return;
      if ('error' in result && result.code === 'NOT_FOUND') return setGone(true);
      // Without an answer the work still goes on, so this keeps asking.
      setProblem('error' in result ? result.error : undefined);
      if ('data' in result) setState(result.data);
      timer = setTimeout(check, POLL_MS);
    };
    timer = setTimeout(check, POLL_MS);
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [working, gone, url, setState]);

  async function act(method: 'POST' | 'PATCH', path: string, body: object): Promise<VideoState | null> {
    setBusy(true);
    setProblem(undefined);
    const result = await send<VideoState>(method, url + path, body);
    setBusy(false);
    if ('error' in result) return result.code === 'NOT_FOUND' ? setGone(true) : setProblem(result.error), null;
    setState(result.data);
    return result.data;
  }
  async function make() {
    await act('POST', '', {});
    window.scrollTo({ top: 0, behavior: 'instant' });
  }
  async function cancel() {
    const next = await act('POST', '/cancel', {});
    if (next && !next.job && !next.video) router.push(`/projects/${project.id}/storyboard`);
  }

  if (gone) {
    return (
      <main className="mx-auto flex max-w-5xl flex-col items-start gap-5 px-4 pb-16 pt-6 lg:pt-page-margin">
        <div role="alert" className="flex flex-col gap-2">
          <h1 className="text-balance font-display text-display-lg-mobile lg:text-display-lg">This video was deleted</h1>
          <p className="text-body-md text-text-secondary">It was deleted in another tab or on another device, so it can no longer be opened or changed.</p>
        </div>
        <Link href="/dashboard" className={`${smallButton} inline-flex items-center`}>
          Back to your videos
        </Link>
      </main>
    );
  }
  if (video && !job) {
    return <VideoReview key={video.id} project={project} open={open} video={video} storyboard={storyboard} failed={failed} problem={problem} busy={busy} setState={setState} onGone={() => setGone(true)} act={act} onMake={() => void make()} />;
  }
  return (
    <main className="max-w-none px-4 pb-16 pt-4 lg:pl-5 lg:pr-page-margin lg:pt-6">
      <div className="mx-auto flex max-w-5xl flex-col gap-5">
        <ProjectHeader project={project} step="video" open={open} />
        {job ? (
          <Making job={job} hasOld={video !== null} problem={problem} cancelling={busy} onCancel={() => void cancel()} />
        ) : (
          <>
            <div className="flex flex-col gap-2">
              <h1 className="text-balance font-display text-display-lg-mobile lg:text-display-lg">{failed ? 'That did not work' : 'No video yet'}</h1>
              <p role={failed ? 'alert' : undefined} className="max-w-prose text-body-md text-text-secondary">
                {failed ?? (storyboard === 'approved' ? 'Your storyboard is approved. We record the voice, match the pictures to it and make the video.' : 'Approve your storyboard first. The video is made from it.')}
              </p>
              {failed && storyboard === 'unapproved' && <p className="text-body-md text-text-secondary">Your storyboard changed since. Approve it again to make the video.</p>}
            </div>
            <p role="alert" className="text-body-md text-red-700 empty:hidden">
              {problem}
            </p>
            <div className="flex flex-wrap gap-2.5">
              {storyboard !== 'unapproved' && (
                <button
                  type="button"
                  onClick={() => void make()}
                  disabled={busy}
                  className="min-h-[44px] rounded-full border border-primary bg-primary px-5 text-label-lg text-on-primary transition-opacity duration-state-change hover:opacity-90 focus-visible:outline-primary disabled:opacity-50"
                >
                  {failed ? 'Try again' : 'Make video'}
                </button>
              )}
              <Link href={`/projects/${project.id}/storyboard`} className={`${smallButton} inline-flex items-center`}>
                Open storyboard
              </Link>
            </div>
          </>
        )}
      </div>
    </main>
  );
}
