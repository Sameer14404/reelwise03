'use client';

import { ArrowRight, CircleCheck, Download } from 'lucide-react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useRef, useState } from 'react';
import { ProjectHeader } from '@/components/app/project-header';
import { send } from '@/components/app/request';
import { messageBox, smallButton } from '@/components/app/save-status';
import { SidePanel, useWide } from '@/components/app/side-panel';
import type { NamedVideo } from '@/components/app/video-dialogs';
import { ChangesPanel, type Turn } from '@/components/storyboard/changes-panel';
import { VOICES } from '@/src/contracts/draft';
import type { Step } from '@/src/contracts/project';
import { clock, spokenLength, videoFile, type VideoState, type VideoView } from '@/src/contracts/video';
import { Player } from './player';

// Only in the browser: the video code measures and loads its own font.
const ScenePreview = dynamic(() => import('@/components/storyboard/scene-preview'), { ssr: false });

const STICKY = 'sm:[@media(min-height:860px)]:sticky sm:[@media(min-height:860px)]:bottom-4 sm:[@media(min-height:860px)]:z-10';

type Props = {
  project: NamedVideo;
  open: Step[];
  video: VideoView;
  storyboard: VideoState['storyboard'];
  /** Why making a newer version did not work. This video is still fine. */
  failed: string | null;
  problem?: string;
  busy: boolean;
  setState: (state: VideoState) => void;
  /** The video turned out to be deleted. */
  onGone: () => void;
  act: (method: 'POST' | 'PATCH', path: string, body: object) => Promise<VideoState | null>;
  onMake: () => void;
};

