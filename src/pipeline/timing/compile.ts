import { findPhrase, type Plan } from '../../contracts/plan';
import type { SceneSpeech, Timeline, TimelineScene } from '../../contracts/timeline';
import { AlignmentError, validateAlignment, wordsFromAlignment } from './align';
import { groupCaptions } from './captions';

export const COMPILER_VERSION = '3';

const OPENING_FRAMES = 6;

export type CompileOptions = {
  fps?: number;
  width?: number;
  height?: number;
  holdSeconds?: number;
  finalHoldSeconds?: number;
  planHash: string;
};

/**
 * Deterministic: same plan + same speech -> same timeline.
 * Scene length comes from real audio duration; events and captions from alignment.
 */
export function compileTimeline(plan: Plan, speech: Map<string, SceneSpeech>, opts: CompileOptions): Timeline {
  const fps = opts.fps ?? 30;
  const hold = opts.holdSeconds ?? 0.35;
  const finalHold = opts.finalHoldSeconds ?? 1.0;

  let cursor = 0;
  const scenes: TimelineScene[] = plan.scenes.map((scene, index) => {
    const s = speech.get(scene.id);
    if (!s) throw new AlignmentError(`no speech for scene "${scene.id}"`);
    if (s.text !== scene.narration) throw new AlignmentError(`speech for "${scene.id}" was made from different text`);
    validateAlignment(s.text, s.alignment, s.durationSeconds);

    const isLast = index === plan.scenes.length - 1;
    const durationFrames = Math.ceil((s.durationSeconds + (isLast ? finalHold : hold)) * fps);

    const events = scene.events.map((e) => {
      const at = findPhrase(scene.narration, e.cue.phrase, e.cue.occurrence);
      if (at < 0) throw new AlignmentError(`scene "${scene.id}": cue "${e.cue.phrase}" not found`);
      const frame = Math.floor((s.alignment.startSeconds[at]! + e.offsetMs / 1000) * fps);
      if (frame < 0 || frame >= durationFrames) {
        throw new AlignmentError(`scene "${scene.id}": cue "${e.cue.phrase}" lands outside the scene`);
      }
      return { targetId: e.targetId, action: e.action, frame };
    });

    // Never open on an empty screen: the first element appears with the scene.
    // Big numbers and searches already show something, and must wait for their cue.
    // So does a heading without a cue of its own, so nothing needs to come early there.
    const showsHeading = 'heading' in scene.visual && !events.some((e) => e.targetId === 'heading' && e.action === 'reveal');
    if (scene.visual.component !== 'bigStat' && scene.visual.component !== 'search' && !showsHeading) {
      const reveals = events.filter((e) => e.action === 'reveal');
      const firstReveal = reveals.reduce<(typeof reveals)[number] | null>((a, b) => (!a || b.frame < a.frame ? b : a), null);
      if (firstReveal) firstReveal.frame = Math.min(firstReveal.frame, OPENING_FRAMES);
    }

    const words = wordsFromAlignment(s.text, s.alignment);
    const compiled: TimelineScene = {
      id: scene.id,
      kicker: scene.kicker,
      startFrame: cursor,
      durationFrames,
      audioSrc: s.audioSrc,
      visual: scene.visual,
      ...(scene.largeText && { largeText: true }),
      events,
      captions: groupCaptions(words, fps, durationFrames),
    };
    cursor += durationFrames;
    return compiled;
  });

  const first = speech.values().next().value as SceneSpeech | undefined;
  return {
    schemaVersion: 1,
    title: plan.title,
    fps,
    width: opts.width ?? 1080,
    height: opts.height ?? 1920,
    totalFrames: cursor,
    scenes,
    provenance: {
      planHash: opts.planHash,
      speechProvider: first?.provider ?? 'unknown',
      estimatedTiming: [...speech.values()].some((s) => s.estimated),
      compilerVersion: COMPILER_VERSION,
    },
  };
}
