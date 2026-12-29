import './setup';
import { randomBytes } from 'node:crypto';
import { ObjectId } from 'mongodb';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { GET as getSession } from '@/app/api/session/route';
import { POST as postSignIn } from '@/app/api/session/sign-in/route';
import { POST as postSignOut } from '@/app/api/session/sign-out/route';
import { accessList, provisionUser, setAccess, setPassword } from '@/src/auth/access';
import { appOrigin, auth } from '@/src/auth/auth';
import { takeAttempt } from '@/src/auth/rate-limit';
import { currentSession, requireOwner } from '@/src/auth/session';
import { database } from '@/src/db/client';
import { ensureIndexes } from '@/src/db/indexes';

const password = randomBytes(12).toString('hex');
const add = (email: string) => provisionUser({ email, name: 'Test', password, operatorRef: 'test' });
let ip = 0;

const signIn = (email: string, pass = password, headers: Record<string, string> = {}) =>
  postSignIn(
    new Request(`${appOrigin()}/api/session/sign-in`, {
      method: 'POST',
      headers: { origin: appOrigin(), 'content-type': 'application/json', 'x-forwarded-for': `10.0.0.${++ip}`, ...headers },
      body: JSON.stringify({ email, password: pass }),
    }),
  );
const cookieOf = (r: Response) => r.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
const session = (cookie: string) => getSession(new Request(`${appOrigin()}/api/session`, { headers: { cookie } }));
const error = async (r: Response) => ({ status: r.status, code: (await r.json()).error.code as string });

beforeAll(async () => {
  await ensureIndexes();
  await ensureIndexes();
});

describe('signing in', () => {
  it('works for an approved person, and signing out ends the session', async () => {
    const id = await add('  Asha@Example.com ');
    const response = await signIn('ASHA@example.com');
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('private, no-store');
    expect(response.headers.getSetCookie()[0]).toMatch(/HttpOnly/i);
    const text = await response.text();
    expect(text).not.toMatch(/token|password/i);
    expect(JSON.parse(text).data).toMatchObject({ user: { id, email: 'asha@example.com' }, workspaceId: id });

    const cookie = cookieOf(response);
    expect((await session(cookie)).status).toBe(200);
    expect(await requireOwner(new Headers({ cookie }))).toEqual({ ownerId: id });
    const out = await postSignOut(new Request(`${appOrigin()}/x`, { method: 'POST', headers: { origin: appOrigin(), cookie } }));
    expect(out.status).toBe(204);
    expect(await error(await session(cookie))).toEqual({ status: 401, code: 'UNAUTHENTICATED' });
  });

  it('reports a failed sign-out instead of pretending it worked', async () => {
    await add('stuck@example.com');
    const cookie = cookieOf(await signIn('stuck@example.com'));
    const { internalAdapter } = await auth().$context;
    const broken = vi.spyOn(internalAdapter, 'deleteSession').mockRejectedValue(new Error('delete failed'));
    const signOut = () => postSignOut(new Request(`${appOrigin()}/x`, { method: 'POST', headers: { origin: appOrigin(), cookie } }));
    const failed = await signOut();
    broken.mockRestore();
    expect(failed.headers.getSetCookie()).toEqual([]);
    expect(await error(failed)).toEqual({ status: 503, code: 'SERVICE_UNAVAILABLE' });
    expect((await signOut()).status).toBe(204);
    expect((await session(cookie)).status).toBe(401);
  });

  it('gives the same answer to a wrong password, an unknown email and a blocked account', async () => {
    await add('blocked@example.com');
    await setAccess('blocked@example.com', false);
    const bodies = [];
    for (const r of [await signIn('asha@example.com', 'wrong-password'), await signIn('nobody@example.com'), await signIn('blocked@example.com'), await signIn('not-an-email')]) {
      expect(r.status).toBe(401);
      expect(r.headers.getSetCookie()).toEqual([]);
      const { requestId, ...rest } = (await r.json()).error;
      expect(requestId).toMatch(/^req_/);
      bodies.push(JSON.stringify(rest));
    }
    expect(new Set(bodies).size).toBe(1);
  });

  it('refuses public sign-up', async () => {
    await expect(auth().api.signUpEmail({ body: { email: 'new@example.com', name: 'New', password } })).rejects.toThrow(/not enabled/);
  });

  it('refuses requests that do not come from the app, and malformed ones', async () => {
    expect(await error(await signIn('asha@example.com', password, { origin: 'https://evil.test' }))).toEqual({ status: 403, code: 'UNTRUSTED_ORIGIN' });
    expect((await signIn('asha@example.com', password, { 'content-type': 'text/plain' })).status).toBe(415);
    expect((await signIn('asha@example.com', '')).status).toBe(422);
  });

  it('stops guessing after five failures, even at the same moment, without storing the email', async () => {
    const results = await Promise.all(Array.from({ length: 8 }, () => signIn('target@example.com', 'wrong-password', { 'x-forwarded-for': '10.0.1.1' })));
    expect(results.filter((r) => r.status === 401)).toHaveLength(5);
    const limited = results.filter((r) => r.status === 429);
    expect(limited).toHaveLength(3);
    expect(Number(limited[0]!.headers.get('retry-after'))).toBeGreaterThan(0);
    expect(JSON.stringify(await database().collection('rateLimitBuckets').find().toArray())).not.toMatch(/example\.com|10\.0\.0/);
  });

  it('does not let one address lock someone out everywhere', async () => {
    await add('victim@example.com');
    const from = { 'x-forwarded-for': '10.0.2.1' };
    for (let i = 0; i < 7; i++) await signIn('victim@example.com', 'wrong-password', from);
    expect((await signIn('victim@example.com', password, from)).status).toBe(429);
    expect((await signIn('victim@example.com')).status).toBe(200);
  });

  it('limits one address to 30 failures', async () => {
    const tries = await Promise.allSettled(Array.from({ length: 31 }, () => takeAttempt('sign-in:ip', 'one-place')));
    expect(tries.filter((t) => t.status === 'rejected')).toHaveLength(1);
  });

  it('does not count successful sign-ins', async () => {
    await add('regular@example.com');
    for (let i = 0; i < 6; i++) expect((await signIn('regular@example.com')).status).toBe(200);
  });
});

