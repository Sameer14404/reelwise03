import './setup';
import { existsSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { POST as APPROVE_BOARD } from '@/app/api/projects/[id]/storyboard/approve/route';
import { PATCH as SAVE_BOARD, POST as WRITE_BOARD } from '@/app/api/projects/[id]/storyboard/route';
import { GET as FILE } from '@/app/api/projects/[id]/video/[videoId]/[file]/route';
import { POST as APPROVE } from '@/app/api/projects/[id]/video/approve/route';
import { POST as CANCEL } from '@/app/api/projects/[id]/video/cancel/route';
import { PATCH as DECIDE, POST as ASK } from '@/app/api/projects/[id]/video/changes/route';
import { GET, POST } from '@/app/api/projects/[id]/video/route';
import { appOrigin } from '@/src/auth/auth';
import { projectStatus } from '@/src/contracts/project';
import type { VideoState } from '@/src/contracts/video';
import { database } from '@/src/db/client';
import { deleteProject, findProject } from '@/src/domain/projects';
import { settleTasks } from '@/src/domain/tasks';
import { exec, probeDuration } from '@/src/pipeline/media/ffprobe';
import { estimateAlignment } from '@/src/pipeline/timing/align';
import { projectDir } from '@/src/storage/files';
import { makeVideo, type Tools } from '@/src/workflows/make-video';
import { answer, background, call as callAny, count, people, plan, written, type Handler, type Person } from './storyboard-helpers';

vi.mock('next/server', () => ({ after: (task: () => Promise<void>) => void background.push(task) }));
const launched = vi.hoisted(() => [] as string[]);
vi.mock('@/src/workflows/launch', () => ({ launchVideo: (_owner: string, job: string) => void launched.push(job) }));

const data = mkdtempSync(path.join(tmpdir(), 'reelwise-test-'));
let clip: string;
let spoken: string[];
beforeAll(async () => {
  process.env.REELWISE_DATA_DIR = data;
  clip = path.join(data, 'voice.wav');
  await exec('ffmpeg', ['-loglevel', 'error', '-f', 'lavfi', '-i', 'anullsrc=r=44100:cl=mono', '-t', '4', clip]);
});
beforeEach(() => {
  launched.length = 0;
  spoken = [];
});
afterAll(() => rmSync(data, { recursive: true, force: true }));

/** Silence and a plain picture, in the right format. */
const tools = (over: Partial<Tools> = {}): Tools => ({
  speech: (voice) => ({
    name: 'fake',
    fingerprint: (text) => Buffer.from(`${voice}${text}`).toString('base64url').slice(0, 60) + text.length,
    async speak({ sceneId, text, publicDir }) {
      spoken.push(sceneId);
      const audioSrc = `audio/${sceneId}.wav`;
      await exec('cp', [clip, path.join(publicDir, audioSrc)]);
      const durationSeconds = await probeDuration(clip);
      return { sceneId, audioSrc, durationSeconds, text, alignment: estimateAlignment(text, durationSeconds), provider: 'fake', estimated: true, fingerprint: '' };
    },
  }),
  async render(timeline, _publicDir, file) {
    const seconds = String(timeline.totalFrames / timeline.fps);
    // Made once per length: encoding it for every test takes most of the time.
    const kept = path.join(data, `${seconds}.mp4`);
    if (!existsSync(kept)) await exec('ffmpeg', ['-loglevel', 'error', '-f', 'lavfi', '-i', 'color=white:s=1080x1920:r=30', '-f', 'lavfi', '-i', 'anullsrc', '-t', seconds, '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', '-c:a', 'aac', kept]);
    await exec('cp', [kept, file]);
  },
  ...over,
});
const call = async (handler: unknown, id: string, body?: object, who: Person | null = people.asha) => {
  const method = handler === GET ? 'GET' : handler === DECIDE ? 'PATCH' : 'POST';
  const headers = { origin: appOrigin(), 'content-type': 'application/json', ...(who && { cookie: who.cookie }) };
  const response = await (handler as Handler)(new Request(`${appOrigin()}/x`, { method, headers, body: method === 'GET' ? undefined : JSON.stringify(body ?? {}) }), { params: Promise.resolve({ id }) });
  return { status: response.status, ...(await response.json()) } as { status: number; data: VideoState; error: { code: string; message: string } };
};
const run = (over?: Partial<Tools>) => makeVideo(people.asha, launched.shift()!, tools(over));
async function approveBoard(id: string) {
  const { revision } = (await database().collection('storyboards').findOne({ _id: id as never }))!;
  expect((await callAny(APPROVE_BOARD as never, id, { expectedRevision: revision })).status).toBe(200);
}
async function approved() {
  const id = await written();
  await approveBoard(id);
  return id;
}
async function made() {
  const id = await approved();
  await call(POST, id);
  await run();
  return { id, videoId: (await call(GET, id)).data.video!.id };
}
const file = (id: string, videoId: string, name: string, headers: Record<string, string> = {}, who: Person | null = people.asha, query = '') =>
  FILE(new Request(`${appOrigin()}/x${query}`, { headers: { ...headers, ...(who && { cookie: who.cookie }) } }), { params: Promise.resolve({ id, videoId, file: name }) });

it('makes one video from the approved storyboard, however often it is asked', async () => {
  const id = await written();
  expect(await call(POST, id)).toMatchObject({ status: 422, error: { code: 'INVALID_DRAFT' } });
  await approveBoard(id);
  const replies = await Promise.all([1, 2, 3].map(() => call(POST, id)));
  expect(replies.map((r) => r.status).sort()).toEqual([200, 200, 202]);
  expect(launched).toHaveLength(1);
  expect((await call(GET, id)).data).toMatchObject({ video: null, job: { stage: 'prepare' } });
  await run();
  const { data } = await call(GET, id);
  expect(data).toMatchObject({ job: null, failed: null, storyboard: 'same', video: { approved: false } });
  expect(data.video!.scenes.map((s) => s.scene.id)).toEqual(plan.scenes.map((s) => s.id));
  expect(data.video!.scenes[0]!.startSeconds).toBe(0);
  expect(await findProject(people.asha, id)).toMatchObject({ activeJobId: null, video: { id: data.video!.id }, flags: { ready: true, drafts: false } });
  expect((await call(POST, id)).status).toBe(200);
  expect(launched).toHaveLength(0);
  expect(existsSync(path.join(projectDir(id), 'work', 'public'))).toBe(false);
});

it('gives the files only to their owner, in parts when asked', async () => {
  const { id, videoId } = await made();
  const whole = await file(id, videoId, 'video.mp4');
  const bytes = new Uint8Array(await whole.arrayBuffer());
  expect([whole.status, whole.headers.get('content-type'), whole.headers.get('cache-control')]).toEqual([200, 'video/mp4', 'private, no-store']);
  const part = await file(id, videoId, 'video.mp4', { range: 'bytes=4-7' });
  expect([part.status, part.headers.get('content-range'), await part.text()]).toEqual([206, `bytes 4-7/${bytes.length}`, 'ftyp']);
  // A player that stops listening halfway.
  const reader = (await file(id, videoId, 'video.mp4')).body!.getReader();
  await reader.read();
  await reader.cancel();
  expect((await file(id, videoId, 'video.mp4', { range: `bytes=${bytes.length}-` })).status).toBe(416);
  expect((await file(id, videoId, 'video.mp4', {}, people.asha, '?download')).headers.get('content-disposition')).toMatch(/^attachment; .*rain/);
  expect((await file(id, videoId, 'poster.jpg')).headers.get('content-type')).toBe('image/jpeg');
  expect((await file(id, videoId, 'video.mp4', {}, people.ravi)).status).toBe(404);
  expect((await file(id, videoId, 'video.mp4', {}, null)).status).toBe(401);
  expect((await file(id, videoId, 'speech.json')).status).toBe(404);
  expect((await file(id, '../../x', 'video.mp4')).status).toBe(404);
  for (const handler of [GET, POST, CANCEL]) expect((await call(handler, id, {}, people.ravi)).status).toBe(404);
  expect((await call(APPROVE, id, { videoId }, people.ravi)).status).toBe(404);
});

it('says what went wrong without details, and pays for each recording once', async () => {
  const id = await approved();
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  await call(POST, id);
  let n = 0;
  const good = tools().speech;
  await run({ speech: (v) => ({ ...good(v), speak: async (r) => (++n > 2 ? Promise.reject(new Error('ElevenLabs returned 401 for scene "x": quota secret')) : good(v).speak(r)) }) });
  const { data } = await call(GET, id);
  expect(data).toMatchObject({ video: null, job: null, failed: expect.stringMatching(/credits/) });
  expect(JSON.stringify([data, log.mock.calls])).not.toContain('secret');
  expect((await findProject(people.asha, id))!.flags.needsAttention).toBe(true);
  expect(spoken).toHaveLength(2);
  await call(POST, id);
  await run();
  expect(spoken).toHaveLength(plan.scenes.length);
  expect((await call(GET, id)).data).toMatchObject({ failed: null, video: { approved: false } });
  expect((await findProject(people.asha, id))!.flags.needsAttention).toBe(false);
});

it('never offers a file that fails the checks', async () => {
  const id = await approved();
  vi.spyOn(console, 'error').mockImplementation(() => {});
  await call(POST, id);
  await run({ render: async (_t, _p, out) => void (await exec('ffmpeg', ['-loglevel', 'error', '-f', 'lavfi', '-i', 'color=white:s=640x360:r=30', '-t', '1', out])) });
  expect((await call(GET, id)).data).toMatchObject({ video: null, failed: expect.stringMatching(/try again/) });
  expect(await count('videos', { projectId: id })).toBe(0);
});

it('drops a video that finishes after cancelling', async () => {
  const id = await approved();
  await call(POST, id);
  const render = tools().render;
  await run({ render: async (...a) => { await render(...a); await call(CANCEL, id); } });
  expect((await call(GET, id)).data).toMatchObject({ video: null, job: null, failed: null, storyboard: 'approved' });
  expect(await count('videos', { projectId: id })).toBe(0);
  expect((await call(POST, id)).status).toBe(202);
});

it('notices that the process making the video is gone', async () => {
  const id = await approved();
  await call(POST, id);
  await database().collection('jobs').updateOne({ _id: launched[0] as never }, { $set: { expiresAt: new Date(0) } });
  expect((await call(GET, id)).data).toMatchObject({ job: null, failed: expect.stringMatching(/try again/) });
  expect((await call(POST, id)).status).toBe(202);
});

it('leaves nothing behind when the project is deleted meanwhile', async () => {
  const id = await approved();
  await call(POST, id);
  const render = tools().render;
  await run({ render: async (...a) => { await deleteProject(people.asha, id, (await findProject(people.asha, id))!.revision); await render(...a).catch(() => {}); } });
  expect(await count('videos', { projectId: id })).toBe(0);
  expect(await count('jobs', { projectId: id })).toBe(0);
  expect(existsSync(projectDir(id))).toBe(false);
});

it('makes a new version from a change, and keeps the old video until then', async () => {
  const { id, videoId } = await made();
  expect((await call(APPROVE, id, { videoId })).data.video!.approved).toBe(true);
  spoken = [];
  const last = plan.scenes.at(-1)!;
  answer({ ...last, largeText: true, summary: 'I will make the text larger. The voice stays the same.' });
  const asked = await call(ASK, id, { videoId, instruction: 'Bigger text', sceneId: last.id });
  expect(asked.data).toMatchObject({ changed: true, state: { video: { id: videoId, proposal: { requests: [{ instruction: 'Bigger text' }] } } } });
  expect((await call(DECIDE, id, { videoId, make: true })).data).toMatchObject({ job: { stage: 'prepare' }, video: { id: videoId, approved: true } });
  expect((await file(id, videoId, 'poster.jpg')).status).toBe(200);
  await run();
  const { data } = await call(GET, id);
  expect(data).toMatchObject({ storyboard: 'same', video: { approved: false, proposal: null } });
  expect(data.video!.id).not.toBe(videoId);
  expect(data.video!.scenes.at(-1)!.scene.largeText).toBe(true);
  // The words did not change, so nothing was recorded again.
  expect(spoken).toEqual([]);
  expect(await count('storyboards', { _id: id, 'plan.scenes.largeText': true })).toBe(1);
  expect(readdirSync(path.join(projectDir(id), 'videos'))).toHaveLength(4);
  expect(await call(APPROVE, id, { videoId })).toMatchObject({ status: 409 });
});

it('forgets a change on "Not now", and says when the storyboard has moved on', async () => {
  const { id, videoId } = await made();
  const last = plan.scenes.at(-1)!;
  answer({ ...last, kicker: 'The end', summary: 'I will rename it.' });
  await call(ASK, id, { videoId, instruction: 'Rename it', sceneId: last.id });
  expect((await call(DECIDE, id, { videoId, make: false })).data.video!.proposal).toBeNull();
  expect((await call(DECIDE, id, { videoId, make: true })).status).toBe(422);
  const { revision } = (await database().collection('storyboards').findOne({ _id: id as never }))!;
  const saved = await callAny(SAVE_BOARD as never, id, { expectedRevision: revision, changes: { [last.id]: `${last.narration} Really.` } });
  expect(saved.status).toBe(200);
  expect((await call(GET, id)).data.storyboard).toBe('unapproved');
  await approveBoard(id);
  expect((await call(GET, id)).data.storyboard).toBe('approved');
  expect((await call(POST, id)).status).toBe(202);
});

const last = plan.scenes.at(-1)!;
const rename = async (id: string, videoId: string) => {
  answer({ ...last, kicker: 'The end', summary: 'I will rename it.' });
  return call(ASK, id, { videoId, instruction: 'Rename it', sceneId: last.id });
};
const editBoard = async (id: string, sceneId: string) => {
  const board = (await database().collection('storyboards').findOne({ _id: id as never }))!;
  const { narration } = board.plan.scenes.find((s: { id: string }) => s.id === sceneId);
  expect((await callAny(SAVE_BOARD as never, id, { expectedRevision: board.revision, changes: { [sceneId]: `${narration} Really.` } })).status).toBe(200);
};
const boardScene = async (id: string, sceneId: string) => (await database().collection('storyboards').findOne({ _id: id as never }))!.plan.scenes.find((s: { id: string }) => s.id === sceneId);

it('offers a new version for a scene that only moved, and does not promise what it did not do', async () => {
  const { id, videoId } = await made();
  const [a, b, ...rest] = plan.scenes;
  answer({ ...plan, scenes: [b, a, ...rest], summary: 'I will move it.' });
  const moved = await call(ASK, id, { videoId, instruction: 'Move the second scene first' });
  expect(moved.data).toMatchObject({ changed: true, state: { video: { proposal: { requests: [{ instruction: 'Move the second scene first' }] } } } });
  answer({ ...last, summary: 'I will move it.' });
  expect((await call(ASK, id, { videoId, instruction: 'Move this up', sceneId: last.id })).data).toMatchObject({ changed: false, summary: expect.stringMatching(/change nothing.*Whole video/) });
});

it('puts chat changes and approved storyboard edits in one version, from either button', async () => {
  const { id, videoId } = await made();
  const first = plan.scenes[0]!;
  await rename(id, videoId);
  await editBoard(id, first.id);
  expect(await call(DECIDE, id, { videoId, make: true })).toMatchObject({ status: 422, error: { message: expect.stringMatching(/Approve it first/) } });
  await approveBoard(id);
  await call(POST, id);
  await run();
  const { data } = await call(GET, id);
  expect(data).toMatchObject({ storyboard: 'same', video: { proposal: null } });
  expect(data.video!.scenes[0]!.scene.narration).toMatch(/Really\.$/);
  expect(data.video!.scenes.at(-1)!.scene.kicker).toBe('The end');
  expect(await boardScene(id, last.id)).toMatchObject({ kicker: 'The end' });
});

it('makes nothing when both changed the same scene, and says so', async () => {
  const { id, videoId } = await made();
  await rename(id, videoId);
  await editBoard(id, last.id);
  await approveBoard(id);
  for (const reply of [await call(POST, id), await call(DECIDE, id, { videoId, make: true })]) {
    expect(reply).toMatchObject({ status: 409, error: { code: 'CHANGES_CLASH', message: expect.stringContaining(last.kicker) } });
  }
  expect(launched).toHaveLength(0);
  await call(DECIDE, id, { videoId, make: false });
  expect((await call(POST, id)).status).toBe(202);
});

it('keeps both when the storyboard is edited while a new version is made', async () => {
  const { id, videoId } = await made();
  const first = plan.scenes[0]!;
  await rename(id, videoId);
  await call(DECIDE, id, { videoId, make: true });
  const render = tools().render;
  await run({ render: async (...a) => { await render(...a); await editBoard(id, first.id); expect((await rename(id, videoId)).error.code).toBe('PROJECT_BUSY'); } });
  const { data } = await call(GET, id);
  expect(data).toMatchObject({ storyboard: 'unapproved', video: { missingInStoryboard: false } });
  expect((await boardScene(id, first.id)).narration).toMatch(/Really\.$/);
  expect((await boardScene(id, last.id)).kicker).toBe('The end');

  // The same scene this time: the edit stays, and the screen is told.
  const next = data.video!.id;
  await approveBoard(id);
  await call(POST, id);
  await run();
  const newest = (await call(GET, id)).data.video!.id;
  expect(newest).not.toBe(next);
  answer({ ...last, kicker: 'Goodbye', summary: 'I will rename it.' });
  await call(ASK, id, { videoId: newest, instruction: 'Again', sceneId: last.id });
  await call(DECIDE, id, { videoId: newest, make: true });
  await run({ render: async (...a) => { await render(...a); await editBoard(id, last.id); } });
  expect((await call(GET, id)).data).toMatchObject({ storyboard: 'unapproved', video: { missingInStoryboard: true } });
  expect(await boardScene(id, last.id)).toMatchObject({ kicker: 'The end', narration: expect.stringMatching(/Really\.$/) });
});

it('forgets a failed new version once the earlier video is approved or the change is dropped', async () => {
  const { id, videoId } = await made();
  vi.spyOn(console, 'error').mockImplementation(() => {});
  const attention = async () => (await findProject(people.asha, id))!.flags.needsAttention;
  for (const settle of [() => call(APPROVE, id, { videoId }), () => call(DECIDE, id, { videoId, make: false })]) {
    await rename(id, videoId);
    await call(DECIDE, id, { videoId, make: true });
    await run({ render: async () => Promise.reject(new Error('broken')) });
    expect((await call(GET, id)).data).toMatchObject({ failed: expect.any(String), video: { id: videoId } });
    expect(await attention()).toBe(true);
    await settle();
    expect((await call(GET, id)).data.failed).toBeNull();
    expect(await attention()).toBe(false);
    await call(DECIDE, id, { videoId, make: false });
  }
});

it('ends a task whose process is gone without opening the Video page', async () => {
  const id = await approved();
  const die = () => database().collection('jobs').updateOne({ projectId: id, type: 'video', state: 'running' }, { $set: { expiresAt: new Date(0) } });
  const status = async () => projectStatus((await findProject(people.asha, id))!);
  await call(POST, id);
  await settleTasks(people.asha);
  expect(await status()).toBe('creating');
  await die();
  // What the dashboard does.
  await settleTasks(people.asha);
  expect(await status()).toBe('attention');
  await call(POST, id);
  await die();
  expect((await callAny(WRITE_BOARD as never, id, { replace: true })).status).toBe(202);
});

it('says why the storyboard and the video have to wait for each other', async () => {
  const { id, videoId } = await made();
  await rename(id, videoId);
  await callAny(WRITE_BOARD as never, id, { replace: true });
  expect(await call(DECIDE, id, { videoId, make: true })).toMatchObject({ status: 409, error: { code: 'PROJECT_BUSY', message: expect.stringMatching(/storyboard is being written/) } });
  await database().collection('jobs').updateOne({ projectId: id, state: 'running' }, { $set: { expiresAt: new Date(0) } });
  expect((await call(DECIDE, id, { videoId, make: true })).status).toBe(200);
  expect(await callAny(WRITE_BOARD as never, id, { replace: true })).toMatchObject({ status: 409, error: { code: 'PROJECT_BUSY', message: expect.stringMatching(/video is being made/) } });
});

it('renders one video at a time, also when the later one gets there first', async () => {
  const [a, b] = [await approved(), await approved()];
  await call(POST, a);
  await call(POST, b);
  const [first, second] = launched.splice(0);
  const { render } = tools();
  const order: string[] = [];
  let other: Promise<void> | undefined;
  await makeVideo(people.asha, second!, tools({
    async render(...args) {
      other = makeVideo(people.asha, first!, tools({ render: async (...x) => { order.push('first'); await render(...x); } }));
      await vi.waitFor(async () => expect(await database().collection('jobs').findOne({ _id: first as never })).toHaveProperty('queuedAt'), 10_000);
      await new Promise((r) => setTimeout(r, 300));
      await render(...args);
      order.push('second');
    },
  }));
  await other;
  expect(order).toEqual(['second', 'first']);
  expect((await call(GET, a)).data.video).not.toBeNull();
});

it('names a download after a title with an emoji where it is cut', async () => {
  const { id, videoId } = await made();
  await database().collection('projects').updateOne({ _id: id as never }, { $set: { title: `${'a'.repeat(79)}😀 end` } });
  const { status, headers } = await file(id, videoId, 'video.mp4', {}, people.asha, '?download');
  expect([status, headers.get('content-disposition')]).toEqual([200, expect.stringContaining(`${encodeURIComponent('😀')}.mp4`)]);
});
