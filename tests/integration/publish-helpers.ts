import { randomBytes } from 'node:crypto';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, beforeEach, vi } from 'vitest';
import { GET as CALLBACK } from '@/app/api/instagram/callback/route';
import { POST as CONNECT } from '@/app/api/instagram/connect/route';
import { DELETE as DISCONNECT, PATCH as CHOOSE } from '@/app/api/instagram/connection/route';
import { PATCH as SAVE_CAPTION } from '@/app/api/projects/[id]/publish/caption/route';
import { DELETE, GET, PATCH, POST } from '@/app/api/projects/[id]/publish/route';
import { appOrigin } from '@/src/auth/auth';
import { newId } from '@/src/contracts/ids';
import { localTime, type PublishState } from '@/src/contracts/publish';
import { database } from '@/src/db/client';
import { findProject } from '@/src/domain/projects';
import { videoPath } from '@/src/storage/files';
import { publishPost } from '@/src/workflows/publish';
import { fakeMeta } from '../fake-meta';
import { launched } from './launched';
import { idea, people, plan, type Handler, type Person } from './storyboard-helpers';

const data = mkdtempSync(path.join(tmpdir(), 'reelwise-test-'));
export let meta: Awaited<ReturnType<typeof fakeMeta>>;
/** What was written to the log. */
export const logged: string[] = [];
beforeAll(async () => {
  meta = await fakeMeta();
  Object.assign(process.env, {
    REELWISE_DATA_DIR: data, INSTAGRAM_FAKE_URL: meta.url, INSTAGRAM_REDIRECT_URL: '', META_APP_ID: 'app', META_APP_SECRET: 'app-secret', META_LOGIN_CONFIG_ID: 'config',
    INSTAGRAM_TOKEN_KEY: randomBytes(32).toString('base64'),
  });
});
beforeEach(async () => {
  meta.reset();
  launched.length = 0;
  logged.length = 0;
  vi.spyOn(console, 'error').mockImplementation((...words) => void logged.push(words.join(' ')));
  await Promise.all(['instagramConnections', 'publishIntents', 'oauthStates'].map((name) => database().collection(name).deleteMany({})));
});
afterAll(async () => {
  await meta.close();
  rmSync(data, { recursive: true, force: true });
});

type Reply = { status: number; data: PublishState; error: { code: string; message: string } };
const METHOD = new Map<unknown, string>([[GET, 'GET'], [PATCH, 'PATCH'], [DELETE, 'DELETE'], [SAVE_CAPTION, 'PATCH'], [CHOOSE, 'PATCH'], [DISCONNECT, 'DELETE']]);
export async function call(handler: unknown, id: string, body: object = {}, who: Person | null = people.asha): Promise<Reply> {
  const method = METHOD.get(handler) ?? 'POST';
  const headers = { origin: appOrigin(), 'content-type': 'application/json', ...(who && { cookie: who.cookie }) };
  const response = await (handler as Handler)(new Request(`${appOrigin()}/x`, { method, headers, body: method === 'GET' ? undefined : JSON.stringify(body) }), { params: Promise.resolve({ id }) });
  return { status: response.status, ...(response.status === 204 ? {} : await response.json()) } as Reply;
}
/** Goes through the sign-in on the stand-in for Meta. */
export async function connect(who = people.asha, { projectId, change = (url: URL) => url, cookie = true }: { projectId?: string; change?: (url: URL) => URL; cookie?: boolean } = {}) {
  const headers = { origin: appOrigin(), 'content-type': 'application/json', cookie: who.cookie };
  const start = await CONNECT(new Request(`${appOrigin()}/x`, { method: 'POST', headers, body: JSON.stringify({ projectId }) }));
  const state = start.headers.getSetCookie()[0]!.split(';')[0]!;
  const page = await fetch((await start.json()).data.url, { redirect: 'manual' });
  const back = change(new URL(page.headers.get('location')!));
  const finish = () => CALLBACK(new Request(back, { headers: { cookie: cookie ? `${who.cookie}; ${state}` : who.cookie } }));
  return { finish, back, location: (await finish()).headers.get('location')! };
}
/** A project with an approved video. */
export async function approved(who = people.asha) {
  const id = await idea();
  const videoId = newId('vid');
  mkdirSync(path.dirname(videoPath(id, videoId, 'mp4')), { recursive: true });
  writeFileSync(videoPath(id, videoId, 'mp4'), 'a small video');
  await database().collection<{ _id: string }>('videos').insertOne({ _id: videoId, ownerId: who.ownerId, projectId: id, input: { plan }, seconds: 64, sceneStarts: [0, 6.5], approvedAt: new Date() } as never);
  await database().collection<{ _id: string }>('projects').updateOne({ _id: id }, { $set: { video: { id: videoId, seconds: 64, approved: true }, 'flags.ready': true, 'flags.drafts': false } });
  return { id, videoId };
}
export const accountId = '17841400000000001';
export const soon = (minutes = 60) => {
  const at = Math.ceil((Date.now() + minutes * 60_000) / 60_000) * 60_000;
  return { at: new Date(at).toISOString(), local: localTime(at, 'Asia/Kolkata'), timeZone: 'Asia/Kolkata' };
};
const wait: number[] = [];
export const run = () => Promise.all(launched.splice(0).map((id) => publishPost(people.asha, id, async (seconds) => void wait.push(seconds))));
export const row = (projectId: string) => database().collection('publishIntents').findOne({ projectId }) as Promise<Record<string, any>>;
export const flags = async (id: string) => (await findProject(people.asha, id))!.flags;
export async function posting(caption = 'Rain. #water') {
  const video = await approved();
  await connect();
  const { data: state } = await call(POST, video.id, { videoId: video.videoId, accountId, caption, schedule: null });
  return { ...video, state };
}
