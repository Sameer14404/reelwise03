import { interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import type { TimelineScene } from '../contracts/timeline';

/** Frame (scene-relative) where an element appears: its reveal cue, else the fallback. */
export function revealFrame(scene: TimelineScene, targetId: string, fallback = 0): number {
  const e = scene.events.find((ev) => ev.targetId === targetId && ev.action === 'reveal');
  return e ? e.frame : fallback;
}

/** 0 -> 1 spring starting at the element's reveal frame. */
export function useReveal(scene: TimelineScene, targetId: string, fallback = 0): number {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return spring({
    frame: frame - revealFrame(scene, targetId, fallback),
    fps,
    config: { damping: 200 },
    durationInFrames: 18,
  });
}

/** 0 -> 1 -> 0 pulse on each "emphasize" cue for the element. */
export function useEmphasis(scene: TimelineScene, targetId: string): number {
  const frame = useCurrentFrame();
  let value = 0;
  for (const e of scene.events) {
    if (e.targetId !== targetId || e.action !== 'emphasize') continue;
    value = Math.max(
      value,
      interpolate(frame, [e.frame, e.frame + 8, e.frame + 26], [0, 1, 0], {
        extrapolateLeft: 'clamp',
        extrapolateRight: 'clamp',
      }),
    );
  }
  return value;
}

export const rise = (p: number, distance = 40) => ({
  opacity: p,
  transform: `translateY(${(1 - p) * distance}px)`,
});
