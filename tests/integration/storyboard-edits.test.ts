import './setup';
import { expect, it, vi } from 'vitest';
import { POST as APPROVE } from '@/app/api/projects/[id]/storyboard/approve/route';
import { POST as CANCEL } from '@/app/api/projects/[id]/storyboard/cancel/route';
import { POST as FACTS } from '@/app/api/projects/[id]/storyboard/facts/route';
import { PATCH as DECIDE, POST as CHANGE } from '@/app/api/projects/[id]/storyboard/changes/route';
import { GET, PATCH, POST } from '@/app/api/projects/[id]/storyboard/route';
import { database } from '@/src/db/client';
import { saveDraft } from '@/src/domain/drafts';
import { answer, background, call, people, plan, type Handler, written } from './storyboard-helpers';

vi.mock('next/server', () => ({ after: (task: () => Promise<void>) => void background.push(task) }));

it('saves narration, repeats safely, and reports a change from another tab', async () => {
  const id = await written();
  const scene = plan.scenes[0]!.id;
  const save = (expectedRevision: number, text: string) => call(PATCH, id, { expectedRevision, changes: { [scene]: text } });
  expect((await save(1, 'typed ')).data).toMatchObject({ revision: 2 });
  expect((await save(1, 'typed ')).data).toMatchObject({ revision: 2 });
  const late = await save(1, 'other');
  expect(late).toMatchObject({ status: 409, error: { code: 'REVISION_CONFLICT', details: { current: { revision: 2 } } } });
  expect(late.error.details.current.plan.scenes[0].narration).toBe('typed ');
  // Too short to be made into a video.
  expect(await call(APPROVE, id, { expectedRevision: 2 })).toMatchObject({ status: 422 });
});

it('changes one scene, then keeps or undoes it', async () => {
  const id = await written();
  const scene = plan.scenes[1]!;
  answer({ ...scene, kicker: 'Simpler', summary: 'I made it simpler.' });
  const ask = (expectedRevision: number) => call(CHANGE, id, { expectedRevision, instruction: 'Simpler', sceneId: scene.id });
  const changed = await ask(1);
  expect(changed.data).toMatchObject({ summary: 'I made it simpler.', board: { revision: 2, pending: { sceneIds: [scene.id], instruction: 'Simpler' } } });
  expect((await call(DECIDE, id, { expectedRevision: 1, keep: false })).status).toBe(409);
  const undone = await call(DECIDE, id, { expectedRevision: 2, keep: false });
  expect(undone.data).toMatchObject({ revision: 3, pending: null });
  expect(undone.data.plan).toEqual(plan);

  await ask(3);
  const kept = await call(DECIDE, id, { expectedRevision: 4, keep: true });
  expect(kept.data).toMatchObject({ pending: null });
  expect(kept.data.plan.scenes[1].kicker).toBe('Simpler');
  expect((await call(CHANGE, id, { expectedRevision: 5, instruction: 'x', sceneId: 'nope' })).status).toBe(404);

  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.stubGlobal('fetch', async () => new Response('secret', { status: 500 }));
  expect(await ask(5)).toMatchObject({ status: 503, error: { code: 'AI_UNAVAILABLE' } });
  expect((await call(GET, id)).data.board.revision).toBe(5);
});

it('moves scenes when asked, and can undo it', async () => {
  const id = await written();
  const ids = (board: { plan: typeof plan }) => board.plan.scenes.map((s) => s.id);
  const [first, second, ...rest] = plan.scenes;
  answer({ ...plan, scenes: [second, first, ...rest], summary: 'I swapped them.' });
  const { data } = await call(CHANGE, id, { expectedRevision: 1, instruction: 'Swap the first two scenes' });
  expect(data.board).toMatchObject({ revision: 2, pending: { summary: 'I swapped them.' } });
  expect(ids(data.board).slice(0, 2)).toEqual([second!.id, first!.id]);
  const undone = await call(DECIDE, id, { expectedRevision: 2, keep: false });
  expect(ids(undone.data)).toEqual(plan.scenes.map((s) => s.id));
});

