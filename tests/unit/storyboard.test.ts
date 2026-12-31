import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { StoryboardSaver } from '@/components/storyboard/storyboard-saver';
import { findPhrase, parsePlan, validatePlanSemantics, type Plan, type Scene } from '@/src/contracts/plan';
import { previewTimeline } from '@/src/contracts/scene-preview';
import { changedScenes, factsNow, narrationProblem, planChanged, readyPlan, recue, undoChange, type StoryboardView } from '@/src/contracts/storyboard';
import { geminiJson } from '@/src/providers/gemini';
import { GeminiPlanner } from '@/src/providers/planner';

const flow: Scene = {
  id: 'rain', kicker: 'Rain', narration: 'First the sun heats the sea. Then clouds form high up. Finally rain falls down.',
  visual: { component: 'flow', steps: [{ id: 'a', label: 'Sun' }, { id: 'b', label: 'Clouds' }, { id: 'c', label: 'Rain' }] },
  events: [['a', 'the sun heats'], ['b', 'clouds form'], ['c', 'rain falls']].map(([targetId, phrase]) => ({ targetId: targetId!, action: 'reveal', cue: { phrase: phrase!, occurrence: 1 }, offsetMs: 0 })),
};
const scene = (id: string, narration = 'This is a whole sentence about something.'): Scene => ({
  id, kicker: id, narration, visual: { component: 'title', heading: 'Hello' }, events: [],
});
const plan = (...scenes: Scene[]): Plan => ({ schemaVersion: 1, title: 'T', audience: '', learningObjective: 'x', voicePreset: 'female', scenes });
const positions = (s: Scene) => s.events.map((e) => findPhrase(s.narration, e.cue.phrase, e.cue.occurrence));

describe('cues after an edit', () => {
  it('leaves cues that still work alone', () => expect(recue(flow)).toEqual(flow));
  it('uses the label when it is spoken, and otherwise a spot between its neighbours', () => {
    const next = recue({ ...flow, narration: 'First the sun heats the sea. Vapour cools a lot and gathers. At last, there is rain for everyone.' });
    const [a, b, c] = positions(next);
    expect(a).toBe(6);
    expect(b).toBeGreaterThan(a!);
    expect(c).toBeGreaterThan(b!);
    expect(next.narration.slice(c)).toMatch(/^rain for everyone/);
  });
  it('always gives a plan that can be made, whatever was typed', () => {
    for (const narration of ['aaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', 'the the the the the the the the the', 'x'.repeat(1400), '  नमस्ते दुनिया, यह एक वाक्य है।  ']) {
      expect(readyPlan(plan({ ...flow, narration }, scene('b'), scene('c')))).toMatchObject({ ok: true });
    }
  });
  it('keeps the steps of a search in order', () => {
    const search: Scene = {
      id: 'find', kicker: 'Find', narration: 'We check twenty, drop the left, check forty, and it is found.',
      visual: { component: 'search', values: [10, 20, 40], target: 40 },
      events: [['check-1', 'check twenty'], ['discard-1', 'drop the left'], ['check-2', 'check forty'], ['found', 'it is found']].map(([targetId, phrase]) => ({ targetId: targetId!, action: 'reveal', cue: { phrase: phrase!, occurrence: 1 }, offsetMs: 0 })),
    };
    expect(validatePlanSemantics(plan(search))).toEqual([]);
    const mixed = recue({ ...search, narration: 'In the end it is found, after we check forty, drop the left, and check twenty again.' });
    expect(validatePlanSemantics(plan(mixed))).toEqual([]);
  });
});

it('undoes only what the AI did', () => {
  const before = plan(scene('a'), scene('b'), scene('c'));
  const after = plan(scene('a'), scene('b', 'The AI wrote this sentence here.'), scene('c'));
  expect(changedScenes(before, after)).toEqual(['b']);
  const now = plan(scene('a', 'I typed this after the change was made.'), after.scenes[1]!, scene('c'));
  expect(undoChange(before, after, now).scenes.map((s) => s.narration)).toEqual([now.scenes[0]!.narration, before.scenes[1]!.narration, before.scenes[2]!.narration]);
});

