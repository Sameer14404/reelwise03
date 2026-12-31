import 'server-only';
import { setTimeout as sleep } from 'node:timers/promises';
import type { ProblemKind } from '../contracts/publish';
import { markExpired, tokenFor } from '../domain/connection';
import type { OwnerContext } from '../domain/context';
import { ALIVE_MS, coverMs, failPost, finishPost, movePost, ON_ITS_WAY, posts, recheckSchedules, type Post } from '../domain/posts';
import { containerStatus, createContainer, findPost, InstagramError, postLink, publishContainer, uploadVideo } from '../providers/instagram';
import { withVideoFile } from '../storage/media';

const BEAT_MS = 10_000;
/** Instagram usually needs well under a minute. */
const PREPARE_MS = 15 * 60_000;
/** How long to look for a post whose confirmation got lost: about three minutes. */
const CHECKS = [2, 5, 10, 20, 30, 60, 60];
class Gone extends Error {}

/** Reasons Instagram gives for a video it could not process that say nothing about the video itself. */
const HICCUPS = ['2207001', '2207003', '2207020', '2207032', '2207053'];

/** Sends one video to Instagram, or finds out what became of one that was sent. It never makes a second post. */
export async function publishPost(owner: OwnerContext, postId: string, pause: (seconds: number) => Promise<unknown> = (s) => sleep(s * 1000)): Promise<void> {
  const post = await posts(owner).findOne({ _id: postId, state: { $in: ON_ITS_WAY } });
  if (!post) return;
  // Reports that this process is alive.
  const beat = () => movePost(owner, post, ON_ITS_WAY, { expiresAt: new Date(Date.now() + ALIVE_MS) });
  const beating = setInterval(() => void beat().catch(() => {}), BEAT_MS);
  try {
    const login = await tokenFor(owner, post.account.id);
    if (!login) {
      await (post.submittedAt ? unsure(owner, post) : failPost(owner, post, 'signin'));
      return await recheckSchedules(owner);
    }
    try {
      if (post.submittedAt) await confirm(owner, post, login.token, pause, null);
      else await send(owner, post, login.token, pause);
    } catch (e) {
      if (e instanceof InstagramError && e.kind === 'signin') {
        await markExpired(owner, login.sealed);
        // The dashboard warns about the other scheduled posts. What went wrong with this one matters more than a problem here.
        await recheckSchedules(owner).catch(() => {});
      }
      throw e;
    }
  } catch (e) {
    if (e instanceof Gone) return;
    console.error(`${new Date().toISOString()} ${postId} was not posted: ${e instanceof InstagramError ? e.message : e instanceof Error ? e.name : 'unknown error'}`);
    // Whether it is online is unknown from the moment it was submitted, whatever went wrong here afterwards.
    const now = await posts(owner).findOne({ _id: postId });
    if (now?.submittedAt && !(e instanceof InstagramError && e.refused)) await unsure(owner, post);
    else await failPost(owner, post, e instanceof InstagramError ? problemOf(e) : 'stopped');
  } finally {
    clearInterval(beating);
  }
}

const problemOf = ({ kind }: InstagramError): ProblemKind => (kind === 'silent' ? 'temporary' : kind);
const unsure = (owner: OwnerContext, post: Post) => movePost(owner, post, ['posting'], { state: 'unknown', expiresAt: null });

async function send(owner: OwnerContext, post: Post, token: string, pause: (seconds: number) => Promise<unknown>) {
  const cover = await coverMs(owner, post);
  const enter = async (change: Partial<Post>) => {
    if (!(await movePost(owner, post, ['sending', 'preparing'], change))) throw new Gone();
  };
  // Fetched before anything is sent, so a problem with our own storage changes nothing at Instagram.
  await withVideoFile(post.projectId, post.video.id, (file) => prepare(post, token, pause, file, cover, enter));

  // Written down first: if this process dies now, the next one knows that it must check instead of sending.
  post.submittedAt = new Date();
  if (!(await movePost(owner, post, ['preparing'], { state: 'posting', submittedAt: post.submittedAt }))) throw new Gone();
  let mediaId: string;
  try {
    mediaId = await publishContainer(token, post.account.id, post.container!);
  } catch (e) {
    if (!(e instanceof InstagramError)) throw e;
    return confirm(owner, post, token, pause, e);
  }
  const permalink = await postLink(token, mediaId).catch(() => pause(3).then(() => postLink(token, mediaId)).catch(() => null));
  await save(owner, post, { mediaId, permalink, publishedAt: new Date() }, pause);
}

