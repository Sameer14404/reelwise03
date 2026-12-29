import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { binarySearchSteps, parsePlan, targetsFor, type Plan } from '@/src/contracts/plan';
import { durationRange } from '@/src/pipeline/generate';
import { groupCaptions } from '@/src/pipeline/timing/captions';
import { compileTimeline } from '@/src/pipeline/timing/compile';
import { estimateAlignment } from '@/src/pipeline/timing/align';
import { chooseSpeech } from '@/src/providers/speech';
import { fitFontSize } from '@/src/video/fit';
import { GeminiPlanner, lengthIssue } from '@/src/providers/planner';

const fixture = () => JSON.parse(readFileSync('tests/fixtures/water-cycle.plan.json', 'utf8')) as Plan;
const values = [3, 8, 12, 16, 23, 38, 56];
const reveal = (targetId: string, phrase: string) => ({ targetId, action: 'reveal', cue: { phrase, occurrence: 1 } });
const searchPlan = (events: unknown[], numbers = values) => {
  const plan = fixture() as unknown as { scenes: unknown[] };
  plan.scenes[1] = {
    id: 'search',
    kicker: 'Search',
    narration: 'The middle is sixteen, too small. Next is thirty eight, too big. Last is twenty three, and we found it.',
    visual: { component: 'search', values: numbers, target: 23 },
    events,
  };
  return parsePlan(plan);
};
const allSteps = [
  reveal('check-1', 'sixteen'), reveal('discard-1', 'too small'), reveal('check-2', 'thirty eight'),
  reveal('discard-2', 'too big'), reveal('check-3', 'twenty three'), reveal('found', 'found it'),
];

describe('visuals', () => {
  it('keeps the offline fixture valid', () => expect(parsePlan(fixture())).toMatchObject({ ok: true }));

  it('computes the search steps itself', () => {
    expect(binarySearchSteps(values, 23).map((s) => [values[s.mid], s.outcome])).toEqual([[16, 'right'], [38, 'left'], [23, 'found']]);
    expect(targetsFor({ component: 'search', values, target: 23 })).toEqual(['check-1', 'discard-1', 'check-2', 'discard-2', 'check-3', 'found']);
  });

  it('accepts only complete, ordered, sorted searches', () => {
    expect(searchPlan(allSteps).ok).toBe(true);
    expect(searchPlan(allSteps.slice(0, 5)).ok).toBe(false);
    expect(searchPlan([reveal('check-1', 'found it'), ...allSteps.slice(1)]).ok).toBe(false);
    expect(searchPlan(allSteps, [8, 3, 12, 16, 23, 38, 56]).ok).toBe(false);
  });

  it('never opens a scene on an empty screen', () => {
    const plan = fixture();
    const speech = new Map(plan.scenes.map((s) => [s.id, {
      sceneId: s.id, audioSrc: 'a.wav', durationSeconds: 12, text: s.narration, alignment: estimateAlignment(s.narration, 12),
      provider: 'test', estimated: true, fingerprint: 'x',
    }]));
    for (const s of compileTimeline(plan, speech, { planHash: 'x' }).scenes) {
      if (s.visual.component === 'bigStat' || !s.events.length) continue;
      if ('heading' in s.visual && !s.events.some((e) => e.targetId === 'heading')) continue;
      expect(Math.min(...s.events.filter((e) => e.action === 'reveal').map((e) => e.frame))).toBeLessThanOrEqual(6);
    }
  });
});

