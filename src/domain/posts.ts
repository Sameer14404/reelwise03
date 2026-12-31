import 'server-only';
import { takeAttempt } from '../auth/rate-limit';
import { newId } from '../contracts/ids';
import {
  captionProblem, sameTime, scheduleProblem,
  type ChangePostBody, type InstagramAccount, type PostBody, type PostState, type PostView, type ProblemKind, type PublishState, type Schedule,
} from '../contracts/publish';
import { database } from '../db/client';
import { owned, type OwnedDoc } from '../db/owned';
import { launchPost } from '../workflows/launch';
import { readConnection } from './connection';
import type { OwnerContext } from './context';
import { DomainError, notFound } from './errors';
import { projects } from './projects';
import { videos } from './videos';

/** One post on Instagram. The video, caption and account are fixed here, so later work on the project cannot change them. */
export type Post = OwnedDoc & {
  schemaVersion: 1;
  projectId: string;
  revision: number;
  video: { id: string; seconds: number };
  caption: string;
  account: InstagramAccount;
  state: PostState;
  /** Waiting, on its way, or not sure whether it arrived. A project has at most one of these; a database index makes sure of it. */
  open?: true;
  schedule: { at: Date; local: string; timeZone: string } | null;
  /** Instagram's name for the prepared post. */
  container: string | null;
  /** Set just before the call that makes the post visible. From then on it must be checked, never simply sent again. */
  submittedAt: Date | null;
  mediaId: string | null;
  permalink: string | null;
  publishedAt: Date | null;
  problem: PostView['problem'];
  /** The person has seen the problem. */
  dismissed?: true;
  /** The process that is posting renews this. Later than this means it died. */
  expiresAt: Date | null;
  /** Set with every change that the dashboard shows, and removed once the project's flags follow it. */
  flagsDue?: Date;
  createdAt: Date;
};

export const ALIVE_MS = 60_000;
/** After this a scheduled post is not sent anymore, because the person may no longer want it at such a different time. */
const LATE_MS = 15 * 60_000;
/** Normally the flags follow at once. After this, the update was interrupted. */
const FLAGS_MS = 10_000;
export const ON_ITS_WAY: PostState[] = ['sending', 'preparing', 'posting'];

export const posts = (owner: OwnerContext) => owned<Post>(owner, 'publishIntents');
const everyones = () => database().collection<Post>('publishIntents');

const PROBLEMS: Record<ProblemKind, { title: string; message: string }> = {
  signin: { title: 'Instagram needs you to sign in again', message: 'Your connection ended. Connect again, then post. Nothing was posted.' },
  stopped: { title: 'Posting was interrupted', message: 'Reelwise stopped before the video was sent. Nothing was posted.' },
  late: { title: 'The scheduled time was missed', message: 'Reelwise was not running at that time. Nothing was posted. Post it now or choose a new time.' },
  limit: { title: 'You reached today’s limit on Instagram', message: 'Instagram allows a limited number of posts from apps in 24 hours. Nothing was posted. Try again tomorrow.' },
  account: { title: 'Instagram has limited your account', message: 'Open the Instagram app and follow the steps it shows, then try again. Nothing was posted.' },
  rejected: { title: 'Instagram did not accept this post', message: 'Check the caption, then try again. If it happens again, download the video and post it in the Instagram app. Nothing was posted.' },
  temporary: { title: 'Instagram is having problems', message: 'This is on Instagram’s side. Nothing was posted. Please try again in a few minutes.' },
};

const view = (p: Post): PostView => ({
  id: p._id,
  revision: p.revision,
  state: p.state as PostView['state'],
  video: p.video,
  caption: p.caption,
  username: p.account.username,
  schedule: p.schedule && { ...p.schedule, at: p.schedule.at.toISOString() },
  publishedAt: p.publishedAt?.toISOString() ?? null,
  permalink: p.permalink,
  problem: p.problem,
});

export async function readPublish(owner: OwnerContext, projectId: string): Promise<PublishState> {
  await settlePosts({ ownerId: owner.ownerId, projectId });
  const [project, connection, history] = await Promise.all([
    projects(owner).findOne({ _id: projectId }),
    readConnection(owner),
    posts(owner).find({ projectId, state: { $ne: 'cancelled' }, dismissed: { $exists: false } }, { sort: { createdAt: -1 } }),
  ]);
  if (!project) throw notFound();
  const video = project.video ?? null;
  const post = history.find((p) => p.open) ?? history[0] ?? null;
  // There is a newer version to share, so an older one that is online already is only mentioned.
  const older = post?.state === 'published' && video?.approved === true && video.id !== post.video.id;
  return {
    asOf: Date.now(),
    video,
    caption: project.postCaption ?? '',
    connection,
    post: post && !older ? view(post) : null,
    earlier: older ? { permalink: post.permalink } : null,
  };
}

