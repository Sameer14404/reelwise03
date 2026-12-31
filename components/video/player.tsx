'use client';

import { Maximize, Minimize, Pause, Play, Volume2, VolumeX } from 'lucide-react';
import { useEffect, useRef, useState, type RefObject } from 'react';
import { clock, videoFile, type VideoView } from '@/src/contracts/video';

const round = 'inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition-colors duration-state-change focus-visible:outline-primary';

/** As high as fits between the title and the bottom of the window, or the bar that sticks there on high windows (see STICKY). */
const FIT = 'h-[clamp(240px,calc(100svh-390px),466px)] sm:[@media(min-height:860px)]:h-[clamp(240px,calc(100svh-474px),466px)]';

/** From the Stitch screens "Video review" and "Video approved" (`compact`: only play and the length). The picture shrinks on low screens, so the buttons stay in view. */
export function Player({
  projectId, video, compact = false, width = 'max-w-[236px]', element, onTime,
}: {
  projectId: string;
  video: Pick<VideoView, 'id' | 'seconds' | 'scenes'>;
  compact?: boolean;
  /** Only for `compact`. */
  width?: string;
  element: RefObject<HTMLVideoElement | null>;
  onTime?: (seconds: number, playing: boolean) => void;
}) {
  const box = useRef<HTMLElement>(null);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [muted, setMuted] = useState(false);
  const [full, setFull] = useState(false);
  const [broken, setBroken] = useState(false);
  const report = useRef(onTime);
  useEffect(() => void (report.current = onTime));
  useEffect(() => report.current?.(time, playing), [time, playing]);

  // The browser only tells the time a few times a second, which makes the bar jump.
  useEffect(() => {
    if (!playing) return;
    let id = 0;
    const tick = () => {
      if (element.current) setTime(element.current.currentTime);
      id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [playing, element]);
  useEffect(() => {
    const changed = () => setFull(document.fullscreenElement === box.current);
    document.addEventListener('fullscreenchange', changed);
    return () => document.removeEventListener('fullscreenchange', changed);
  }, []);

  function toggle() {
    const v = element.current!;
    // Refused when the file cannot be loaded; onError explains that.
    if (v.paused) void v.play().catch(() => {});
    else v.pause();
  }
  function jump(seconds: number) {
    element.current!.currentTime = seconds;
    setTime(seconds);
  }
  function fullScreen() {
    if (document.fullscreenElement) return void document.exitFullscreen();
    if (document.fullscreenEnabled) return void box.current!.requestFullscreen().catch(() => {});
    // iPhones can only show the video itself on the full screen.
    (element.current as HTMLVideoElement & { webkitEnterFullscreen?: () => void }).webkitEnterFullscreen?.();
  }
  const { scenes, seconds } = video;

  return (
    <section
      ref={box}
      aria-label="Video player"
      className={`flex flex-col gap-3 rounded-xl border border-outline bg-surface-card p-3 shadow-[0_12px_32px_-8px_rgba(11,11,11,0.08)] ${compact ? `w-full ${width}` : 'w-fit min-w-[272px]'} ${full ? '!w-full !max-w-none items-center justify-center !rounded-none' : ''}`}
    >
      <div className={`relative aspect-[9/16] overflow-hidden rounded-lg border border-outline bg-[#F5EFE3] ${full ? 'h-[calc(100dvh-110px)] max-w-full' : compact ? 'w-full' : `mx-auto ${FIT}`}`}>
        <video
          ref={element}
          src={videoFile(projectId, video.id, 'video.mp4')}
          poster={videoFile(projectId, video.id, 'poster.jpg')}
          preload="metadata"
          playsInline
          onClick={toggle}
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onEnded={() => setPlaying(false)}
          onSeeked={(event) => setTime(event.currentTarget.currentTime)}
          onVolumeChange={(event) => setMuted(event.currentTarget.muted)}
          onError={() => setBroken(true)}
          className="h-full w-full cursor-pointer"
        />
        {broken && (
          <p role="alert" className="absolute inset-0 flex items-center justify-center bg-surface-card p-4 text-center text-[14px]">
            The video could not be loaded. Reload the page to try again.
          </p>
        )}
      </div>
      <div className={`flex flex-col gap-2 px-1 ${full ? 'w-full max-w-[560px]' : ''}`}>
        {!compact && (
          <div className="relative flex h-6 items-center gap-1 rounded has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-primary">
            {scenes.map(({ scene, startSeconds }, i) => {
              const length = (scenes[i + 1]?.startSeconds ?? seconds) - startSeconds;
              const played = Math.min(1, Math.max(0, (time - startSeconds) / length));
              return (
                <div key={scene.id} style={{ flexGrow: length }} className="h-1.5 basis-0 overflow-hidden rounded-full bg-outline">
                  <div style={{ width: `${played * 100}%` }} className="h-full bg-primary" />
                </div>
              );
            })}
            {/* The bar people see is drawn above; this one takes the mouse, touch and keyboard. */}
            <input
              type="range"
              aria-label="Position in the video"
              aria-valuetext={`${clock(time)} of ${clock(seconds)}`}
              min={0}
              max={seconds}
              step={0.1}
              value={time}
              onChange={(event) => jump(Number(event.target.value))}
              onKeyDown={(event) => {
                const by = { ArrowRight: 5, ArrowUp: 5, ArrowLeft: -5, ArrowDown: -5 }[event.key];
                if (!by) return;
                event.preventDefault();
                jump(Math.min(seconds, Math.max(0, element.current!.currentTime + by)));
              }}
              className="absolute inset-0 m-0 h-full w-full cursor-pointer opacity-0"
            />
          </div>
        )}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button type="button" onClick={toggle} aria-label={playing ? 'Pause video' : 'Play video'} className={`${round} bg-primary text-on-primary hover:opacity-90`}>
              {playing ? <Pause size={18} fill="currentColor" aria-hidden="true" /> : <Play size={18} fill="currentColor" className="ml-0.5" aria-hidden="true" />}
            </button>
            {!compact && (
              <span className="whitespace-nowrap font-mono text-[14px] tabular-nums">
                {clock(time)} / {clock(seconds)}
              </span>
            )}
          </div>
          {compact ? (
            <span className="font-mono text-[14px] tabular-nums">{clock(playing || time > 0 ? time : seconds)}</span>
          ) : (
            <div className="flex items-center">
              <button type="button" onClick={() => (element.current!.muted = !muted)} aria-label={muted ? 'Turn sound on' : 'Turn sound off'} className={`${round} hover:bg-surface-muted`}>
                {muted ? <VolumeX size={20} aria-hidden="true" /> : <Volume2 size={20} aria-hidden="true" />}
              </button>
              <button type="button" onClick={fullScreen} aria-label={full ? 'Leave full screen' : 'Full screen'} className={`${round} hover:bg-surface-muted`}>
                {full ? <Minimize size={18} aria-hidden="true" /> : <Maximize size={18} aria-hidden="true" />}
              </button>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
