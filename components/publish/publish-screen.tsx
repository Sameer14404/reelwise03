'use client';

import { Download, Play, X } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Modal } from '@/components/app/modal';
import { ProjectHeader } from '@/components/app/project-header';
import { send } from '@/components/app/request';
import { messageBox, SaveFailed, SaveStatus, smallButton } from '@/components/app/save-status';
import { useRefreshOnBack } from '@/components/app/use-refresh-on-back';
import type { NamedVideo } from '@/components/app/video-dialogs';
import { AccountDialog } from '@/components/instagram/account';
import { ConnectCard, ConnectNews } from '@/components/instagram/connect';
import { Player } from '@/components/video/player';
import type { Outcome, PublishState, Schedule } from '@/src/contracts/publish';
import { spokenLength, videoFile } from '@/src/contracts/video';
import { CARD, outlined, PostHeading, PostStatus } from './post-status';
import { COLUMNS, PublishForm } from './publish-form';
import { UnsavedEdit } from './unsaved-edit';
import { useCaption } from './use-caption';

const newer = (a: PublishState, b: PublishState) => (b.asOf > a.asOf ? b : a);

/** Connects Instagram, posts or schedules the approved video, and shows what became of it. */
export function PublishScreen({ project, initial, outcome }: { project: NamedVideo; initial: PublishState; outcome?: Outcome }) {
  const router = useRouter();
  const url = `/api/projects/${project.id}/publish`;
  const [state, show] = useState(initial);
  const [seen, setSeen] = useState(initial);
  if (seen !== initial) {
    setSeen(initial);
    show(newer(state, initial));
  }
  useRefreshOnBack(url, initial.asOf);
  const caption = useCaption(`${url}/caption`, initial.caption);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string>();
  const [gone, setGone] = useState(false);
  const [news, setNews] = useState(outcome);
  const [choosing, setChoosing] = useState(outcome === 'choose');
  /** The scheduled post that is being changed, and its new caption. */
  const [edit, setEdit] = useState<{ id: string; revision: number; caption: string }>();
  const { video, connection, post, earlier } = state;

  const load = useCallback(async () => {
    const result = await send<PublishState>('GET', url, undefined);
    if ('data' in result) show((now) => newer(now, result.data));
    else if (result.code === 'NOT_FOUND') setGone(true);
    return 'data' in result ? result.data : null;
  }, [url]);
  const { reread } = caption;
  useEffect(() => {
    void load().then((latest) => latest && reread(latest.caption));
  }, [load, reread]);

  // Fast while it is being posted; now and then while it waits for its time.
  const every = !post || gone ? 0 : ['sending', 'preparing', 'posting'].includes(post.state) ? 2000 : post.state === 'scheduled' ? 15_000 : 0;
  useEffect(() => {
    if (!every) return;
    let timer: ReturnType<typeof setTimeout>;
    let stopped = false;
    const again = async () => {
      if (!document.hidden) await load();
      if (!stopped) timer = setTimeout(again, every);
    };
    timer = setTimeout(again, every);
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [every, load]);

  async function act(method: 'POST' | 'PATCH' | 'DELETE', path: string, body: object) {
    setBusy(true);
    setNews(undefined);
    setProblem(undefined);
    const result = await send<PublishState>(method, url + path, body);
    setBusy(false);
    if ('data' in result) {
      show((now) => newer(now, result.data));
      setEdit(undefined);
      // Back to the form: it goes on with the caption of the post, which may have been changed there.
      if (post && !result.data.post) caption.type(post.caption);
      window.scrollTo({ top: 0, behavior: 'instant' });
      return;
    }
    if (result.code === 'NOT_FOUND') return setGone(true);
    setProblem(result.error);
    // Something else happened meanwhile, so show how it stands now.
    if (result.code && ['REVISION_CONFLICT', 'DESTINATION_CHANGED', 'RECONNECT_REQUIRED', 'VIDEO_NOT_APPROVED', 'ALREADY_PUBLISHED'].includes(result.code)) await load();
  }

  if (gone) {
    return (
      <main className="mx-auto flex max-w-5xl flex-col items-start gap-5 px-4 pb-16 pt-6 lg:pt-page-margin">
        <div role="alert" className="flex flex-col gap-2">
          <h1 className="text-balance font-display text-display-lg-mobile lg:text-display-lg">This video was deleted</h1>
          <p className="text-body-md text-text-secondary">It was deleted in another tab or on another device. A video that is on Instagram already stays there.</p>
        </div>
        <Link href="/dashboard" className={`${smallButton} inline-flex items-center`}>
          Back to your videos
        </Link>
      </main>
    );
  }

  // While saving, the post may be ahead of the edit for a moment.
  const editing = edit !== undefined && post?.state === 'scheduled' && post.id === edit.id && (busy || post.revision === edit.revision);
  /** The post was sent, cancelled or changed while the person was still editing it. */
  const overtaken = edit !== undefined && !editing && !busy;
  const shown = post?.video ?? video;
  const download = shown ? `${videoFile(project.id, shown.id, 'video.mp4')}?download` : '';
  const left = shown && <Preview key={shown.id} projectId={project.id} title={project.title} video={shown} />;
  const ready = video?.approved === true;
  const form = !post && ready && connection.state === 'connected';

  return (
    <main className="max-w-none px-4 pt-4 sm:pb-4 lg:pl-5 lg:pr-page-margin lg:pt-6">
      <div className="mx-auto flex max-w-5xl flex-col gap-4 lg:gap-5">
        <ProjectHeader project={project} step="publish">
          {form && <SaveStatus kind={caption.save.kind} />}
        </ProjectHeader>
        <ConnectNews outcome={news} />
        {overtaken && <UnsavedEdit caption={edit.caption} post={post} onClose={() => (setEdit(undefined), setProblem(undefined))} />}
        {form && <SaveFailed failed={caption.save.kind === 'failed' ? { message: caption.save.message!, code: caption.save.code } : null} onRetry={() => void caption.flush()} />}

        {post && !editing ? (
          <>
            <PostHeading post={post} />
            {video && video.id !== post.video.id && (
              <p className={`${messageBox} border-outline-strong`}>
                <span>
                  You made a newer version of this video. This post has the earlier one.{' '}
                  {!video.approved && (
                    <Link href={`/projects/${project.id}/video`} className="underline underline-offset-4">
                      Watch the new version and approve it
                    </Link>
                  )}
                </span>
              </p>
            )}
            <p role="alert" className="text-body-md text-red-700 empty:hidden">
              {!overtaken && problem}
            </p>
            <div className={COLUMNS}>
              {left}
              <PostStatus
                key={post.state}
                post={post}
                connection={connection}
                projectId={project.id}
                download={download}
                actions={{
                  busy,
                  cancel: () => void act('DELETE', '', { postId: post.id, expectedRevision: post.revision }),
                  edit: () => {
                    setProblem(undefined);
                    setEdit({ id: post.id, revision: post.revision, caption: post.caption });
                  },
                  resolve: (answer) => void act('POST', '/resolve', { postId: post.id, answer }),
                }}
              />
            </div>
          </>
        ) : (
          <>
            <div className="flex flex-col gap-2">
              <h1 className="text-balance font-display text-display-lg-mobile lg:text-display-lg">{editing ? 'Change your post' : ready ? 'Share your video' : 'Nothing to publish yet'}</h1>
              <p className="text-[15px] text-text-secondary">
                {editing ? 'Change the caption, the time, or both.' : form ? 'Check the caption, then post it.' : ready ? 'Post it to Instagram, or download it and share it anywhere.' : video ? 'Watch your video once and approve it. Then you can share it here.' : 'Make your video first. Then you can share it here.'}
              </p>
            </div>
            {earlier && ready && (
              <p className={`${messageBox} border-outline-strong`}>
                <span>
                  An earlier version of this video is on Instagram already. Posting this one adds a second post.{' '}
                  {earlier.permalink && (
                    <a href={earlier.permalink} target="_blank" rel="noreferrer" className="underline underline-offset-4">
                      View the earlier post
                    </a>
                  )}
                </span>
              </p>
            )}
            {editing ? (
              <PublishForm
                key={`${edit.id}-${edit.revision}`}
                left={left}
                username={post.username}
                caption={edit.caption}
                onCaption={(text) => setEdit({ ...edit, caption: text })}
                aiUrl={`${url}/caption`}
                scheduled={post.schedule!}
                busy={busy}
                problem={problem}
                download={download}
                onSend={(schedule: Schedule | null) => void act('PATCH', '', { postId: edit.id, expectedRevision: edit.revision, caption: edit.caption, schedule })}
                onBack={() => {
                  setProblem(undefined);
                  setEdit(undefined);
                }}
              />
            ) : form ? (
              <PublishForm
                left={left}
                username={connection.account!.username}
                caption={caption.text}
                onCaption={caption.type}
                aiUrl={`${url}/caption`}
                busy={busy}
                problem={problem}
                download={download}
                onAccount={() => setChoosing(true)}
                onSend={(schedule) => void act('POST', '', { videoId: video.id, accountId: connection.account!.id, caption: caption.text, schedule })}
              />
            ) : ready ? (
              <div className={COLUMNS}>
                {left}
                <section aria-label="Connect Instagram" className={CARD}>
                  <ConnectCard state={connection.state as 'none'} projectId={project.id} onChoose={() => setChoosing(true)} />
                  <div className="flex flex-wrap items-center justify-between gap-4 border-t border-outline pt-5">
                    <div className="flex flex-col gap-0.5">
                      <span className="font-headline text-[18px] font-semibold">Download video</span>
                      <span className="text-[15px] text-text-secondary">MP4, 1080 × 1920</span>
                    </div>
                    <a href={download} download className={outlined}>
                      <Download size={18} aria-hidden="true" />
                      Download
                    </a>
                  </div>
                </section>
              </div>
            ) : (
              <Link href={`/projects/${project.id}/video`} className={`${smallButton} inline-flex items-center self-start`}>
                Open the video
              </Link>
            )}
            {form && (
              <a href={download} download className="mb-2 min-h-[44px] self-center px-5 py-2.5 text-[15px] underline underline-offset-4 focus-visible:outline-primary sm:hidden">
                Download
              </a>
            )}
          </>
        )}
      </div>
      {choosing && (connection.state === 'connected' || connection.state === 'choose') && (
        <AccountDialog
          connection={connection}
          projectId={project.id}
          onClose={() => setChoosing(false)}
          onChanged={async () => {
            await load();
            // The sidebar shows the account too.
            router.refresh();
          }}
        />
      )}
    </main>
  );
}

/** The player on large screens. On smaller ones a row that opens it, so the caption is in view. */
function Preview({ projectId, title, video }: { projectId: string; title: string; video: { id: string; seconds: number } }) {
  const large = useRef<HTMLVideoElement>(null);
  const small = useRef<HTMLVideoElement>(null);
  const [open, setOpen] = useState(false);
  const file = { ...video, scenes: [] };
  return (
    <>
      <div className="max-lg:hidden">
        <Player projectId={projectId} video={file} compact width="max-w-[314px]" element={large} />
      </div>
      <div className="flex items-center justify-between gap-3 rounded-xl border border-outline bg-surface-card p-3 lg:hidden">
        <div className="flex min-w-0 items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element -- private, and already small */}
          <img src={videoFile(projectId, video.id, 'poster.jpg')} alt="" className="aspect-[9/16] w-11 shrink-0 rounded-md border border-outline object-cover" />
          <div className="flex min-w-0 flex-col">
            <span className="truncate text-[15px] font-semibold">{title}</span>
            <span className="text-[14px] text-text-secondary">{spokenLength(video.seconds)}</span>
          </div>
        </div>
        <button type="button" onClick={() => setOpen(true)} aria-label="Watch the video" className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary text-on-primary focus-visible:outline-primary">
          <Play size={18} fill="currentColor" className="ml-0.5" aria-hidden="true" />
        </button>
      </div>
      {open && (
        <Modal label="Your video" onClose={() => setOpen(false)} className="m-auto w-[min(300px,calc((100dvh-150px)*9/16))] max-w-none bg-transparent backdrop:bg-surface-dark/70">
          <div className="flex flex-col items-end gap-2">
            <button type="button" onClick={() => setOpen(false)} aria-label="Close" className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-surface-card focus-visible:outline-accent">
              <X size={20} aria-hidden="true" />
            </button>
            <Player projectId={projectId} video={file} compact width="max-w-none" element={small} />
          </div>
        </Modal>
      )}
    </>
  );
}
