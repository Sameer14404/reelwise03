import { estimateAlignment } from '../pipeline/timing/align';
import { compileTimeline } from '../pipeline/timing/compile';
import type { Scene } from './plan';
import { recue } from './storyboard';
import type { SceneSpeech, Timeline } from './timeline';

/** One scene as a small silent video, timed for about 2.5 spoken words per second. */
export function previewTimeline(typed: Scene): Timeline {
  const scene = recue(typed);
  const text = scene.narration;
  const durationSeconds = Math.max(2, text.split(/\s+/).length / 2.5);
  const speech: SceneSpeech = {
    sceneId: scene.id, audioSrc: '', durationSeconds, text, alignment: estimateAlignment(text, durationSeconds), provider: 'preview', estimated: true, fingerprint: '',
  };
  const plan = { schemaVersion: 1 as const, title: '', audience: '', learningObjective: '', voicePreset: '', scenes: [scene] };
  return compileTimeline(plan, new Map([[scene.id, speech]]), { planHash: 'preview' });
}