describe('list timing and big numbers', () => {
  const compiled = (events: unknown[]) => {
    const raw = fixture() as unknown as { scenes: unknown[] };
    const narration = 'Here are some things worth knowing first. Rain comes down and then rivers carry it away.';
    const items = [{ id: 'rain', label: 'Rain' }, { id: 'rivers', label: 'Rivers' }];
    raw.scenes[1] = { id: 'list', kicker: 'List', narration, visual: { component: 'list', heading: 'Water', items }, events };
    const parsed = parsePlan(raw);
    if (!parsed.ok) throw new Error(parsed.issues.join());
    const speech = new Map(parsed.plan.scenes.map((s) => [s.id, {
      sceneId: s.id, audioSrc: 'a.wav', durationSeconds: 12, text: s.narration, alignment: estimateAlignment(s.narration, 12),
      provider: 'test', estimated: true, fingerprint: 'x',
    }]));
    return compileTimeline(parsed.plan, speech, { planHash: 'x' }).scenes[1]!.events;
  };

  it('keeps items on their cue when the heading already shows', () => {
    expect(compiled([reveal('rain', 'Rain'), reveal('rivers', 'rivers')])[0]!.frame).toBeGreaterThan(60);
    const [heading, rain] = compiled([reveal('heading', 'worth knowing'), reveal('rain', 'Rain')]);
    expect(heading!.frame).toBeLessThanOrEqual(6);
    expect(rain!.frame).toBeGreaterThan(60);
  });

  it('shrinks only numbers that would not fit', () => {
    expect(fitFontSize('97%', 900, 260)).toBe(260);
    expect(fitFontSize('1,00,00,00,000', 900, 260)).toBeLessThan(120);
  });
});

describe('voice choice', () => {
  it('keeps the voice of the run unless told otherwise', () => {
    const female = { provider: 'elevenlabs', voice: 'female' };
    expect(chooseSpeech({}, female, true)).toEqual(female);
    expect(chooseSpeech({}, { provider: 'say' }, true)).toEqual({ provider: 'say' });
    expect(chooseSpeech({ voice: 'female' }, { provider: 'say' }, true)).toEqual(female);
    expect(chooseSpeech({}, undefined, true)).toEqual({ provider: 'elevenlabs', voice: 'male' });
    expect(chooseSpeech({}, undefined, false)).toEqual({ provider: 'say' });
  });
});

describe('length and captions', () => {
  it('allows 15% either side of the picked length', () => {
    expect(durationRange(30)).toEqual([25.5, 34.5]);
    expect(lengthIssue(fixture(), 30)).toMatch(/words/);
  });

  it('joins a lone last word to the phrase before it', () => {
    const words = 'flow of direct current electricity.'.split(' ').map((text, i) => ({ text, start: i, end: i + 0.9, charStart: 0, charEnd: 0 }));
    expect(groupCaptions(words, 30, 300).at(-1)!.text).toBe('flow of direct current electricity.');
  });
});

describe('scene revision', () => {
  it('refuses a change that makes the video too long, after one repair', async () => {
    const plan = fixture();
    const planner = new GeminiPlanner('key', 'model');
    const scene = plan.scenes[5]!;
    let calls = 0;
    const answer = (narration: string) => {
      (planner as unknown as { call: () => Promise<string> }).call = async () => (calls++, JSON.stringify({ ...scene, narration }));
      return planner.reviseScene(plan, 'takeaway', 'explain more', 60);
    };
    await expect(answer(`${scene.narration} ${'word '.repeat(60)}`)).rejects.toThrow(/words in total/);
    expect(calls).toBe(2);
    await expect(answer(scene.narration)).resolves.toBeTruthy();
  });

  it('cannot change any other scene', async () => {
    const plan = fixture();
    const planner = new GeminiPlanner('key', 'model');
    const changed = { ...plan.scenes[5]!, id: 'sneaky', kicker: 'Changed' };
    (planner as unknown as { call: () => Promise<string> }).call = async () => JSON.stringify(changed);
    const next = await planner.reviseScene(plan, 'takeaway', 'change the kicker', 60);
    expect(next.scenes[5]).toMatchObject({ id: 'takeaway', kicker: 'Changed' });
    expect(next.scenes.slice(0, 5)).toEqual(plan.scenes.slice(0, 5));
  });
});
