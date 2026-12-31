import './setup';
import { expect, it, vi } from 'vitest';
import { GET as CALLBACK } from '@/app/api/instagram/callback/route';
import { POST as CONNECT } from '@/app/api/instagram/connect/route';
import { PATCH as CHOOSE } from '@/app/api/instagram/connection/route';
import { PATCH as SAVE_CAPTION, POST as WRITE_CAPTION } from '@/app/api/projects/[id]/publish/caption/route';
import { GET, POST } from '@/app/api/projects/[id]/publish/route';
import { appOrigin } from '@/src/auth/auth';
import { seal, unseal } from '@/src/auth/secret-box';
import { database } from '@/src/db/client';
import { launched } from './launched';
import { accountId, approved, call, connect, logged, meta, posting, soon } from './publish-helpers';
import { answer, call as callAny, count, people, type Handler, type Person } from './storyboard-helpers';

vi.mock('@/src/workflows/launch', () => import('./launched'));
vi.mock('next/server', () => ({ after: () => {} }));

it('connects an account without ever showing or storing the readable token', async () => {
  const { id } = await approved();
  const { location } = await connect(people.asha, { projectId: id });
  expect(location).toBe(`${appOrigin()}/projects/${id}/publish?instagram=connected`);
  const { data: state } = await call(GET, id);
  expect(state.connection).toEqual({ state: 'connected', account: meta.accounts[0], choices: meta.accounts });
  const stored = JSON.stringify(await database().collection('instagramConnections').find().toArray());
  expect(stored + JSON.stringify(state) + location).not.toContain('fake-token');
  const [token] = meta.calls;
  expect(Object.fromEntries(token!.params)).toEqual({ client_id: 'app', client_secret: 'app-secret', code: 'fake-code' });
});

it('opens a sealed login only where it was stored', () => {
  const sealed = seal('token', 'a');
  expect([unseal(sealed, 'a'), unseal(sealed, 'b'), unseal(`${sealed.slice(0, -2)}xx`, 'a'), unseal('', 'a')]).toEqual(['token', null, null, null]);
});

it('accepts an answer from Meta once, and only in the browser that started', async () => {
  const good = await connect();
  expect((await good.finish()).headers.get('location')).toContain('instagram=expired');
  expect((await connect(people.asha, { cookie: false })).location).toContain('instagram=expired');
  const other = (url: URL) => (url.searchParams.set('state', 'made-up'), url);
  expect((await connect(people.asha, { change: other })).location).toContain('instagram=expired');
  const no = (url: URL) => new URL(`${url.origin}${url.pathname}?error=access_denied&state=${url.searchParams.get('state')}`);
  expect((await connect(people.asha, { change: no })).location).toContain('instagram=cancelled');
  // Ravi cannot finish what Asha started.
  const started = await connect(people.asha, { cookie: false });
  const theirs = await CALLBACK(new Request(started.back, { headers: { cookie: `${people.ravi.cookie}; instagram_state=${started.back.searchParams.get('state')}` } }));
  expect(theirs.headers.get('location')).toContain('instagram=expired');
  expect(await count('instagramConnections', { ownerId: people.ravi.ownerId })).toBe(0);
  const signedOut = await CALLBACK(new Request(started.back));
  expect(signedOut.headers.get('location')).toBe(`${appOrigin()}/sign-in?next=/dashboard`);
});

it('explains problems while connecting', async () => {
  meta.accounts = [];
  expect((await connect()).location).toContain('instagram=empty');
  meta.fail('token', 100);
  expect((await connect()).location).toContain('instagram=failed');
  expect(logged.join()).not.toMatch(/secret|fake-code/);
  meta.reset();
  expect((await connect(people.ravi)).location).toContain('instagram=connected');
  // The account belongs to Ravi now.
  expect((await connect()).location).toContain('instagram=taken');
});

it('lets the person choose between several accounts', async () => {
  const { id, videoId } = await approved();
  meta.accounts = [{ id: '1', username: 'one' }, { id: '2', username: 'two' }];
  expect((await connect()).location).toContain('instagram=choose');
  expect((await call(GET, id)).data.connection.state).toBe('choose');
  expect((await call(POST, id, { videoId, accountId: '1', caption: '', schedule: null })).error.code).toBe('RECONNECT_REQUIRED');
  expect((await call(CHOOSE, id, { accountId: '3' })).status).toBe(409);
  expect((await call(CHOOSE, id, { accountId: '2' })).status).toBe(200);
  expect((await call(POST, id, { videoId, accountId: '1', caption: '', schedule: null })).error.code).toBe('DESTINATION_CHANGED');
});

it('asks for an account when the login had ended and other ones are shared now', async () => {
  await connect();
  const end = () => database().collection('instagramConnections').updateOne({}, { $set: { expired: true } });
  await end();
  const { id, username } = meta.accounts[0]!;
  meta.accounts = [{ id, username }, { id: '2', username: 'two' }];
  expect((await connect()).location).toContain('instagram=connected');
  await end();
  meta.accounts = [{ id: '3', username: 'three' }, { id: '4', username: 'four' }];
  expect((await connect()).location).toContain('instagram=choose');
});

it('refuses what must not be posted', async () => {
  const { id, videoId } = await approved();
  const send = (over: object = {}, who?: Person | null) => call(POST, id, { videoId, accountId, caption: '', schedule: null, ...over }, who);
  expect((await send()).error.code).toBe('RECONNECT_REQUIRED');
  await connect();
  expect((await send({}, null)).status).toBe(401);
  expect((await send({}, people.ravi)).status).toBe(404);
  expect((await call(GET, id, {}, people.ravi)).status).toBe(404);
  expect((await send({ caption: 'x'.repeat(2201) })).error.message).toContain('too long');
  expect((await send({ schedule: soon(2) })).error.message).toContain('5 minutes');
  await database().collection<{ _id: string }>('projects').updateOne({ _id: id }, { $set: { 'video.approved': false } });
  expect((await send()).error.code).toBe('VIDEO_NOT_APPROVED');
  expect(launched).toEqual([]);
});

it('saves the caption and writes one with AI', async () => {
  const { id } = await approved();
  expect((await call(SAVE_CAPTION, id, { caption: 'My words' })).status).toBe(204);
  expect((await call(SAVE_CAPTION, id, { caption: 'Theirs' }, people.ravi)).status).toBe(404);
  answer({ caption: 'Rain comes back again and again. #water' });
  expect((await callAny(WRITE_CAPTION as Handler, id)).data).toEqual({ caption: 'Rain comes back again and again. #water' });
  expect((await callAny(WRITE_CAPTION as Handler, id, {}, people.ravi)).status).toBe(404);
  vi.unstubAllGlobals();
  expect((await call(GET, id)).data.caption).toBe('My words');
});

it('works without the Meta settings, except for posting', async () => {
  const { id } = await approved();
  process.env.META_APP_SECRET = '';
  expect((await call(GET, id)).data.connection.state).toBe('off');
  expect((await call(CONNECT, id)).error.code).toBe('INTEGRATION_UNAVAILABLE');
  process.env.META_APP_SECRET = 'app-secret';
});