it('sees that scenes were moved or removed, and undoes it', () => {
  const [a, b, c] = [scene('a'), scene('b'), scene('c')];
  const before = plan(a, b, c);
  expect(planChanged(before, plan(a, b, c))).toBe(false);
  for (const after of [plan(a, c, b), plan(a, b)]) {
    expect(planChanged(before, after)).toBe(true);
    expect(undoChange(before, after, after)).toEqual(before);
  }
});

it('forgets a finding when its scene changes, and only then', () => {
  const [a, b] = [scene('a'), scene('b')];
  const facts = { checked: [a, b], findings: [{ sceneId: 'a', claim: 'c', problem: 'p', fix: 'f' }] };
  expect(factsNow(facts, plan(a, b))).toEqual({ findings: facts.findings, current: true });
  expect(factsNow(facts, plan(a, scene('b', 'Another whole sentence here.')))).toEqual({ findings: facts.findings, current: false });
  expect(factsNow(facts, plan(scene('a', 'Another whole sentence here.'), b))).toEqual({ findings: [], current: false });
});

it('keeps a finding when only the cues were repaired', () => {
  const typed = { ...flow, narration: 'Something else entirely is said in this scene. ' };
  const facts = { checked: [typed], findings: [{ sceneId: flow.id, claim: 'c', problem: 'p', fix: 'f' }] };
  expect(factsNow(facts, plan(recue(typed)))).toEqual({ findings: facts.findings, current: true });
});

