import './setup';
import { randomBytes, randomUUID } from 'node:crypto';
import { afterEach, beforeAll, expect, it, vi } from 'vitest';
import { POST as ASK } from '@/app/api/projects/[id]/brainstorm/route';
import { PATCH } from '@/app/api/projects/[id]/draft/route';
import { provisionUser } from '@/src/auth/access';
import { appOrigin } from '@/src/auth/auth';
import { signIn } from '@/src/auth/session';
import { database } from '@/src/db/client';
import { ensureIndexes } from '@/src/db/indexes';
import { readDraft } from '@/src/domain/drafts';
import { createProject, deleteProject, findProject, renameProject } from '@/src/domain/projects';

type Person = { ownerId: string; cookie: string };
let asha: Person;
let ravi: Person;

async function person(email: string): Promise<Person> {
  const password = randomBytes(12).toString('hex');
  const ownerId = await provisionUser({ email, name: 'Test', password, operatorRef: 'test' });
  const { cookies } = await signIn({ email, password }, 'local');
  return { ownerId, cookie: cookies.map((c) => c.split(';')[0]).join('; ') };
}
const request = (method: string, who: Person | null, body: unknown) =>
  new Request(`${appOrigin()}/x`, {
    method,
    headers: { origin: appOrigin(), 'content-type': 'application/json', ...(who && { cookie: who.cookie }) },
    body: JSON.stringify(body),
  });
const at = (id: string) => ({ params: Promise.resolve({ id }) });
const save = (who: Person | null, id: string, expectedRevision: number, changes: object, name?: string) =>
  PATCH(request('PATCH', who, { expectedRevision, changes, name }), at(id));
const question = { prompt: 'Something about sound', audience: 'Students', targetSeconds: 60, history: [] };
const ask = (who: Person | null, id: string, body: object = question) => ASK(request('POST', who, body), at(id));
const project = (title?: string) => createProject(asha, randomUUID(), title);

beforeAll(async () => {
  process.env.GEMINI_API_KEY ||= 'test';
  process.env.GEMINI_MODEL ||= 'test';
  await ensureIndexes();
  [asha, ravi] = await Promise.all([person('asha@example.com'), person('ravi@example.com')]);
});
afterEach(() => vi.unstubAllGlobals());

it('starts blank, or with the example the video was made from, and saves changes', async () => {
  expect(await readDraft(asha, (await project()).id)).toMatchObject({ topic: '', targetSeconds: 60, revision: 0 });
  const p = await project('How do solar panels work?');
  expect(await readDraft(asha, p.id)).toMatchObject({ topic: 'How do solar panels work?', revision: 1 });

  const first = await save(asha, p.id, 1, { audience: 'Kids ' });
  expect((await first.json()).data).toMatchObject({ topic: 'How do solar panels work?', audience: 'Kids ', revision: 2 });
  expect((await save(asha, p.id, 2, { topic: '', targetSeconds: 90, voicePreset: 'male' })).status).toBe(200);
  expect(await readDraft(asha, p.id)).toEqual({ topic: '', audience: 'Kids ', notes: '', targetSeconds: 90, voicePreset: 'male', revision: 3 });
  const after = (await findProject(asha, p.id))!;
  expect(after.revision).toBe(1);
  expect(Date.parse(after.updatedAt)).toBeGreaterThan(Date.parse(p.updatedAt));
});

it('keeps the topic when a video is renamed before its first save', async () => {
  const example = await project('How do solar panels work?');
  await renameProject(asha, example.id, 1, 'Solar v1');
  expect((await readDraft(asha, example.id)).topic).toBe('How do solar panels work?');

  const untouched = await project();
  await renameProject(asha, untouched.id, 1, 'Monday reel');
  expect((await readDraft(asha, untouched.id)).topic).toBe('');
  expect((await (await save(asha, untouched.id, 0, { audience: 'Kids' })).json()).data).toMatchObject({ topic: '', audience: 'Kids' });
});

it('names a video after its topic, until someone names it', async () => {
  const { id } = await project();
  const title = async (revision: number, changes: object, name?: string) => (await (await save(asha, id, revision, changes, name)).json()).data.title;
  expect(await title(0, { topic: 'why is the sea salty?' })).toBe('Why is the sea salty?');
  expect(await title(1, { topic: '' })).toBe('Untitled video');
  expect(await title(2, { topic: 'What is inflation?' })).toBe('What is inflation?');
  expect(await title(3, { topic: 'Explain how bats use echoes' }, 'How bats see')).toBe('How bats see');
  expect(await title(4, { topic: 'Explain how bats use echoes', audience: 'Kids' })).toBe('How bats see');
  // A name given by a person stays, and an automatic one never gets in its way.
  await renameProject(asha, id, 1, 'Client project A');
  expect(await title(5, { topic: 'Something else' }, 'Other')).toBe('Client project A');
});

