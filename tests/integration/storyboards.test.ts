import './setup';
import { randomUUID } from 'node:crypto';
import { expect, it, vi } from 'vitest';
import { POST as CANCEL } from '@/app/api/projects/[id]/storyboard/cancel/route';
import { GET, POST } from '@/app/api/projects/[id]/storyboard/route';
import { database } from '@/src/db/client';
import { createProject, deleteProject, findProject } from '@/src/domain/projects';
import { answer, background, call, count, idea, people, plan, work, written } from './storyboard-helpers';

vi.mock('next/server', () => ({ after: (task: () => Promise<void>) => void background.push(task) }));

it('writes one storyboard in the background, however often it is asked', async () => {
  const id = await idea();
  answer(plan);
  const replies = await Promise.all([1, 2, 3].map(() => call(POST, id, { replace: false })));
  expect(replies.map((r) => r.status).sort()).toEqual([200, 200, 202]);
  expect(background).toHaveLength(1);
  expect((await call(GET, id)).data).toMatchObject({ board: null, job: { stage: 'idea' }, failed: null });
  expect((await findProject(people.asha, id))!.activeJobId).toBeTruthy();
  await work();
  expect((await call(GET, id)).data).toMatchObject({ board: { revision: 1, plan: { title: plan.title }, outdated: false, approved: false, pending: null }, job: null });
  expect(await findProject(people.asha, id)).toMatchObject({ activeJobId: null, hasStoryboard: true });
  expect((await call(POST, id, { replace: false })).status).toBe(200);
  expect(background).toHaveLength(0);
});

it('needs a topic', async () => {
  const { id } = await createProject(people.asha, randomUUID());
  expect(await call(POST, id, { replace: false })).toMatchObject({ status: 422, error: { code: 'INVALID_DRAFT' } });
});

it('reports a failure without details, and can be tried again', async () => {
  const id = await idea();
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.stubGlobal('fetch', async () => new Response('secret detail', { status: 500 }));
  await call(POST, id, { replace: false });
  await work();
  const { data } = await call(GET, id);
  expect(data).toMatchObject({ board: null, job: null, failed: expect.stringMatching(/try again/) });
  expect(JSON.stringify([data, log.mock.calls])).not.toContain('secret');
  answer(plan);
  expect((await call(POST, id, { replace: false })).status).toBe(202);
  await work();
  expect((await call(GET, id)).data).toMatchObject({ failed: null, board: { revision: 1 } });
});

it('stores nothing after a cancel or a delete', async () => {
  const id = await idea();
  answer(plan);
  await call(POST, id, { replace: false });
  expect((await call(CANCEL, id)).data).toEqual({ board: null, job: null, failed: null });
  await work();
  expect((await call(GET, id)).data.board).toBeNull();

  await call(POST, id, { replace: false });
  const { revision } = (await findProject(people.asha, id))!;
  await deleteProject(people.asha, id, revision);
  await work();
  expect(await count('storyboards', { _id: id as never })).toBe(0);
  expect(await count('jobs', { projectId: id })).toBe(0);
});

it('gives up on a task that got stuck', async () => {
  const id = await idea();
  answer(plan);
  await call(POST, id, { replace: false });
  await database().collection('jobs').updateOne({ projectId: id }, { $set: { expiresAt: new Date(0) } });
  expect((await call(GET, id)).data).toMatchObject({ job: null, failed: expect.any(String) });
  expect((await findProject(people.asha, id))!.activeJobId).toBeNull();
});

it('can write again when ending the last task stopped halfway', async () => {
  const id = await written();
  const job = (await database().collection('jobs').findOne({ projectId: id }))!;
  await database().collection('projects').updateOne({ _id: id as never }, { $set: { activeJobId: job._id } });
  answer({ ...plan, title: 'Second' });
  expect((await call(POST, id, { replace: true })).status).toBe(202);
  await work();
  expect((await call(GET, id)).data).toMatchObject({ job: null, board: { revision: 2, plan: { title: 'Second' } } });
});

it('replaces only when asked, and keeps the old one if that fails', async () => {
  const id = await written();
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.stubGlobal('fetch', async () => new Response('', { status: 500 }));
  expect((await call(POST, id, { replace: true })).status).toBe(202);
  await work();
  expect((await call(GET, id)).data).toMatchObject({ failed: expect.any(String), board: { revision: 1 } });
  answer({ ...plan, title: 'Second' });
  await call(POST, id, { replace: true });
  await work();
  expect((await call(GET, id)).data).toMatchObject({ failed: null, board: { revision: 2, plan: { title: 'Second' }, approved: false } });
});

it('limits how many storyboards one person can make', async () => {
  const id = await written();
  let last = await call(POST, id, { replace: true });
  for (let i = 0; i < 12 && last.status !== 429; i++) {
    await call(CANCEL, id);
    last = await call(POST, id, { replace: true });
  }
  expect(last).toMatchObject({ status: 429, error: { message: expect.stringMatching(/a lot of storyboards/) } });
});