/** From the Stitch screens "Video review", "Video changes" and "Video approved". */
export function VideoReview({ project, open, video, storyboard, failed, problem, busy, setState, onGone, act, onMake }: Props) {
  const wide = useWide();
  const [panel, setPanel] = useState(false);
  const [sceneId, setSceneId] = useState<string>();
  const [request, setRequest] = useState('');
  const [asking, setAsking] = useState<string>();
  const [error, setError] = useState<string>();
  /** Answers that led to no change, and how many requests came before each. They are not stored. */
  const [refused, setRefused] = useState<{ turn: Turn; after: number }[]>([]);
  const [playing, setPlaying] = useState<{ scene: number; on: boolean }>({ scene: 0, on: false });
  const input = useRef<HTMLInputElement>(null);
  const player = useRef<HTMLVideoElement>(null);
  const opener = useRef<HTMLElement | null>(null);

  const { scenes, approved, proposal } = video;
  const side = panel && wide;
  const download = `${videoFile(project.id, video.id, 'video.mp4')}?download`;
  const accent = VOICES.find((v) => v.preset === video.voicePreset)!.label.split(' — ')[0];
  const chosen = scenes.findIndex(({ scene }) => scene.id === sceneId);
  const requests = proposal?.requests ?? [];
  const turns: Turn[] = [
    ...refused.filter((r) => r.after === 0).map((r) => r.turn),
    ...requests.flatMap((r, i) => [{ ...r, outcome: null }, ...refused.filter((x) => x.after === i + 1).map((x) => x.turn)]),
  ];

  function openPanel(id?: string) {
    if (!panel) opener.current = document.activeElement as HTMLElement | null;
    setSceneId(id);
    setPanel(true);
    input.current?.focus();
  }
  function closePanel() {
    setPanel(false);
    opener.current?.focus();
  }

  async function ask() {
    const instruction = request.trim();
    if (!instruction || asking !== undefined || busy) return;
    setAsking(instruction);
    setRequest('');
    setError(undefined);
    const body = { videoId: video.id, instruction, ...(chosen >= 0 && { sceneId }) };
    const result = await send<{ state: VideoState; summary: string; changed: boolean }>('POST', `/api/projects/${project.id}/video/changes`, body, {}, { background: true });
    setAsking(undefined);
    if ('error' in result) {
      if (result.code === 'NOT_FOUND') return onGone();
      // Hand the request back, so it can be sent again, unless something new was typed.
      setRequest((typed) => typed || instruction);
      return setError(result.code === 'UNAUTHENTICATED' ? 'You have been signed out. Sign in again to continue.' : result.error);
    }
    if (!result.data.changed) {
      const after = result.data.state.video?.proposal?.requests.length ?? 0;
      setRefused((list) => [...list, { turn: { instruction, summary: result.data.summary, outcome: null }, after }]);
    }
    setState(result.data.state);
  }

  function play(startSeconds: number) {
    const v = player.current!;
    v.currentTime = startSeconds;
    void v.play().catch(() => {});
  }

  const makeVersion = () => (proposal ? void act('PATCH', '/changes', { videoId: video.id, make: true }) : onMake());
  async function drop() {
    const done = await act('PATCH', '/changes', { videoId: video.id, make: false });
    // Those requests leave the conversation, so what was said around them moves to its start.
    if (done) setRefused((list) => list.map((r) => ({ ...r, after: 0 })));
    if (panel) input.current?.focus();
  }
  const canMake = storyboard === 'unapproved' ? false : storyboard === 'approved' || proposal !== null;
  const openStoryboard = (
    <Link href={`/projects/${project.id}/storyboard`} className={`${smallButton} inline-flex items-center`}>
      Open storyboard
    </Link>
  );
  const notNow = (
    <button type="button" onClick={() => void drop()} disabled={busy} className="min-h-[44px] rounded-full px-3.5 text-label-lg font-normal transition-colors duration-state-change hover:bg-surface-muted focus-visible:outline-primary disabled:opacity-50">
      Not now
    </button>
  );

  const decision = proposal && asking === undefined && (
    <div className="flex flex-col gap-3 rounded-xl border border-outline bg-surface p-4">
      <div className="flex flex-col gap-1">
        <h3 className="font-headline text-[16px] font-semibold">{canMake ? 'Ready to make a new version' : 'Approve your storyboard first'}</h3>
        <p className="leading-relaxed text-text-secondary">
          {storyboard === 'approved' && 'It will also have the storyboard edits you approved. '}
          {canMake ? 'Your current video stays safe until the new one is ready.' : 'It has edits that are not approved. After that, the new version will have those and these changes.'}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {canMake ? (
          <button
            type="button"
            onClick={makeVersion}
            disabled={busy}
            className="min-h-[44px] rounded-full bg-primary px-4 text-on-primary transition-opacity duration-state-change hover:opacity-90 focus-visible:outline-primary disabled:opacity-50"
          >
            Make new version
          </button>
        ) : (
          openStoryboard
        )}
        {notNow}
      </div>
    </div>
  );

  // One message about the next version, whatever it would contain. The panel says the same about waiting requests.
  const waiting = proposal !== null && !(side && storyboard === 'same');
  const storyboardNews = {
    same: '',
    approved: proposal ? 'You approved a newer storyboard after this video was made. The new version will have it and your requests.' : 'You approved a newer storyboard after this video was made.',
    unapproved: `Your storyboard or narrator changed after this video was made. Approve the storyboard to make a new version${proposal ? ' with everything' : ''}.`,
  }[storyboard];
  const notice = failed !== null || waiting || storyboard !== 'same';
  // Only where it leaves room for the player's buttons. The player's size follows the same rule (FIT).
  const stick = notice ? '' : STICKY;

  const next = 'flex flex-wrap items-center justify-between gap-4 rounded-xl border border-outline bg-surface p-4';
  return (
    <main className={`max-w-none px-4 pt-4 sm:pb-4 lg:pl-5 lg:pr-page-margin lg:pt-6 ${side ? 'xl:pr-[396px]' : ''}`}>
      <div className={`mx-auto flex flex-col gap-5 ${side ? '' : 'max-w-5xl'}`}>
        <ProjectHeader project={project} step="video" open={approved ? [...open, 'publish'] : open} />
        {notice && (
          <section aria-label="Next version" className={`${messageBox} ${failed ? 'border-red-700' : 'border-outline-strong'} sm:flex-row sm:items-center sm:justify-between`}>
            <div className="flex min-w-0 flex-col gap-1.5">
              {failed && <p role="alert">The new version was not made, so this is still your earlier video. {failed}</p>}
              {storyboardNews && <p>{storyboardNews}</p>}
              {storyboard !== 'same' && video.missingInStoryboard && (
                <p>The storyboard does not have the last change you asked for here, because you edited the same part of it. The next version will leave that change out unless you add it to the storyboard.</p>
              )}
              {waiting && (
                <p className="line-clamp-2 break-words">
                  <span className="font-semibold">Waiting, not in this video yet:</span> {requests.map((r) => `“${r.instruction}”`).join(', ')}
                </p>
              )}
            </div>
            <div className="flex shrink-0 flex-wrap items-center gap-2">
              {storyboard === 'unapproved' ? (
                openStoryboard
              ) : (
                canMake && (
                  <button type="button" onClick={makeVersion} disabled={busy || asking !== undefined} className={smallButton}>
                    {failed ? 'Try again' : 'Make new version'}
                  </button>
                )
              )}
              {waiting && notNow}
              {failed && approved && !proposal && (
                <button type="button" onClick={() => void act('POST', '/approve', { videoId: video.id })} disabled={busy} className={smallButton}>
                  Keep this video
                </button>
              )}
            </div>
          </section>
        )}
        <div className="flex flex-col gap-1">
          <h1 className={`text-balance font-display text-display-lg-mobile ${side ? 'lg:text-headline-lg' : 'lg:text-display-lg'}`}>{approved ? 'Video approved' : 'Your video is ready'}</h1>
          <p className="text-body-md text-text-secondary">{approved ? 'This exact version is ready to download or publish.' : 'Watch it once with sound. Approve it when you are happy.'}</p>
        </div>
        <p role="alert" className="text-body-md text-red-700 empty:hidden">
          {problem}
        </p>

        <div className={side ? 'flex justify-center' : `grid items-start gap-6 ${approved ? 'md:grid-cols-[236px_minmax(0,1fr)]' : 'md:grid-cols-[auto_minmax(0,1fr)]'}`}>
          <div className={`flex w-full flex-col gap-2.5 ${side ? 'items-center' : 'max-md:items-center'}`}>
            {approved && (
              <span className="inline-flex items-center gap-1.5 self-start rounded-full border border-teal-800/25 bg-teal-800/10 px-3.5 py-1 text-[14px] text-teal-800">
                <CircleCheck size={16} aria-hidden="true" />
                Approved
              </span>
            )}
            <Player
              projectId={project.id}
              video={video}
              compact={approved}
              element={player}
              onTime={(time, on) => {
                // A hair ahead, because a jump can land just before the scene it was meant for.
                const scene = scenes.findLastIndex((s) => s.startSeconds <= time + 0.05);
                if (scene !== playing.scene || on !== playing.on) setPlaying({ scene, on });
              }}
            />
          </div>
          {side ? null : approved ? (
            <div className="flex min-w-0 flex-col gap-4 md:pt-10">
              <section className="flex flex-col gap-5 rounded-xl border border-outline bg-surface-card p-5 text-on-surface-card shadow-[0_12px_32px_-8px_rgba(11,11,11,0.08)] sm:p-6">
                <h2 className="flex items-center gap-3 font-headline text-title-lg">
                  <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-teal-800/10 text-teal-800">
                    <CircleCheck size={20} aria-hidden="true" />
                  </span>
                  What would you like to do next?
                </h2>
                <div className="flex flex-col gap-3">
                  <div className={next}>
                    <div className="flex min-w-0 flex-col gap-0.5">
                      <h3 className="font-headline text-[16px] font-semibold">Continue to publish</h3>
                      <p className="text-[14px] text-text-secondary">Add a caption and share it on Instagram</p>
                    </div>
                    <Link
                      href={`/projects/${project.id}/publish`}
                      className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full bg-primary px-5 text-[15px] text-on-primary transition-opacity duration-state-change hover:opacity-90 focus-visible:outline-primary max-sm:w-full"
                    >
                      Continue to publish
                      <ArrowRight size={18} aria-hidden="true" />
                    </Link>
                  </div>
                  <div className={next}>
                    <div className="flex min-w-0 flex-col gap-0.5">
                      <h3 className="font-headline text-[16px] font-semibold">Download video</h3>
                      <p className="text-[14px] text-text-secondary">MP4, 1080 × 1920</p>
                    </div>
                    <a href={download} download className={`${smallButton} inline-flex min-h-[48px] items-center justify-center gap-2 px-5 font-normal max-sm:w-full`}>
                      <Download size={18} aria-hidden="true" />
                      Download video
                    </a>
                  </div>
                </div>
              </section>
              <p className="flex flex-wrap items-center gap-x-2 px-1 text-[14px] text-text-secondary">
                <button type="button" onClick={() => openPanel()} className="min-h-[44px] text-[15px] text-on-surface underline underline-offset-4 focus-visible:outline-primary">
                  Make a change
                </button>
                A changed video needs approving again.
              </p>
            </div>
          ) : (
            <div className="flex min-w-0 flex-col gap-3">
              <section className="flex flex-col gap-3 rounded-xl border border-outline bg-surface-card p-4 text-on-surface-card shadow-[0_12px_32px_-8px_rgba(11,11,11,0.08)] sm:p-5">
                <h2 className="font-headline text-title-lg">Scenes</h2>
                <ol className="flex flex-col gap-2">
                  {scenes.map(({ scene, startSeconds }, i) => {
                    const here = i === playing.scene;
                    return (
                      <li key={scene.id}>
                        <button
                          type="button"
                          onClick={() => play(startSeconds)}
                          aria-current={here ? 'true' : undefined}
                          className={`flex min-h-[56px] w-full items-center justify-between gap-3 rounded-lg border px-3 py-2 text-left text-[15px] transition-colors duration-state-change focus-visible:outline-primary ${
                            here ? 'border-primary bg-surface-muted font-semibold ring-1 ring-primary' : 'border-outline bg-surface hover:bg-surface-muted'
                          }`}
                        >
                          <span className="flex min-w-0 items-center gap-3">
                            <span aria-hidden="true" className="pointer-events-none block aspect-[9/16] w-8 shrink-0 overflow-hidden rounded-[6px] border border-outline bg-[#F5EFE3]">
                              <ScenePreview scene={scene} />
                            </span>
                            <span className="truncate">{scene.kicker}</span>
                          </span>
                          <span className="flex shrink-0 items-center gap-2">
                            {here && playing.on && <span className="rounded-full border border-outline-strong bg-surface-card px-2.5 py-0.5 text-[13px] font-normal">Playing</span>}
                            <span className={`font-mono text-[14px] tabular-nums ${here ? '' : 'text-text-secondary'}`}>{clock(startSeconds)}</span>
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ol>
              </section>
              <p className="px-1 text-[14px] text-text-secondary">
                {spokenLength(video.seconds)}, 1080 × 1920, {accent} narrator, captions included
              </p>
            </div>
          )}
        </div>

        {!approved && (
          <div className={`${stick} max-sm:-mx-4 max-sm:border-t max-sm:border-outline max-sm:bg-surface max-sm:px-4 max-sm:pb-[max(12px,env(safe-area-inset-bottom))] max-sm:pt-3 sm:rounded-xl sm:border sm:border-outline sm:bg-surface-card/95 sm:px-5 sm:py-3.5 sm:shadow-[0_12px_32px_-8px_rgba(11,11,11,0.14)] sm:backdrop-blur-sm`}>
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
              <div className="flex min-w-0 flex-col gap-0.5 max-sm:hidden">
                <p className="text-label-lg">Happy with it?</p>
                <p id="approve-hint" className="text-[14px] text-text-secondary">
                  Approving keeps this exact version for publishing.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 max-sm:w-full max-sm:justify-between">
                {!side && (
                  <>
                    <a href={download} download className="inline-flex min-h-[44px] items-center rounded-full px-4 text-[15px] transition-colors duration-state-change hover:bg-surface-muted focus-visible:outline-primary">
                      Download
                    </a>
                    <button type="button" onClick={() => openPanel()} aria-expanded={panel} className={`${smallButton} font-normal`}>
                      Ask for changes
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => void act('POST', '/approve', { videoId: video.id }).then((state) => state && window.scrollTo({ top: 0, behavior: 'instant' }))}
                  disabled={busy || asking !== undefined}
                  aria-describedby="approve-hint"
                  className="min-h-[48px] rounded-full bg-primary px-6 text-[15px] text-on-primary transition-transform duration-state-change ease-state-change hover:opacity-90 focus-visible:outline-primary active:scale-95 disabled:opacity-50 max-sm:w-full"
                >
                  Approve video
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {panel && (
        <SidePanel label="Ask for changes" wide={wide} onClose={closePanel}>
          <ChangesPanel
            whole="video"
            turns={turns}
            pending={null}
            after={decision}
            asking={asking}
            deciding={busy}
            error={error ?? problem}
            text={request}
            setText={setRequest}
            scene={chosen >= 0 ? { number: chosen + 1 } : undefined}
            choices={scenes.map(({ scene }) => ({ id: scene.id, title: scene.kicker }))}
            onChoose={setSceneId}
            onClearScene={() => {
              setSceneId(undefined);
              input.current?.focus();
            }}
            onAsk={() => void ask()}
            onDecide={() => {}}
            onClose={closePanel}
            input={input}
          />
        </SidePanel>
      )}
    </main>
  );
}
