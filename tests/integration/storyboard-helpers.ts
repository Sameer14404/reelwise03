import { randomBytes, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { afterEach, beforeAll, vi } from 'vitest';
import { PATCH as DECIDE } from '@/app/api/projects/[id]/storyboard/changes/route';
import { GET, PATCH, POST } from '@/app/api/projects/[id]/storyboard/route';
import { provisionUser } from '@/src/auth/access';
import { appOrigin } from '@/src/auth/auth';
import { signIn } from '@/src/auth/session';
import type { Plan } from '@/src/contracts/plan';
import { database } from '@/src/db/client';
import { ensureIndexes } from '@/src/db/indexes';
import { saveDraft } from '@/src/domain/drafts';
import { createProject } from '@/src/domain/projects';

export type Person = { ownerId: string; cookie: string };
export const people = {} as { asha: Person; ravi: Person };
export const plan = JSON.parse(readFileSync('tests/fixtures/water-cycle.plan.json', 'utf8')) as Plan;
// Three words over the limit for 60 seconds, and the AI's narrator is not the user's.
plan.scenes[5]!.narration = plan.scenes[5]!.narration.replace(' Then the cycle starts all over again.', '');
plan.voicePreset = 'female';

async function person(email: string): Promise<Person> {
  const password = randomBytes(12).toString('hex');
  const ownerId = await provisionUser({ email, name: 'Test', password, operatorRef: 'test' });
  const { cookies } = await signIn({ email, password }, 'local');
  return { ownerId, cookie: cookies.map((c) => c.split(';')[0]).join('; ') };
}
const at = (id: string) => ({ params: Promise.resolve({ id }) });
export type Handler = (r: Request, c: ReturnType<typeof at>) => Promise<Response>;
export async function call(handler: Handler, id: string, body?: object, who: Person | null = people.asha) {
  const method = handler === GET ? 'GET' : handler === PATCH || handler === DECIDE ? 'PATCH' : 'POST';
  const headers = { origin: appOrigin(), 'content-type': 'application/json', ...(who && { cookie: who.cookie }) };
  const response = await handler(new Request(`${appOrigin()}/x`, { method, headers, body: method === 'GET' ? undefined : JSON.stringify(body ?? {}) }), at(id));
  const { data, error } = await response.json();
  return { status: response.status, data, error };
}

export const answer = (value: unknown) => {
  const chunk = { candidates: [{ content: { parts: [{ text: JSON.stringify(value) }] } }] };
  return vi.stubGlobal('fetch', async (url: string) => (url.includes('alt=sse') ? new Response(`data: ${JSON.stringify(chunk)}\n\n`) : Response.json(chunk)));
};
export async function idea(topic = 'Why does it rain?') {
  const { id } = await createProject(people.asha, randomUUID());
  await saveDraft(people.asha, id, 0, { topic });
  return id;
}
/** What Next runs after the reply. A test file fills this by mocking `after`. */
export const background: (() => Promise<void>)[] = [];
export const work = async () => void (await Promise.all(background.splice(0).map((task) => task())));
export async function written() {
  const id = await idea();
  answer(plan);
  await call(POST, id, { replace: false });
  await work();
  return id;
}
export const count = (name: string, filter: object) => database().collection(name).countDocuments(filter);

beforeAll(async () => {
  process.env.GEMINI_API_KEY ||= 'test';
  process.env.GEMINI_MODEL ||= 'test';
  await ensureIndexes();
  [people.asha, people.ravi] = await Promise.all([person('asha@example.com'), person('ravi@example.com')]);
});
afterEach(async () => {
  background.length = 0;
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  await database().collection('rateLimitBuckets').deleteMany({});
});
