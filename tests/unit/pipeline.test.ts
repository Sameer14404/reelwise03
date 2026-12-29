import { describe, expect, it } from 'vitest';
import { parsePlan } from '@/src/contracts/plan';
import { compileTimeline } from '@/src/pipeline/timing/compile';
import { estimateAlignment } from '@/src/pipeline/timing/align';
import type { SceneSpeech } from '@/src/contracts/timeline';

const scene = (id: string) => ({
  id,
  kicker: 'Test',
  narration: 'Water rises into the sky and falls again as rain.',
  visual: { component: 'title', heading: 'Water' },
  events: [{ targetId: 'heading', action: 'reveal', cue: { phrase: 'the sky', occurrence: 1 } }],
});
const plan = {
  schemaVersion: 1,
  title: 'Water',
  audience: '',
  learningObjective: 'Know where rain comes from.',
  voicePreset: 'default',
  scenes: [scene('one'), scene('two'), scene('three')],
};

describe('pipeline', () => {
  it('compiles a plan into back-to-back scenes', () => {
    const parsed = parsePlan(plan);
    if (!parsed.ok) throw new Error(parsed.issues.join('\n'));
    const speech = new Map<string, SceneSpeech>(
      parsed.plan.scenes.map((s) => [
        s.id,
        {
          sceneId: s.id,
          audioSrc: `audio/${s.id}.wav`,
          durationSeconds: 4,
          text: s.narration,
          alignment: estimateAlignment(s.narration, 4),
          provider: 'test',
          estimated: true,
          fingerprint: 'test',
        },
      ]),
    );
    const timeline = compileTimeline(parsed.plan, speech, { planHash: 'test' });
    let next = 0;
    for (const s of timeline.scenes) {
      expect(s.startFrame).toBe(next);
      expect(s.events[0]!.frame).toBeGreaterThan(0);
      expect(s.captions.length).toBeGreaterThan(0);
      next += s.durationFrames;
    }
    expect(timeline.totalFrames).toBe(next);
  });

  it('rejects a cue that is not in the narration', () => {
    const bad = structuredClone(plan);
    bad.scenes[0]!.events[0]!.cue.phrase = 'volcano';
    expect(parsePlan(bad).ok).toBe(false);
  });
});