/** Hands the video to Instagram, without making it visible. */
async function prepare(
  post: Post, token: string, pause: (seconds: number) => Promise<unknown>, file: string, cover: number, enter: (change: Partial<Post>) => Promise<void>,
) {
  const started = Date.now();
  // Preparing makes nothing visible, so it can be tried again freely.
  for (let attempt = 1; ; attempt++) {
    try {
      await enter({ state: 'sending' });
      post.container = await createContainer(token, post.account.id, { caption: post.caption, coverMs: cover });
      await enter({ container: post.container });
      await uploadVideo(token, post.container, file);
      await enter({ state: 'preparing' });
      await prepared(token, post.container, pause, started);
      break;
    } catch (e) {
      const again = e instanceof InstagramError && ['temporary', 'silent'].includes(e.kind) && attempt < 3 && Date.now() - started < PREPARE_MS / 2;
      if (!again) throw e;
      await pause(attempt * 5);
    }
  }
}

/** Waits until Instagram has processed the video. */
async function prepared(token: string, container: string, pause: (seconds: number) => Promise<unknown>, started: number) {
  for (let tries = 0; Date.now() - started < PREPARE_MS && tries < 60; tries++) {
    await pause(Math.min(3 + tries * 3, 30));
    const { status, subcode } = await containerStatus(token, container).catch((e) => {
      // A missed answer to a question is no reason to stop.
      if (e instanceof InstagramError && ['temporary', 'silent'].includes(e.kind)) return { status: 'IN_PROGRESS' as const, subcode: '' };
      throw e;
    });
    if (status === 'FINISHED') return;
    if (status === 'ERROR') throw new InstagramError(HICCUPS.includes(subcode) ? 'temporary' : 'rejected', `container ${subcode || 'error'}`);
    if (status === 'EXPIRED') throw new InstagramError('temporary', 'container expired');
  }
  throw new InstagramError('temporary', 'still not prepared');
}

/** Asks Instagram whether the post is online. `problem` is what the attempt to publish said. */
async function confirm(owner: OwnerContext, post: Post, token: string, pause: (seconds: number) => Promise<unknown>, problem: InstagramError | null) {
  for (const seconds of problem?.refused ? [1] : CHECKS) {
    await pause(seconds);
    const status = await containerStatus(token, post.container!).then((s) => s.status, () => null);
    if (status === 'PUBLISHED') {
      const found = await findPost(token, post.account.id, post.caption, post.submittedAt!).catch(() => null);
      return save(owner, post, { mediaId: found?.id ?? null, permalink: found?.permalink ?? null, publishedAt: post.submittedAt }, pause);
    }
    // These can no longer turn into a post.
    if (status === 'ERROR' || status === 'EXPIRED') throw new InstagramError(problem?.kind ?? 'temporary', `container ${status}`, true);
  }
  throw problem ?? new InstagramError('silent', 'not confirmed');
}

/** The post is online, so a moment without the database must not lose that. */
async function save(owner: OwnerContext, post: Post, result: Pick<Post, 'mediaId' | 'permalink' | 'publishedAt'>, pause: (seconds: number) => Promise<unknown>) {
  for (let tries = 0; ; tries++) {
    try {
      return void (await finishPost(owner, post, result));
    } catch (e) {
      if (tries === 5) throw e;
      await pause(5);
    }
  }
}