/** Keeps the dashboard's status in line with the posts. */
async function refreshFlags(owner: OwnerContext, projectId: string): Promise<void> {
  const [project, connection, all] = await Promise.all([projects(owner).findOne({ _id: projectId }), readConnection(owner), posts(owner).find({ projectId }, { sort: { createdAt: -1 } })]);
  if (!project) return;
  const history = all.filter((p) => p.state !== 'cancelled' && !p.dismissed);
  const now = history.find((p) => p.open) ?? history[0];
  const moving = now !== undefined && ON_ITS_WAY.includes(now.state);
  const scheduled = now?.state === 'scheduled';
  // It cannot be posted at its time unless the person signs in again.
  const stuck = scheduled && connection.state !== 'connected';
  const online = history.filter((p) => p.state === 'published');
  await projects(owner).updateOne(
    { _id: projectId },
    {
      $set: {
        'flags.scheduled': scheduled,
        'flags.published': online.length > 0,
        'flags.post': moving ? 'posting' : stuck || now?.state === 'failed' || now?.state === 'unknown' ? 'trouble' : null,
        'flags.ready': project.video !== undefined && !moving && !scheduled && !online.some((p) => p.video.id === project.video!.id),
      },
    },
  );
  // Only what was read here: a later change needs a refresh of its own.
  for (const { _id, flagsDue } of all) if (flagsDue) await posts(owner).updateOne({ _id, flagsDue }, { $unset: { flagsDue: '' } });
}

/** After the login ended or came back: whether scheduled posts can go out. */
export async function recheckSchedules(owner: OwnerContext): Promise<void> {
  for (const { _id, projectId } of await posts(owner).find({ state: 'scheduled' })) {
    await posts(owner).updateOne({ _id }, { $set: { flagsDue: new Date() } });
    await refreshFlags(owner, projectId);
  }
}

/** Changes a post only if it is still in one of these states. False if it is not. */
export async function movePost(owner: OwnerContext, { _id, projectId }: Pick<Post, '_id' | 'projectId'>, from: PostState[], change: Partial<Post>): Promise<boolean> {
  const { matchedCount } = await posts(owner).updateOne({ _id, state: { $in: from } }, { $set: { ...change, ...(change.state && { flagsDue: new Date() }) } });
  if (matchedCount && change.state) await refreshFlags(owner, projectId);
  return matchedCount > 0;
}

async function close(owner: OwnerContext, { _id, projectId }: Pick<Post, '_id' | 'projectId'>, from: PostState[], change: Partial<Post>): Promise<boolean> {
  const { matchedCount } = await posts(owner).updateOne({ _id, state: { $in: from } }, { $set: { ...change, expiresAt: null, flagsDue: new Date() }, $unset: { open: '' } });
  if (matchedCount) await refreshFlags(owner, projectId);
  return matchedCount > 0;
}

/** Only for posts that are certainly not online. */
export const failPost = (owner: OwnerContext, post: Pick<Post, '_id' | 'projectId'>, kind: ProblemKind, from = ON_ITS_WAY, text = PROBLEMS[kind]) =>
  close(owner, post, from, { state: 'failed', problem: { kind, ...text } });

export const finishPost = (owner: OwnerContext, post: Post, { mediaId, permalink, publishedAt }: Pick<Post, 'mediaId' | 'permalink' | 'publishedAt'>) =>
  close(owner, post, [...ON_ITS_WAY, 'unknown'], { state: 'published', mediaId, permalink, publishedAt });

const lease = () => new Date(Date.now() + ALIVE_MS);
const changedElsewhere = () => new DomainError('REVISION_CONFLICT', 409, 'This post was changed in another tab, or it is being posted already. Here is how it stands now.');

/** A time that stays as it was is not checked again, so the caption can be corrected until the last moment. */
function checked(caption: string, schedule: Schedule | null, before?: Schedule | null) {
  const kept = schedule && before && sameTime(schedule, before);
  const problem = captionProblem(caption) ?? (schedule && !kept ? scheduleProblem(schedule, Date.now()) : null);
  if (problem) throw new DomainError('INVALID_POST', 422, problem);
  return schedule && { ...schedule, at: new Date(schedule.at) };
}

