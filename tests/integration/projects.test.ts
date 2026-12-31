import './setup';
import { randomBytes, randomUUID } from 'node:crypto';
import { beforeAll, expect, it } from 'vitest';
import { DELETE, PATCH } from '@/app/api/projects/[id]/route';
import { POST } from '@/app/api/projects/route';
import { provisionUser } from '@/src/auth/access';
import { appOrigin } from '@/src/auth/auth';
import { signIn } from '@/src/auth/session';
import type { ProjectView } from '@/src/contracts/project';
import { ensureIndexes } from '@/src/db/indexes';
import { findProject, listProjects } from '@/src/domain/projects';

type Person = { ownerId: string; cookie: string };
let asha: Person;
let ravi: Person;

async function person(email: string): Promise<Person> {
  const password = randomBytes(12).toString('hex');
  const ownerId = await provisionUser({ email, name: 'Test', password, operatorRef: 'test' });
  const { cookies } = await signIn({ email, password }, 'local');
  return { ownerId, cookie: cookies.map((c) => c.split(';')[0]).join('; ') };
}

const request = (method: string, who: Person | null, body: unknown, headers: Record<string, string> = {}) =>
  new Request(`${appOrigin()}/x`, {
    method,
    headers: { origin: appOrigin(), 'content-type': 'application/json', ...(who && { cookie: who.cookie }), ...headers },
    body: JSON.stringify(body),
  });
const create = (who: Person | null, body: unknown = {}, key: string = randomUUID()) => POST(request('POST', who, body, { 'idempotency-key': key }));
const at = (id: string) => ({ params: Promise.resolve({ id }) });
const rename = (who: Person | null, id: string, body: unknown) => PATCH(request('PATCH', who, body), at(id));
const remove = (who: Person | null, id: string, body: unknown) => DELETE(request('DELETE', who, body), at(id));
const made = async (r: Response) => (await r.json()).data as ProjectView;
const code = async (r: Response) => [r.status, (await r.json()).error.code];

beforeAll(async () => {
  await ensureIndexes();
  [asha, ravi] = await Promise.all([person('asha@example.com'), person('ravi@example.com')]);
});

it('creates a draft, and only one when the same request arrives several times', async () => {
  const key = randomUUID();
  const replies = await Promise.all([1, 2, 3].map(() => create(asha, {}, key)));
  expect(replies.map((r) => r.status)).toEqual([201, 201, 201]);
  const ids = new Set((await Promise.all(replies.map(made))).map((p) => p.id));
  expect(ids.size).toBe(1);
  const project = await findProject(asha, [...ids][0]!);
  expect(project).toMatchObject({ title: 'Untitled video', revision: 1, flags: { drafts: true, ready: false } });
  // The same key from someone else is a different project.
  expect(ids.has((await made(await create(ravi, {}, key))).id)).toBe(false);
});

it('lists newest first, by filter, and says when there are more', async () => {
  const owner = await person('list@example.com');
  for (const title of ['One', 'Two', 'Three']) await create(owner, { title });
  expect((await listProjects(owner, 'all', 2)).projects.map((p) => p.title)).toEqual(['Three', 'Two']);
  expect((await listProjects(owner, 'all', 2)).more).toBe(true);
  expect(await listProjects(owner, 'drafts', 3)).toMatchObject({ more: false, projects: { length: 3 } });
  expect((await listProjects(owner, 'ready', 3)).projects).toEqual([]);
});

it('renames, and does not overwrite a change made in another tab', async () => {
  const { id } = await made(await create(asha));
  const response = await rename(asha, id, { expectedRevision: 1, title: '  Solar panels ' });
  expect(await made(response)).toMatchObject({ title: 'Solar panels', revision: 2 });
  expect(await code(await rename(asha, id, { expectedRevision: 1, title: 'Old tab' }))).toEqual([409, 'REVISION_CONFLICT']);
  expect(await code(await remove(asha, id, { expectedRevision: 1, confirm: true }))).toEqual([409, 'REVISION_CONFLICT']);
  expect((await findProject(asha, id))?.title).toBe('Solar panels');
});

it('deletes only when confirmed', async () => {
  const { id } = await made(await create(asha));
  expect((await remove(asha, id, { expectedRevision: 1 })).status).toBe(422);
  expect((await remove(asha, id, { expectedRevision: 1, confirm: true })).status).toBe(204);
  expect(await findProject(asha, id)).toBeNull();
  expect(await code(await remove(asha, id, { expectedRevision: 1, confirm: true }))).toEqual([404, 'NOT_FOUND']);
});

it("hides other people's projects, and needs a sign-in", async () => {
  const { id } = await made(await create(asha, { title: 'Private' }));
  expect(await findProject(ravi, id)).toBeNull();
  expect(await code(await rename(ravi, id, { expectedRevision: 1, title: 'x' }))).toEqual([404, 'NOT_FOUND']);
  expect(await code(await remove(ravi, id, { expectedRevision: 1, confirm: true }))).toEqual([404, 'NOT_FOUND']);
  expect(await findProject(asha, id)).toMatchObject({ title: 'Private', revision: 1 });
  for (const r of [await create(null), await rename(null, id, {}), await remove(null, id, {})]) expect(r.status).toBe(401);
});

it('refuses bad input', async () => {
  for (const title of ['', '   ', 'x'.repeat(101)]) expect((await create(asha, { title })).status).toBe(422);
  expect((await create(asha, { ownerId: ravi.ownerId })).status).toBe(422);
  expect((await create(asha, {}, 'short')).status).toBe(422);
});