it('does not claim to undo a change that was approved in another tab', async () => {
  const id = await written();
  const scene = plan.scenes[1]!;
  answer({ ...scene, kicker: 'Simpler', summary: 'x' });
  await call(CHANGE, id, { expectedRevision: 1, instruction: 'Simpler', sceneId: scene.id });
  await call(APPROVE, id, { expectedRevision: 2 });
  const undo = await call(DECIDE, id, { expectedRevision: 2, keep: false });
  expect(undo).toMatchObject({ status: 409, error: { details: { current: { approved: true, pending: null } } } });
  expect(await call(DECIDE, id, { expectedRevision: 2, keep: true })).toMatchObject({ status: 200, data: { approved: true } });
});

it('locks the approved version, which later edits do not change', async () => {
  const id = await written();
  const scene = plan.scenes[0]!;
  const both = await Promise.all([1, 2].map(() => call(APPROVE, id, { expectedRevision: 1 })));
  expect(both.map((r) => r.data.approved)).toEqual([true, true]);
  expect((await call(APPROVE, id, { expectedRevision: 1 })).data.approved).toBe(true);
  const board = (await database().collection('storyboards').findOne({ _id: id as never }))!;
  const read = () => database().collection('approvals').findOne({ _id: board.approval.id });
  const before = await read();
  expect(before).toMatchObject({ storyboardRevision: 1, voicePreset: 'female', targetSeconds: 60 });

  const edited = await call(PATCH, id, { expectedRevision: 1, changes: { [scene.id]: `${scene.narration} And more words.` } });
  expect(edited.data.approved).toBe(false);
  expect(await read()).toEqual(before);
  expect(await call(APPROVE, id, { expectedRevision: 1 })).toMatchObject({ status: 409 });
  expect((await call(APPROVE, id, { expectedRevision: 2 })).data.approved).toBe(true);
  // Another narrator needs a new approval; another topic makes the storyboard out of date.
  await saveDraft(people.asha, id, 1, { voicePreset: 'male' });
  expect((await call(GET, id)).data.board).toMatchObject({ approved: false, outdated: false, voicePreset: 'male' });
  await saveDraft(people.asha, id, 2, { topic: 'What is snow?' });
  expect((await call(GET, id)).data.board.outdated).toBe(true);
});

it('checks facts without changing the storyboard, and forgets a finding once its scene changes', async () => {
  const id = await written();
  const scene = plan.scenes[0]!;
  const finding = { sceneId: scene.id, claim: 'a', problem: 'b', fix: 'c' };
  await call(APPROVE, id, { expectedRevision: 1 });
  answer({ findings: [finding, { ...finding, sceneId: 'made-up' }] });
  expect((await call(FACTS, id, { expectedRevision: 1 })).data).toMatchObject({ revision: 1, approved: true, facts: { findings: [finding], current: true } });
  expect((await call(FACTS, id, { expectedRevision: 9 })).status).toBe(409);
  const edited = await call(PATCH, id, { expectedRevision: 1, changes: { [scene.id]: `${scene.narration} More.` } });
  expect(edited.data.facts).toEqual({ findings: [], current: false });

  vi.spyOn(console, 'error').mockImplementation(() => {});
  answer({ nonsense: true });
  expect(await call(FACTS, id, { expectedRevision: 2 })).toMatchObject({ status: 503, error: { code: 'AI_UNAVAILABLE' } });
});

it('is private', async () => {
  const id = await written();
  const calls: [Handler, object | undefined][] = [
    [GET, undefined], [POST, { replace: true }], [PATCH, { expectedRevision: 1, changes: {} }], [CANCEL, {}],
    [CHANGE, { expectedRevision: 1, instruction: 'x' }], [DECIDE, { expectedRevision: 1, keep: true }], [APPROVE, { expectedRevision: 1 }], [FACTS, { expectedRevision: 1 }],
  ];
  for (const [handler, body] of calls) {
    expect((await call(handler, id, body, people.ravi)).status).toBe(404);
    expect((await call(handler, id, body, null)).status).toBe(401);
  }
});