/** Posts now, or puts it on the schedule. Doing it twice changes nothing: the first one counts. */
export async function createPost(owner: OwnerContext, projectId: string, input: PostBody): Promise<void> {
  const [project, connection, history] = await Promise.all([projects(owner).findOne({ _id: projectId }), readConnection(owner), posts(owner).find({ projectId })]);
  if (!project) throw notFound();
  if (history.some((p) => p.open)) return;
  if (project.video?.id !== input.videoId || !project.video.approved) throw new DomainError('VIDEO_NOT_APPROVED', 409, 'The video changed since. Approve it on the Video step first.');
  if (connection.state !== 'connected') throw new DomainError('RECONNECT_REQUIRED', 409, 'Connect your Instagram account first.');
  if (connection.account!.id !== input.accountId) throw new DomainError('DESTINATION_CHANGED', 409, `Your Instagram account is now @${connection.account!.username}. Check it, then try again.`);
  if (history.some((p) => p.state === 'published' && p.video.id === input.videoId && p.account.id === input.accountId)) {
    throw new DomainError('ALREADY_PUBLISHED', 409, 'This video is on this Instagram account already.');
  }
  const schedule = checked(input.caption, input.schedule);
  await takeAttempt('post:owner', owner.ownerId);
  const _id = newId('pub');
  try {
    await posts(owner).insertOne({
      _id, schemaVersion: 1, projectId, revision: 1, video: { id: project.video.id, seconds: project.video.seconds }, caption: input.caption, account: connection.account!,
      state: schedule ? 'scheduled' : 'sending', open: true, schedule, container: null, submittedAt: null, mediaId: null, permalink: null, publishedAt: null,
      problem: null, expiresAt: schedule ? null : lease(), flagsDue: new Date(), createdAt: new Date(),
    });
  } catch (e) {
    if ((e as { code?: number }).code === 11000) return;
    throw e;
  }
  await dismissFailures(owner, { projectId });
  await projects(owner).updateOne({ _id: projectId }, { $set: { postCaption: input.caption, updatedAt: new Date() } });
  await refreshFlags(owner, projectId);
  if (!schedule) launchPost(owner.ownerId, _id);
}

/** A new caption or time for a scheduled post. Without a time it is posted now. */
export async function changePost(owner: OwnerContext, projectId: string, { postId, expectedRevision, caption, schedule: wanted }: ChangePostBody): Promise<void> {
  // The revision makes sure that this is still the same time when it is written.
  const post = await posts(owner).findOne({ _id: postId, projectId, state: 'scheduled', revision: expectedRevision });
  if (!post) throw changedElsewhere();
  const schedule = checked(caption, wanted, view(post).schedule);
  if (!schedule && (await readConnection(owner)).state !== 'connected') throw new DomainError('RECONNECT_REQUIRED', 409, 'Connect your Instagram account first.');
  const { matchedCount } = await posts(owner).updateOne(
    { _id: postId, projectId, state: 'scheduled', revision: expectedRevision },
    { $set: { caption, schedule, flagsDue: new Date(), ...(!schedule && { state: 'sending' as const, expiresAt: lease() }) }, $inc: { revision: 1 } },
  );
  if (!matchedCount) throw changedElsewhere();
  await projects(owner).updateOne({ _id: projectId }, { $set: { postCaption: caption } });
  await refreshFlags(owner, projectId);
  if (!schedule) launchPost(owner.ownerId, postId);
}

export async function cancelPost(owner: OwnerContext, projectId: string, { postId, expectedRevision }: { postId: string; expectedRevision: number }): Promise<void> {
  const post = await posts(owner).findOne({ _id: postId, projectId, revision: expectedRevision });
  if (!post || !(await close(owner, post, ['scheduled'], { state: 'cancelled' }))) throw changedElsewhere();
}