it('can play any scene that is long enough, also with an edited narration', () => {
  for (const narration of [flow.narration, 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', 'one two three four five '.repeat(58), '  Nothing here matches any label at all.  ']) {
    const timeline = previewTimeline({ ...flow, narration });
    expect(timeline.scenes[0]!.events).toHaveLength(3);
    expect(timeline.totalFrames).toBeGreaterThan(60);
  }
});

it('explains narration that cannot be used', () => {
  expect(narrationProblem('  ')).toMatch(/Write what/);
  expect(narrationProblem('Short.')).toMatch(/too short/);
  expect(narrationProblem('x'.repeat(1401))).toMatch(/by 1 character to/);
  expect(narrationProblem(flow.narration)).toBeNull();
});

describe('the AI', () => {
  afterEach(() => vi.unstubAllGlobals());
  it('reads an answer that arrives in pieces, also when a piece is cut in half', async () => {
    const line = (part: object) => `data: ${JSON.stringify({ candidates: [{ content: { parts: [part] } }] })}\r\n\r\n`;
    const bytes = new TextEncoder().encode(line({ text: 'thinking', thought: true }) + line({ text: '{"a":' }) + line({ text: '"é"}' }));
    const body = new ReadableStream({
      start(c) {
        for (let i = 0; i < bytes.length; i += 7) c.enqueue(bytes.slice(i, i + 7));
        c.close();
      },
    });
    vi.stubGlobal('fetch', async () => new Response(body));
    const onText = vi.fn();
    expect(await geminiJson({ apiKey: 'k', model: 'm' }, 'p', { onText })).toBe('{"a":"é"}');
    expect(onText.mock.calls).toEqual([['{"a":'], ['{"a":"é"}']]);
  });

  it('can change the whole storyboard and says what it did', async () => {
    const parsed = parsePlan(JSON.parse(readFileSync('tests/fixtures/water-cycle.plan.json', 'utf8')));
    if (!parsed.ok) throw new Error('bad fixture');
    const planner = new GeminiPlanner('key', 'model');
    const changed = structuredClone(parsed.plan);
    changed.scenes[0]!.kicker = 'New';
    (planner as unknown as { call: () => Promise<string> }).call = async () => JSON.stringify({ ...changed, title: 'Sneaky', voicePreset: 'other', summary: 'I changed the first title.' });
    const result = await planner.change(parsed.plan, 'change it', 60);
    expect(result.summary).toBe('I changed the first title.');
    expect(result.plan).toEqual({ ...changed });
    expect(changedScenes(parsed.plan, result.plan)).toEqual([changed.scenes[0]!.id]);
  });
});

describe('saving', () => {
  let server: StoryboardView;
  let mode: 'ok' | 'lost-reply';
  const view = (revision: number, a: string, b: string): StoryboardView => ({
    revision, asOf: revision, plan: plan(scene('a', a), scene('b', b)), targetSeconds: 60, voicePreset: 'female', pending: null, facts: null, outdated: false, approved: false,
  });
  const texts = () => server.plan.scenes.map((s) => s.narration);
  beforeEach(() => {
    vi.useFakeTimers();
    [server, mode] = [view(1, 'A', 'B'), 'ok'];
    vi.stubGlobal('fetch', async (_: string, init: RequestInit) => {
      const { expectedRevision, changes } = JSON.parse(init.body as string) as { expectedRevision: number; changes: Record<string, string> };
      if (expectedRevision !== server.revision) return Response.json({ error: { code: 'REVISION_CONFLICT', message: 'x', details: { current: server } } }, { status: 409 });
      const [a, b] = texts();
      server = view(server.revision + 1, changes.a ?? a!, changes.b ?? b!);
      if (mode === 'lost-reply') throw new TypeError('lost');
      return Response.json({ data: server });
    });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });
  const pause = () => vi.advanceTimersByTimeAsync(1000);

  it('saves after a pause, and what is typed during a save', async () => {
    const saver = new StoryboardSaver('/s', server);
    saver.edit('a', 'A1');
    const saving = saver.flush();
    saver.edit('b', 'B1');
    await saving;
    await pause();
    expect([texts(), saver.read().save.kind]).toEqual([['A1', 'B1'], 'saved']);
  });
  it('combines different scenes from two tabs without asking', async () => {
    const saver = new StoryboardSaver('/s', server);
    server = view(2, 'A', 'Theirs');
    saver.edit('a', 'Mine');
    await pause();
    expect([texts(), saver.read().text, saver.read().save.kind]).toEqual([['Mine', 'Theirs'], { a: 'Mine', b: 'Theirs' }, 'saved']);
  });
  it.each(['mine', 'theirs'] as const)('asks when both changed the same scene: %s', async (keep) => {
    const saver = new StoryboardSaver('/s', server);
    server = view(2, 'Theirs', 'B');
    saver.edit('a', 'Mine');
    await pause();
    expect(saver.read().save).toEqual({ kind: 'conflict', theirs: { a: 'Theirs' } });
    saver.adopt(server);
    expect(saver.read().save.kind).toBe('conflict');
    saver.resolve(keep);
    await pause();
    expect([texts()[0], saver.read().text.a, saver.read().save.kind]).toEqual(keep === 'mine' ? ['Mine', 'Mine', 'saved'] : ['Theirs', 'Theirs', 'saved']);
  });
  it('sees no conflict with its own save when the answer was lost', async () => {
    const saver = new StoryboardSaver('/s', server);
    mode = 'lost-reply';
    saver.edit('a', 'A1');
    await pause();
    expect(saver.read().save.kind).toBe('failed');
    mode = 'ok';
    saver.edit('a', 'A');
    await pause();
    expect([texts()[0], saver.read().text.a, saver.read().save.kind]).toEqual(['A', 'A', 'saved']);
  });
  it('does not send text that is too long', async () => {
    const saver = new StoryboardSaver('/s', server);
    saver.edit('a', 'x'.repeat(1401));
    await pause();
    expect([saver.read().save.kind, server.revision]).toEqual(['invalid', 1]);
  });
  it('ignores an answer older than what it has', () => {
    const saver = new StoryboardSaver('/s', view(5, 'New', 'B'));
    saver.adopt(view(4, 'Old', 'B'));
    expect(saver.read().text.a).toBe('New');
  });
  it('keeps an approval when the Back button brings an older view of the same revision', () => {
    const first = view(1, 'A', 'B');
    const saver = new StoryboardSaver('/s', first);
    saver.adopt({ ...first, asOf: 2, approved: true });
    saver.adopt(first);
    expect(saver.read().board.approved).toBe(true);
    saver.adopt({ ...first, asOf: 3, approved: false });
    expect(saver.read().board.approved).toBe(false);
  });
  it('says when saving brought in something the user has not seen', async () => {
    const saver = new StoryboardSaver('/s', server);
    saver.edit('a', 'Mine');
    expect(await saver.settle()).toBe('ready');
    server = view(3, 'Mine', 'Theirs');
    saver.edit('a', 'Mine again');
    expect(await saver.settle()).toBe('changed');
    expect(texts()).toEqual(['Mine again', 'Theirs']);
    // Now it is on the screen, so trying again works.
    expect(await saver.settle()).toBe('ready');
  });
});