describe('session renewal', () => {
  it('extends the browser cookie and the database together, and pages extend neither', async () => {
    const id = await add('daily@example.com');
    const cookie = cookieOf(await signIn('daily@example.com'));
    const day = 24 * 60 * 60 * 1000;
    const sessions = database().collection('session');
    const mine = { userId: new ObjectId(id) };
    const soon = new Date(Date.now() + 2 * day);
    expect((await sessions.updateOne(mine, { $set: { expiresAt: soon } })).matchedCount).toBe(1);

    expect((await currentSession(new Headers({ cookie })))?.expiresAt).toBe(soon.toISOString());
    expect((await sessions.findOne(mine))?.expiresAt).toEqual(soon);

    const renewed = await session(cookie);
    expect(renewed.headers.getSetCookie().join()).toMatch(/session_token=.*Max-Age=604800/i);
    expect(new Date((await renewed.json()).data.expiresAt).getTime()).toBeGreaterThan(Date.now() + 6 * day);
  });
});

describe('managing people', () => {
  it('blocking takes effect at once, and can be undone', async () => {
    const id = await add('leaver@example.com');
    const cookie = cookieOf(await signIn('leaver@example.com'));
    await accessList().updateOne({ provisionedUserId: id }, { $set: { enabled: false } });
    expect(await error(await session(cookie))).toEqual({ status: 403, code: 'ACCESS_DISABLED' });

    await setAccess('leaver@example.com', false);
    await setAccess('leaver@example.com', true);
    expect((await session(cookie)).status).toBe(401);
    expect((await signIn('leaver@example.com')).status).toBe(200);
  });

  it('a new password replaces the old one and ends sessions', async () => {
    await add('forgot@example.com');
    const cookie = cookieOf(await signIn('forgot@example.com'));
    const next = randomBytes(12).toString('hex');
    await setPassword('forgot@example.com', next);
    expect((await session(cookie)).status).toBe(401);
    expect((await signIn('forgot@example.com')).status).toBe(401);
    expect((await signIn('forgot@example.com', next)).status).toBe(200);
  });

  it('finishes an interrupted setup without making a second account', async () => {
    const id = await add('retry@example.com');
    await accessList().updateOne({ provisionedUserId: id }, { $set: { enabled: false, provisioningState: 'pending' }, $unset: { provisionedUserId: 1 } });
    expect((await signIn('retry@example.com')).status).toBe(401);
    const next = randomBytes(12).toString('hex');
    expect(await provisionUser({ email: 'retry@example.com', name: 'Test', password: next, operatorRef: 'test' })).toBe(id);
    expect((await signIn('retry@example.com')).status).toBe(401);
    expect((await signIn('retry@example.com', next)).status).toBe(200);
    await expect(add('retry@example.com')).rejects.toThrow(/already has an account/);
    expect(await database().collection('user').countDocuments({ email: 'retry@example.com' })).toBe(1);
  });
});
