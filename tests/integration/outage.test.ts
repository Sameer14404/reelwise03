import './setup';
import { randomBytes } from 'node:crypto';
import { expect, it } from 'vitest';
import { GET as getSession } from '@/app/api/session/route';
import { POST as postSignIn } from '@/app/api/session/sign-in/route';
import { POST as postSignOut } from '@/app/api/session/sign-out/route';
import { provisionUser } from '@/src/auth/access';
import { appOrigin } from '@/src/auth/auth';
import { mongoClient } from '@/src/db/client';
import { ensureIndexes } from '@/src/db/indexes';

const email = 'asha@example.com';
const password = randomBytes(12).toString('hex');
const signIn = () =>
  postSignIn(
    new Request(`${appOrigin()}/api/session/sign-in`, {
      method: 'POST',
      headers: { origin: appOrigin(), 'content-type': 'application/json' },
      body: JSON.stringify({ email, password }),
    }),
  );

it('answers quickly while the database is down, and recovers without a restart', async () => {
  await ensureIndexes();
  await provisionUser({ email, name: 'Test', password, operatorRef: 'test' });
  const first = await signIn();
  expect(first.status).toBe(200);
  const cookie = first.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
  const session = () => getSession(new Request(`${appOrigin()}/api/session`, { headers: { cookie } }));

  const signOut = () =>
    postSignOut(new Request(`${appOrigin()}/api/session/sign-out`, { method: 'POST', headers: { origin: appOrigin(), cookie } }));

  const uri = process.env.MONGODB_URI;
  await mongoClient().close();
  try {
    process.env.MONGODB_URI = 'mongodb://127.0.0.1:1'; // Nothing listens here.
    const started = Date.now();
    const down = await Promise.all([signIn(), session(), signOut()]);
    expect(Date.now() - started).toBeLessThan(8000);
    for (const response of down) {
      expect(response.status).toBe(503);
      expect(response.headers.getSetCookie()).toEqual([]);
      expect((await response.json()).error).toMatchObject({ code: 'SERVICE_UNAVAILABLE', retryable: true });
    }
  } finally {
    process.env.MONGODB_URI = uri;
  }
  // Sign-out must not claim success while the session lives on, and must work when tried again.
  expect((await session()).status).toBe(200);
  expect((await signOut()).status).toBe(204);
  expect((await session()).status).toBe(401);
  expect((await signOut()).status).toBe(204);
  expect((await signIn()).status).toBe(200);
});
