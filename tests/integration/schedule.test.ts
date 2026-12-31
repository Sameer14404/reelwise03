import './setup';
import { expect, it, vi } from 'vitest';
import { DELETE as DISCONNECT } from '@/app/api/instagram/connection/route';
import { DELETE, GET, PATCH, POST } from '@/app/api/projects/[id]/publish/route';
import { newId } from '@/src/contracts/ids';
import { projectStatus } from '@/src/contracts/project';
import { database } from '@/src/db/client';
import { settlePosts } from '@/src/domain/posts';
import { findProject, listProjects } from '@/src/domain/projects';
import { launched } from './launched';
import { accountId, approved, call, connect, flags, meta, posting, run, soon } from './publish-helpers';
import { count, people } from './storyboard-helpers';

vi.mock('@/src/workflows/launch', () => import('./launched'));
vi.mock('next/server', () => ({ after: () => {} }));

it('keeps a schedule, lets the person change it, and posts it once when its time comes', async () => {
  const { id, videoId } = await approved();
  await connect();
  const { data } = await call(POST, id, { videoId, accountId, caption: 'Rain', schedule: soon() });
  const { id: postId } = data.post!;
  expect([data.post!.state, launched.length, (await flags(id)).scheduled]).toEqual(['scheduled', 0, true]);
  const later = soon(120);
  const change = { postId, expectedRevision: 1, caption: 'More rain', schedule: later };
  expect((await call(PATCH, id, change)).data.post).toMatchObject({ caption: 'More rain', schedule: later, revision: 2 });
  expect((await call(PATCH, id, change)).error.code).toBe('REVISION_CONFLICT');
  await settlePosts();
  expect(launched).toEqual([]);

  // Work on the project goes on; the schedule keeps its own video.
  await database().collection<{ _id: string }>('projects').updateOne({ _id: id }, { $set: { video: { id: newId('vid'), seconds: 30, approved: false } } });
  await database().collection('publishIntents').updateOne({ projectId: id }, { $set: { 'schedule.at': new Date(Date.now() - 60_000) } });
  await Promise.all([settlePosts(), settlePosts(), settlePosts()]);
  expect(launched).toHaveLength(1);
  expect((await call(DELETE, id, { postId, expectedRevision: 2 })).error.code).toBe('REVISION_CONFLICT');
  await run();
  expect(meta.online.map((p) => p.caption)).toEqual(['More rain']);
  expect((await call(GET, id)).data.post!.video.id).toBe(videoId);
});

it('lets the caption be corrected in the last minutes, but not the time', async () => {
  const { id, videoId } = await approved();
  await connect();
  const { data } = await call(POST, id, { videoId, accountId, caption: 'Rian', schedule: soon() });
  // Time went by: two minutes are left.
  const near = soon(2);
  await database().collection('publishIntents').updateOne({ projectId: id }, { $set: { schedule: { ...near, at: new Date(near.at) } } });
  const change = { postId: data.post!.id, expectedRevision: 1, caption: 'Rain', schedule: near };
  expect((await call(PATCH, id, { ...change, schedule: soon(3) })).error.message).toContain('5 minutes');
  expect((await call(PATCH, id, { ...change, caption: 'x'.repeat(2201) })).error.message).toContain('too long');
  expect((await call(PATCH, id, change)).data.post).toMatchObject({ state: 'scheduled', caption: 'Rain', schedule: near, revision: 2 });
});

it('cancels a schedule, posts it early, and does not post hours late', async () => {
  const { id, videoId } = await approved();
  await connect();
  const plan = async () => (await call(POST, id, { videoId, accountId, caption: 'Rain', schedule: soon() })).data.post!;
  const first = await plan();
  expect((await call(DELETE, id, { postId: first.id, expectedRevision: 1 })).data.post).toBeNull();
  expect(await flags(id)).toMatchObject({ scheduled: false, ready: true });
  await plan();
  await database().collection('publishIntents').updateOne({ projectId: id, state: 'scheduled' }, { $set: { 'schedule.at': new Date(Date.now() - 20 * 60_000) } });
  await settlePosts();
  const late = (await call(GET, id)).data.post!;
  expect([late.problem!.kind, launched.length]).toEqual(['late', 0]);
  const third = await plan();
  expect((await call(PATCH, id, { postId: third.id, expectedRevision: 1, caption: 'Now', schedule: null })).data.post!.state).toBe('sending');
  await run();
  expect(meta.online.map((p) => p.caption)).toEqual(['Now']);
});

it('stops schedules when the account goes, and keeps them when the same one signs in again', async () => {
  const { id, videoId } = await approved();
  await connect();
  await call(POST, id, { videoId, accountId, caption: '', schedule: soon() });
  await connect();
  expect((await call(GET, id)).data.post!.state).toBe('scheduled');
  meta.accounts = [{ id: '2', username: 'other' }];
  await connect();
  expect((await call(GET, id)).data.post).toMatchObject({ state: 'failed', problem: { title: 'The schedule was stopped' } });
  expect((await call(DISCONNECT, id)).data).toMatchObject({ state: 'none' });
  expect(await count('instagramConnections', {})).toBe(0);
});

it('offers a newer version after an older one was posted', async () => {
  const { id } = await posting();
  await run();
  await database().collection<{ _id: string }>('projects').updateOne({ _id: id }, { $set: { video: { id: newId('vid'), seconds: 30, approved: true } } });
  expect((await call(GET, id)).data).toMatchObject({ post: null, earlier: { permalink: 'https://www.instagram.com/reel/media1/' } });
});

it('warns on the dashboard when a scheduled post cannot go out, until the person signs in again', async () => {
  const { id, videoId } = await approved();
  await connect();
  await call(POST, id, { videoId, accountId, caption: '', schedule: soon() });
  const listed = async () => (await listProjects(people.asha, 'needs_attention', 50)).projects.some((p) => p.id === id);
  expect(await listed()).toBe(false);
  // Another post finds out that the login ended.
  await posting();
  meta.fail('create', 190);
  await run();
  expect([projectStatus((await findProject(people.asha, id))!), await listed()]).toEqual(['attention', true]);
  await connect();
  expect([projectStatus((await findProject(people.asha, id))!), await listed()]).toEqual(['scheduled', false]);
});