it('restores a missing example topic when the request is repeated, but never replaces what was typed', async () => {
  const key = randomUUID();
  const again = () => createProject(asha, key, 'Why is the sea salty?');
  const { id } = await again();
  await database().collection('drafts').deleteOne({ _id: id as never });
  await again();
  expect((await readDraft(asha, id)).topic).toBe('Why is the sea salty?');
  await save(asha, id, 1, { topic: 'Mine' });
  await again();
  expect((await readDraft(asha, id)).topic).toBe('Mine');
});

it('never overwrites another tab, and accepts the same save twice', async () => {
  const { id } = await project();
  for (const revision of [0, 1]) {
    const replies = await Promise.all(['a', 'b', 'c'].map((t) => save(asha, id, revision, { topic: t + revision })));
    expect(replies.map((r) => r.status).sort()).toEqual([200, 409, 409]);
    const { title: _, ...kept } = (await replies.find((r) => r.status === 200)!.json()).data;
    expect((await replies.find((r) => r.status === 409)!.json()).error).toMatchObject({ code: 'REVISION_CONFLICT', details: { current: kept } });
    const again = await save(asha, id, revision, { topic: kept.topic });
    expect([again.status, (await again.json()).data.revision]).toEqual([200, revision + 1]);
  }
});

it("keeps drafts private, and removes them with their project", async () => {
  const p = await project();
  await save(asha, p.id, 0, { topic: 'Private' });
  expect((await save(ravi, p.id, 0, { topic: 'x' })).status).toBe(404);
  expect((await save(ravi, p.id, 1, { topic: 'x' })).status).toBe(404);
  expect((await ask(ravi, p.id)).status).toBe(404);
  expect((await save(null, p.id, 1, { topic: 'x' })).status).toBe(401);
  expect((await ask(null, p.id)).status).toBe(401);
  expect((await readDraft(ravi, p.id)).topic).toBe('');
  expect((await readDraft(asha, p.id)).topic).toBe('Private');
  await deleteProject(asha, p.id, 1);
  expect(await database().collection('drafts').countDocuments({ _id: p.id as never })).toBe(0);
  expect((await save(asha, p.id, 1, { topic: 'x' })).status).toBe(404);
});

it('refuses bad input', async () => {
  const { id } = await project();
  const bad = [{ topic: 'x'.repeat(2001) }, { notes: 'x'.repeat(20001) }, { audience: 'x'.repeat(201) }, { targetSeconds: 45 }, { voicePreset: 'daniel' }, { ownerId: 'x' }];
  for (const changes of bad) expect((await save(asha, id, 0, changes)).status).toBe(422);
  expect((await save(asha, id, 0, { topic: 'x'.repeat(2000), notes: '\u0928'.repeat(20000) })).status).toBe(200);
  for (const body of [{ ...question, prompt: ' ' }, { ...question, targetSeconds: 10 }, { ...question, extra: 1 }]) expect((await ask(asha, id, body)).status).toBe(422);
});

it('brainstorms three ideas, tries once more on a bad answer, and hides provider errors', async () => {
  const { id } = await project();
  const idea = (n: number) => ({ title: `Idea ${n}`, summary: 'Shows it.', topic: 'Explain it.' });
  const gemini = (text: string) => Response.json({ candidates: [{ content: { parts: [{ text }] } }] });
  const fetch = vi.fn().mockResolvedValueOnce(gemini('not json')).mockResolvedValueOnce(gemini(JSON.stringify({ ideas: [1, 2, 3, 4].map(idea) })));
  vi.stubGlobal('fetch', fetch);
  const good = await ask(asha, id);
  expect((await good.json()).data.ideas).toEqual([1, 2, 3].map(idea));
  expect(fetch).toHaveBeenCalledTimes(2);

  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.stubGlobal('fetch', async () => new Response('secret detail', { status: 429 }));
  const failed = await ask(asha, id);
  expect(failed.status).toBe(503);
  expect(JSON.stringify([await failed.json(), log.mock.calls])).not.toContain('secret');
  log.mockRestore();
});

it('limits how often one person can brainstorm', async () => {
  const { id } = await project();
  vi.stubGlobal('fetch', async () => Response.json({ candidates: [{ content: { parts: [{ text: '{"ideas":[]}' }] } }] }));
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  const replies = await Promise.all(Array.from({ length: 31 }, () => ask(asha, id)));
  const limited = replies.find((r) => r.status === 429)!;
  expect((await limited.json()).error.message).toMatch(/^You have asked for a lot of ideas\. Try again in \d+ minutes?\.$/);
  log.mockRestore();
});
