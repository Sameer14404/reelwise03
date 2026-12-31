import './setup';
import { Collection } from 'mongodb';
import { expect, it, vi } from 'vitest';
import { POST as RESOLVE } from '@/app/api/projects/[id]/publish/resolve/route';
import { GET } from '@/app/api/projects/[id]/publish/route';
import { database } from '@/src/db/client';
import { settlePosts } from '@/src/domain/posts';
import { listProjects } from '@/src/domain/projects';
import { launched } from './launched';
import { call, connect, flags, logged, meta, posting, row, run } from './publish-helpers';
import { people } from './storyboard-helpers';

vi.mock('@/src/workflows/launch', () => import('./launched'));
vi.mock('next/server', () => ({ after: () => {} }));

it.each([['create', 190, undefined, 'signin'], ['publish', 9, 2207042, 'limit'], ['create', 25, 2207050, 'account'], ['create', 352, 2207026, 'rejected'], ['publish', 24, 2207008, 'temporary']] as const)('says what went wrong in words when %s fails with %s/%s', async (name, code, sub, kind) => {
  const { id } = await posting();
  meta.fail(name, code, sub);
  await run();
  const { data } = await call(GET, id);
  expect([data.post!.state, data.post!.problem!.kind]).toEqual(['failed', kind]);
  expect(data.post!.problem!.message).toContain('Nothing was posted');
  expect(data.connection.state).toBe(kind === 'signin' ? 'expired' : 'connected');
  expect((await listProjects(people.asha, 'needs_attention', 50)).projects.map((p) => p.id)).toContain(id);
  // Connecting again, or going back, leads to the form with the caption.
  if (kind === 'signin') await connect();
  else await call(RESOLVE, id, { postId: data.post!.id, answer: 'dismiss' });
  const { data: after } = await call(GET, id);
  expect([after.post, after.caption, after.connection.state]).toEqual([null, 'Rain. #water', 'connected']);
  expect((await flags(id)).ready).toBe(true);
  expect(meta.online).toEqual([]);
  expect(logged.join()).not.toMatch(/secret text|fake-token/);
});

it('recovers when the process dies', async () => {
  const died = { $set: { expiresAt: new Date(0) } };
  const first = await posting();
  await database().collection('publishIntents').updateOne({ projectId: first.id }, died);
  expect((await call(GET, first.id)).data.post).toMatchObject({ state: 'failed', problem: { kind: 'stopped' } });

  launched.length = 0;
  const { id } = await posting();
  await run();
  // As if it had died right after Instagram made the post visible.
  const { container, video } = { ...(await row(id)) };
  await database().collection('publishIntents').updateOne({ projectId: id }, { $set: { state: 'posting', open: true, expiresAt: new Date(0), publishedAt: null, permalink: null } });
  expect([container, video.seconds]).toEqual(['container' + container.slice(9), 64]);
  await Promise.all([settlePosts(), settlePosts()]);
  expect(launched).toHaveLength(1);
  await run();
  expect((await call(GET, id)).data.post).toMatchObject({ state: 'published', permalink: 'https://www.instagram.com/reel/media1/' });
  expect(meta.online).toHaveLength(1);
});

it('puts the dashboard right when the database was away for a moment after posting', async () => {
  const { id } = await posting();
  const real = Collection.prototype.updateOne;
  let failed = 0;
  vi.spyOn(Collection.prototype, 'updateOne').mockImplementation(function (this: Collection, ...[filter, change, options]: Parameters<typeof real>) {
    const isPublished = this.collectionName === 'projects' && (change as { $set?: Record<string, unknown> }).$set?.['flags.published'] === true;
    return isPublished && !failed++ ? Promise.reject(new Error('away')) : real.call(this, filter, change, options);
  });
  await run();
  expect([failed, (await row(id)).state, (await flags(id)).post]).toEqual([1, 'published', 'posting']);
  await database().collection('publishIntents').updateOne({ projectId: id }, { $set: { flagsDue: new Date(0) } });
  await settlePosts();
  expect(await flags(id)).toMatchObject({ post: null, published: true, ready: false });
  expect(await row(id)).not.toHaveProperty('flagsDue');
});
