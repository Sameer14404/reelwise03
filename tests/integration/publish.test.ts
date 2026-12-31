import './setup';
import { expect, it, vi } from 'vitest';
import { DELETE as DISCONNECT } from '@/app/api/instagram/connection/route';
import { POST as RESOLVE } from '@/app/api/projects/[id]/publish/resolve/route';
import { GET, POST } from '@/app/api/projects/[id]/publish/route';
import { database } from '@/src/db/client';
import { deleteProject, findProject } from '@/src/domain/projects';
import { launched } from './launched';
import { accountId, approved, call, connect, flags, meta, posting, run } from './publish-helpers';
import { answer, count, people } from './storyboard-helpers';

vi.mock('@/src/workflows/launch', () => import('./launched'));
vi.mock('next/server', () => ({ after: () => {} }));

it('posts the approved video and shows where it is', async () => {
  const { id, videoId, state } = await posting();
  expect([state.post!.state, (await flags(id)).post, (await flags(id)).ready]).toEqual(['sending', 'posting', false]);
  await run();
  const { data: done } = await call(GET, id);
  expect(done.post).toMatchObject({ state: 'published', username: 'learnwithreelwise', permalink: 'https://www.instagram.com/reel/media1/', video: { id: videoId } });
  expect(meta.names()).toEqual(['token', 'accounts', 'create', 'upload', 'status', 'status', 'publish', 'link']);
  const create = meta.calls.find((c) => c.name === 'create')!;
  expect(Object.fromEntries(create.params)).toEqual({ media_type: 'REELS', upload_type: 'resumable', caption: 'Rain. #water', thumb_offset: '6000' });
  expect(meta.calls.find((c) => c.name === 'upload')).toMatchObject({ authorization: 'OAuth fake-token-of-asha', bytes: 13 });
  expect(meta.calls.slice(2).every((c) => !c.params.has('access_token'))).toBe(true);
  expect(await flags(id)).toMatchObject({ published: true, ready: false, post: null });
  expect((await call(POST, id, { videoId, accountId, caption: '', schedule: null })).error.code).toBe('ALREADY_PUBLISHED');
});

it('makes one post from a double click', async () => {
  const { id, videoId } = await approved();
  await connect();
  const press = () => call(POST, id, { videoId, accountId, caption: 'Rain', schedule: null });
  const replies = await Promise.all([press(), press(), press()]);
  expect(replies.map((r) => r.status)).toEqual([200, 200, 200]);
  await run();
  expect([meta.online.length, await count('publishIntents', { projectId: id })]).toEqual([1, 1]);
});

it('tries again only while nothing can be online yet', async () => {
  const { id } = await posting();
  meta.fail('create', 2, undefined, 500);
  meta.next.upload = [{ silent: true }];
  await run();
  expect((await call(GET, id)).data.post!.state).toBe('published');
  expect(meta.names().filter((n) => n === 'create')).toHaveLength(3);
  expect(meta.online).toHaveLength(1);
});

it('finds a post whose confirmation got lost, instead of posting twice', async () => {
  const { id } = await posting();
  meta.next.publish = [{ silent: true }];
  await run();
  const { data } = await call(GET, id);
  expect(data.post).toMatchObject({ state: 'published', permalink: 'https://www.instagram.com/reel/media1/' });
  expect(meta.names().filter((n) => n === 'publish')).toHaveLength(1);
});

it('asks the person when nobody can say whether it was posted', async () => {
  const { id, videoId } = await posting();
  meta.next.publish = [{ status: 500, body: { error: { code: 1 } } }];
  await run();
  const { data } = await call(GET, id);
  expect(data.post!.state).toBe('unknown');
  expect((await flags(id)).post).toBe('trouble');
  // Nothing can be sent until that is settled, and the login stays.
  await call(POST, id, { videoId, accountId, caption: '', schedule: null });
  const title = (await findProject(people.asha, id))!.title;
  expect((await call(DISCONNECT, id)).error).toMatchObject({ code: 'CONNECTION_BUSY', message: expect.stringContaining(`“${title}”`) });
  expect(launched).toEqual([]);
  const settle = (answer: string) => call(RESOLVE, id, { postId: data.post!.id, answer });
  expect((await settle('check')).data.post!.state).toBe('posting');
  await run();
  expect((await settle('not_posted')).data.post).toBeNull();
  expect(meta.names().filter((n) => n === 'publish')).toHaveLength(1);
  // A late "yes" from another tab changes nothing.
  expect((await settle('posted')).data.post).toBeNull();
  await call(POST, id, { videoId, accountId, caption: '', schedule: null });
  await run();
  expect((await call(GET, id)).data.post!.state).toBe('published');
});

it('stops when the video is deleted, but not in the middle of posting', async () => {
  const { id } = await posting();
  await database().collection('publishIntents').updateOne({ projectId: id }, { $set: { state: 'posting' } });
  await expect(deleteProject(people.asha, id, 1)).rejects.toMatchObject({ code: 'PROJECT_BUSY' });
  await database().collection('publishIntents').updateOne({ projectId: id }, { $set: { state: 'sending' } });
  await deleteProject(people.asha, id, 1);
  await run();
  expect([meta.online.length, await count('publishIntents', { projectId: id })]).toEqual([0, 0]);
});