/** The person's answer to "was it posted?", or to a problem they have read. */
export async function resolvePost(owner: OwnerContext, projectId: string, postId: string, answer: 'check' | 'posted' | 'not_posted' | 'dismiss'): Promise<void> {
  const post = await posts(owner).findOne({ _id: postId, projectId });
  if (!post) throw notFound();
  if (answer === 'dismiss') {
    if (post.state === 'failed') await posts(owner).updateOne({ _id: postId }, { $set: { dismissed: true, flagsDue: new Date() } });
    return refreshFlags(owner, projectId);
  }
  // Another tab may have answered already.
  if (post.state !== 'unknown') return;
  if (answer === 'posted') await finishPost(owner, post, { mediaId: null, permalink: null, publishedAt: post.submittedAt });
  else if (answer === 'not_posted') await close(owner, post, ['unknown'], { state: 'failed', dismissed: true });
  else if (await movePost(owner, post, ['unknown'], { state: 'posting', expiresAt: lease() })) launchPost(owner.ownerId, postId);
}

export async function dismissFailures(owner: OwnerContext, { projectId, kind }: { projectId?: string; kind?: ProblemKind }): Promise<void> {
  const failed = await posts(owner).find({ state: 'failed', dismissed: { $exists: false }, ...(projectId && { projectId }), ...(kind && { 'problem.kind': kind }) });
  for (const post of failed) {
    await posts(owner).updateOne({ _id: post._id }, { $set: { dismissed: true, flagsDue: new Date() } });
    await refreshFlags(owner, post.projectId);
  }
}

/** Posts of this person that are on their way, or whose outcome is not known yet. They need the login they started with. */
export const unsettledPost = (owner: OwnerContext) => posts(owner).findOne({ state: { $in: [...ON_ITS_WAY, 'unknown'] } });

/** A schedule belongs to the account it was made for, so it never moves to another one. */
export async function stopSchedules(owner: OwnerContext, keepAccountId?: string): Promise<void> {
  for (const post of await posts(owner).find({ state: 'scheduled', ...(keepAccountId && { 'account.id': { $ne: keepAccountId } }) })) {
    await failPost(owner, post, 'stopped', ['scheduled'], { title: 'The schedule was stopped', message: `Reelwise is no longer connected to @${post.account.username}. Nothing was posted. Choose what to do with this video.` });
  }
}

export async function saveCaption(owner: OwnerContext, projectId: string, caption: string): Promise<void> {
  const { matchedCount } = await projects(owner).updateOne({ _id: projectId }, { $set: { postCaption: caption } });
  if (!matchedCount) throw notFound();
}

/** Starts the scheduled posts whose time has come, picks up posts whose process died, and finishes interrupted updates of the dashboard. For everyone, or for one project. */
export async function settlePosts(only: { ownerId?: string; projectId?: string } = {}): Promise<void> {
  const now = new Date();
  const [stale, due, behind] = await Promise.all([
    everyones().find({ ...only, state: { $in: ON_ITS_WAY }, expiresAt: { $lt: now } }).toArray(),
    everyones().find({ ...only, state: 'scheduled', 'schedule.at': { $lte: now } }).toArray(),
    everyones().find({ ...only, flagsDue: { $lt: new Date(now.getTime() - FLAGS_MS) } }).toArray(),
  ]);
  for (const post of behind) await refreshFlags({ ownerId: post.ownerId }, post.projectId);
  for (const post of stale) {
    if (!post.submittedAt) await failPost({ ownerId: post.ownerId }, post, 'stopped', ['sending', 'preparing']);
    // It may be online already. A new process finds out; it does not post again.
    else if (await claim(post, { expiresAt: post.expiresAt }, {})) launchPost(post.ownerId, post._id);
  }
  for (const post of due) {
    if (now.getTime() - post.schedule!.at.getTime() > LATE_MS) await failPost({ ownerId: post.ownerId }, post, 'late', ['scheduled']);
    else if (await claim(post, { revision: post.revision }, { state: 'sending' })) {
      await refreshFlags({ ownerId: post.ownerId }, post.projectId);
      launchPost(post.ownerId, post._id);
    }
  }
}

/** Only one of several servers gets it. */
async function claim(post: Post, unchanged: Partial<Post>, change: Partial<Post>): Promise<boolean> {
  const { matchedCount } = await everyones().updateOne({ _id: post._id, ownerId: post.ownerId, state: post.state, ...unchanged }, { $set: { ...change, expiresAt: lease(), ...(change.state && { flagsDue: new Date() }) } });
  return matchedCount > 0;
}

/** Late in the first scene, like the picture on the dashboard. */
export async function coverMs(owner: OwnerContext, post: Post): Promise<number> {
  const video = await videos(owner).findOne({ _id: post.video.id });
  return Math.max(0, Math.round(((video?.sceneStarts[1] ?? post.video.seconds) - 0.5) * 1000));
}
