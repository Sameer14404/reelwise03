import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { findPhrase, parsePlan, type Plan } from '../src/contracts/plan';
import type { SceneSpeech } from '../src/contracts/timeline';
import { canonicalJson, hashOf } from '../src/pipeline/run-store';
import { AlignmentError, estimateAlignment, validateAlignment, wordsFromAlignment } from '../src/timing/align';
import { groupCaptions } from '../src/timing/captions';
import { compileTimeline } from '../src/timing/compile';

const fixture = JSON.parse(readFileSync('examples/water-cycle.plan.json', 'utf8'));

function fakeSpeech(plan: Plan): Map<string, SceneSpeech> {
  return new Map(
    plan.scenes.map((s) => {
      const duration = s.narration.length / 15;
      return [
        s.id,
        {
          sceneId: s.id,
          audioSrc: `audio/${s.id}.wav`,
          durationSeconds: duration,
          text: s.narration,
          alignment: estimateAlignment(s.narration, duration),
          provider: 'test',
          estimated: true,
          fingerprint: 'x',
        },
      ];
    }),
  );
}

describe('plan contract', () => {
  it('accepts the example plan', () => {
    expect(parsePlan(fixture).ok).toBe(true);
  });

  it('rejects a cue that is not in the narration', () => {
    const bad = structuredClone(fixture);
    bad.scenes[0].events[0].cue.phrase = 'not in the text';
    const r = parsePlan(bad);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.issues.join(' ')).toMatch(/not in the narration/);
  });

  it('rejects an event aimed at an element that does not exist', () => {
    const bad = structuredClone(fixture);
    bad.scenes[2].events[0].targetId = 'nope';
    expect(parsePlan(bad).ok).toBe(false);
  });

  it('rejects unknown components and extra fields', () => {
    const bad = structuredClone(fixture);
    bad.scenes[0].visual = { component: 'video', url: 'http://x' };
    expect(parsePlan(bad).ok).toBe(false);
  });

  it('finds the nth occurrence of a phrase', () => {
    expect(findPhrase('a b a b', 'a', 2)).toBe(4);
    expect(findPhrase('a b a b', 'a', 3)).toBe(-1);
  });
});

describe('alignment', () => {
  it('rejects alignment that does not match the text', () => {
    const a = estimateAlignment('hello there', 2);
    expect(() => validateAlignment('hello world', a, 2)).toThrow(AlignmentError);
  });

  it('rejects timings that go backwards', () => {
    const a = estimateAlignment('abc', 1);
    a.startSeconds[2] = 0;
    expect(() => validateAlignment('abc', a, 1)).toThrow(AlignmentError);
  });

  it('splits words with their times', () => {
    const words = wordsFromAlignment('one two', estimateAlignment('one two', 1));
    expect(words.map((w) => w.text)).toEqual(['one', 'two']);
    expect(words[1]!.start).toBeGreaterThan(words[0]!.start);
  });
});

describe('captions', () => {
  it('never overlap and stay inside the scene', () => {
    const text = 'The sun heats the ocean, and water rises as invisible vapour into the cool sky above.';
    const words = wordsFromAlignment(text, estimateAlignment(text, 6));
    const caps = groupCaptions(words, 30, 200);
    for (let i = 0; i < caps.length; i++) {
      expect(caps[i]!.endFrame).toBeGreaterThan(caps[i]!.startFrame);
      expect(caps[i]!.endFrame).toBeLessThanOrEqual(200);
      if (caps[i + 1]) expect(caps[i]!.endFrame).toBeLessThanOrEqual(caps[i + 1]!.startFrame);
      expect(caps[i]!.text.split(' ').length).toBeLessThanOrEqual(5);
    }
  });
});

describe('timeline compiler', () => {
  const r = parsePlan(fixture);
  if (!r.ok) throw new Error('fixture invalid');
  const plan = r.plan;

  it('lays scenes end to end with no gaps', () => {
    const t = compileTimeline(plan, fakeSpeech(plan), { planHash: 'h' });
    let expected = 0;
    for (const s of t.scenes) {
      expect(s.startFrame).toBe(expected);
      expected += s.durationFrames;
    }
    expect(t.totalFrames).toBe(expected);
  });

  it('places every event inside its scene, in narration order for the flow', () => {
    const t = compileTimeline(plan, fakeSpeech(plan), { planHash: 'h' });
    for (const s of t.scenes) for (const e of s.events) expect(e.frame).toBeLessThan(s.durationFrames);
    const flow = t.scenes.find((s) => s.id === 'four-steps')!;
    const reveals = flow.events.filter((e) => e.action === 'reveal').map((e) => e.frame);
    expect(reveals).toEqual([...reveals].sort((a, b) => a - b));
  });

  it('is deterministic', () => {
    const a = compileTimeline(plan, fakeSpeech(plan), { planHash: 'h' });
    const b = compileTimeline(plan, fakeSpeech(plan), { planHash: 'h' });
    expect(canonicalJson(a)).toBe(canonicalJson(b));
  });

  it('refuses speech made from different text', () => {
    const speech = fakeSpeech(plan);
    speech.get('hook')!.text = 'something else entirely';
    expect(() => compileTimeline(plan, speech, { planHash: 'h' })).toThrow(AlignmentError);
  });
});

describe('hashing', () => {
  it('ignores key order', () => {
    expect(hashOf({ a: 1, b: [1, 2] })).toBe(hashOf({ b: [1, 2], a: 1 }));
  });
});
