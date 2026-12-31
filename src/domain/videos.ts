import 'server-only';
import { takeAttempt } from '../auth/rate-limit';
import type { VoicePreset } from '../contracts/draft';
import { newId } from '../contracts/ids';
import type { TargetSeconds } from '../contracts/length';
import type { Plan } from '../contracts/plan';
import { mergePlans, planChanged, readyPlan } from '../contracts/storyboard';
import type { VideoStage, VideoState, VideoView } from '../contracts/video';
import { owned, type OwnedDoc } from '../db/owned';
import type { OwnerContext } from './context';
import { readDraft } from './drafts';
import { DomainError, notFound } from './errors';
import { projects, touchProject } from './projects';
import { approvals, boards, planner, reason } from './storyboards';
import { endTask, refuseIfBusy, settleTasks } from './tasks';

/** Everything a video is made from, copied, so nothing that happens later can change it. */
type Input = {
  plan: Plan;
  voicePreset: VoicePreset;
  targetSeconds: TargetSeconds;
  approvalId: string;
  storyboardRevision: number;
  /** Set when the plan comes from "Ask for changes" on a finished video instead of from the storyboard. */
  changeOf?: string;
  /** The storyboard as it was before that change. Tells later storyboard edits apart from it. */
  base?: Plan;
};
export type Video = OwnedDoc & {
  schemaVersion: 1;
  projectId: string;
  input: Input;
  seconds: number;
  bytes: number;
  sceneStarts: number[];
  proposal: { plan: Plan; requests: { instruction: string; summary: string }[] } | null;
  approvedAt: Date | null;
  missingInStoryboard?: boolean;
  createdAt: Date;
};
export type VideoJob = OwnedDoc & {
  schemaVersion: 1;
  projectId: string;
  type: 'video';
  /** "saving" can no longer be cancelled. */
  state: 'running' | 'saving' | 'succeeded' | 'failed' | 'cancelled';
  stage: VideoStage;
  scene: { now: number; of: number } | null;
  percent: number | null;
  /** When it was ready to render. Videos are rendered in this order. */
  queuedAt?: Date;
  input: Input;
  error: string | null;
  createdAt: Date;
  /** Moved forward all the time by the process that makes the video. In the past means that process is gone. */
  expiresAt: Date;
};

export const videos = (owner: OwnerContext) => owned<Video>(owner, 'videos');
export const videoJobs = (owner: OwnerContext) => owned<VideoJob>(owner, 'jobs');

export const ALIVE_MS = 60_000;

const isActive = (job: VideoJob) => job.state === 'running' || job.state === 'saving';

const view = (v: Video): VideoView => ({
  id: v._id,
  seconds: v.seconds,
  voicePreset: v.input.voicePreset,
  scenes: v.input.plan.scenes.map((scene, i) => ({ scene, startSeconds: v.sceneStarts[i] ?? 0 })),
  approved: v.approvedAt !== null,
  missingInStoryboard: v.missingInStoryboard ?? false,
  proposal: v.proposal && { requests: v.proposal.requests },
});

async function load(owner: OwnerContext, projectId: string) {
  await settleTasks(owner, projectId);
  const project = await projects(owner).findOne({ _id: projectId });
  if (!project) throw notFound();
  const [video, job, board, draft] = await Promise.all([
    project.video ? videos(owner).findOne({ _id: project.video.id }) : null,
    project.videoJobId ? videoJobs(owner).findOne({ _id: project.videoJobId }) : null,
    boards(owner).findOne({ _id: projectId }),
    readDraft(owner, projectId),
  ]);
  const approved = board?.approval && board.approval.revision === board.revision && board.approval.voicePreset === draft.voicePreset ? board.approval : null;
  return { video, job, approvalId: approved?.id ?? null };
}

export async function readVideo(owner: OwnerContext, projectId: string): Promise<VideoState> {
  const { video, job, approvalId } = await load(owner, projectId);
  return {
    asOf: Date.now(),
    video: video && view(video),
    job: job && isActive(job) ? { stage: job.stage, scene: job.scene, percent: job.percent } : null,
    failed: job?.state === 'failed' ? job.error : null,
    storyboard: !approvalId ? 'unapproved' : approvalId === video?.input.approvalId ? 'same' : 'approved',
  };
}

async function start(owner: OwnerContext, projectId: string, input: Input): Promise<string | null> {
  await refuseIfBusy(owner, projectId, 'video');
  await takeAttempt('video:owner', owner.ownerId);
  const _id = newId('job');
  await videoJobs(owner).insertOne({
    _id, schemaVersion: 1, projectId, type: 'video', state: 'running', stage: 'prepare', scene: null, percent: null, input, error: null,
    createdAt: new Date(), expiresAt: new Date(Date.now() + ALIVE_MS),
  });
  // Only one of several requests at the same moment gets the project, so a double click makes one video.
  const { matchedCount } = await projects(owner).updateOne(
    { _id: projectId, activeJobId: null },
    { $set: { activeJobId: _id, videoJobId: _id, 'flags.needsAttention': false } },
  );
  if (matchedCount) return _id;
  await videoJobs(owner).deleteOne({ _id });
  await refuseIfBusy(owner, projectId, 'video');
  return null;
}

/** Starts a video from the approved storyboard. Null when it is already being made, or already made from this approval. */
export async function startVideo(owner: OwnerContext, projectId: string): Promise<string | null> {
  const { video, job, approvalId } = await load(owner, projectId);
  if (job && isActive(job)) return null;
  if (!approvalId) throw new DomainError('INVALID_DRAFT', 422, 'Approve the storyboard first.');
  if (video?.input.approvalId === approvalId) return null;
  return start(owner, projectId, await nextInput(owner, approvalId, video));
}

/** The approved storyboard together with the changes that wait in the chat, so a new version never leaves one of them out. */
async function nextInput(owner: OwnerContext, approvalId: string, video: Video | null): Promise<Input> {
  const approval = await approvals(owner).findOne({ _id: approvalId });
  if (!approval) throw notFound();
  const { plan, voicePreset, targetSeconds, storyboardRevision } = approval;
  if (!video?.proposal) return { plan, voicePreset, targetSeconds, storyboardRevision, approvalId };
  const { plan: both, clash } = mergePlans(video.input.plan, video.proposal.plan, plan);
  const ready = readyPlan(both);
  if (clash.order || clash.scenes.length || !ready.ok) {
    const names = clash.scenes.map((id) => `“${[...plan.scenes, ...video.proposal!.plan.scenes].find((s) => s.id === id)!.kicker}”`).join(', ');
    const what = names ? `Your storyboard edits and your requests in the chat both change ${names}` : 'Your storyboard edits and your requests in the chat both change which scenes there are, or their order';
    throw new DomainError('CHANGES_CLASH', 409, `${what}, so they cannot be combined. Choose “Not now” for the requests, make the new version, then ask again.`);
  }
  return { plan: ready.plan, voicePreset, targetSeconds, storyboardRevision, approvalId: newId('apr'), changeOf: video._id, base: plan };
}

export async function cancelVideo(owner: OwnerContext, projectId: string): Promise<void> {
  const { job } = await load(owner, projectId);
  if (job && isActive(job)) await endTask(owner, job, 'cancelled');
}

/** Finds the video the user is looking at. Another one means a newer version was made in another tab. */
async function current(owner: OwnerContext, projectId: string, videoId: string) {
  const { video, job, approvalId } = await load(owner, projectId);
  if (!video) throw notFound();
  if (video._id !== videoId) throw new DomainError('REVISION_CONFLICT', 409, 'There is a newer version of this video. Reload the page to see it.');
  return { video, job, approvalId };
}

/** The user has seen that a new version failed and goes on with the video they have. */
async function dismissFailure(owner: OwnerContext, projectId: string, job: VideoJob | null) {
  if (job?.state !== 'failed') return;
  await videoJobs(owner).updateOne({ _id: job._id, state: 'failed' }, { $set: { error: null } });
  await projects(owner).updateOne({ _id: projectId, videoJobId: job._id }, { $set: { 'flags.needsAttention': false } });
}

export async function approveVideo(owner: OwnerContext, projectId: string, videoId: string): Promise<VideoState> {
  const { job } = await current(owner, projectId, videoId);
  await videos(owner).updateOne({ _id: videoId, approvedAt: null }, { $set: { approvedAt: new Date() } });
  await projects(owner).updateOne({ _id: projectId, 'video.id': videoId }, { $set: { 'video.approved': true } });
  await dismissFailure(owner, projectId, job);
  return readVideo(owner, projectId);
}

const beingMade = () => new DomainError('PROJECT_BUSY', 409, 'A new version is being made right now. Ask again when it is ready.');

/** Plans a change. Nothing is made yet, and requests add up until "Make new version" or "Not now". */
export async function proposeChange(owner: OwnerContext, projectId: string, input: { videoId: string; instruction: string; sceneId?: string }) {
  const { video, job } = await current(owner, projectId, input.videoId);
  if (job && isActive(job)) throw beingMade();
  const base = video.proposal?.plan ?? video.input.plan;
  if (input.sceneId !== undefined && !base.scenes.some((s) => s.id === input.sceneId)) {
    throw new DomainError('INVALID_SCENE', 422, 'Your earlier requests remove that scene. Choose another one, or the whole video.');
  }
  await takeAttempt('change:owner', owner.ownerId);
  let result: { plan: Plan; summary: string };
  try {
    result = await planner().change(base, input.instruction, video.input.targetSeconds, input.sceneId, true);
  } catch (e) {
    console.error(`Video change failed: ${reason(e)}`);
    throw new DomainError('AI_UNAVAILABLE', 503, 'That change did not work. Nothing was changed. Try again, or say it in another way.', true);
  }
  const changed = planChanged(base, result.plan);
  // The AI can promise something that it then did not do.
  const promised = !changed && /^i(’|')?(ll| will)\b/i.test(result.summary);
  const nothing = `That would change nothing in the video.${input.sceneId === undefined ? '' : ' To move, add or remove a scene, choose “Whole video”.'}`;
  const summary = promised ? nothing : result.summary || (changed ? 'I will make that change.' : nothing);
  if (changed) {
    // Making a new version may have started in another tab while the AI was thinking.
    const now = await current(owner, projectId, input.videoId);
    if (now.job && isActive(now.job)) throw beingMade();
    const requests = [...(video.proposal?.requests ?? []), { instruction: input.instruction, summary }];
    // Two requests at once would each miss the other's change.
    const { matchedCount } = await videos(owner).updateOne(
      { _id: video._id, proposal: video.proposal },
      { $set: { proposal: { plan: result.plan, requests } } },
    );
    if (!matchedCount) throw new DomainError('REVISION_CONFLICT', 409, 'Another change was asked for at the same time. Reload the page and try again.');
  }
  return { state: await readVideo(owner, projectId), summary, changed };
}

export async function dropChanges(owner: OwnerContext, projectId: string, videoId: string): Promise<void> {
  const { job } = await current(owner, projectId, videoId);
  if (job && isActive(job)) throw beingMade();
  await videos(owner).updateOne({ _id: videoId }, { $set: { proposal: null } });
  await dismissFailure(owner, projectId, job);
}

/** "Make new version" is the approval of the changed plan. Null when a video is already being made. */
export async function startVersion(owner: OwnerContext, projectId: string, videoId: string): Promise<string | null> {
  const { video, job, approvalId } = await current(owner, projectId, videoId);
  if (job && isActive(job)) return null;
  if (!video.proposal) throw new DomainError('INVALID_DRAFT', 422, 'Ask for a change first.');
  if (!approvalId) throw new DomainError('INVALID_DRAFT', 422, 'Your storyboard has edits that are not approved. Approve it first, so the new version has everything.');
  return start(owner, projectId, await nextInput(owner, approvalId, video));
}

export type Made = { videoId: string; seconds: number; bytes: number; sceneStarts: number[] };

/** Makes the finished video the current one. False when the project was deleted meanwhile. */
export async function finishVideo(owner: OwnerContext, job: VideoJob, made: Made): Promise<boolean> {
  const { projectId, input } = job;
  const now = new Date();
  const { videoId: _id, ...facts } = made;
  await videos(owner).insertOne({ _id, schemaVersion: 1, projectId, input, ...facts, proposal: null, approvedAt: null, createdAt: now });
  const { matchedCount } = await projects(owner).updateOne(
    { _id: projectId },
    { $set: { video: { id: _id, seconds: made.seconds, approved: false }, 'flags.ready': true, 'flags.drafts': false, 'flags.needsAttention': false } },
  );
  if (!matchedCount) {
    await Promise.all([videos(owner).deleteOne({ _id }), videoJobs(owner).deleteOne({ _id: job._id })]);
    return false;
  }
  if (input.changeOf) {
    await updateStoryboard(owner, job, _id);
    await videos(owner).updateOne({ _id: input.changeOf }, { $set: { proposal: null } });
  }
  await endTask(owner, job, 'succeeded');
  await touchProject(owner, projectId);
  return true;
}

/** Brings the changes from the chat to the storyboard too. */
async function updateStoryboard(owner: OwnerContext, { projectId, input }: VideoJob, videoId: string): Promise<void> {
  const { plan, base, voicePreset, targetSeconds, approvalId, storyboardRevision } = input;
  const revision = storyboardRevision + 1;
  const updatedAt = new Date();
  await approvals(owner).insertOne({ _id: approvalId, schemaVersion: 1, projectId, storyboardRevision: revision, plan, voicePreset, targetSeconds, createdAt: updatedAt });
  const { matchedCount } = await boards(owner).updateOne(
    { _id: projectId, revision: storyboardRevision },
    { $set: { plan, pending: null, approval: { id: approvalId, revision, voicePreset }, updatedAt }, $inc: { revision: 1 } },
  );
  if (matchedCount) return void (await videos(owner).updateOne({ _id: videoId }, { $set: { 'input.storyboardRevision': revision } }));

  // It was edited while the video was made. Those edits stay, and the result needs approving. Tried again if it is being edited right now.
  for (let tries = 0; base && tries < 5; tries++) {
    const board = await boards(owner).findOne({ _id: projectId });
    // An AI change that is not kept or undone yet could not be undone properly afterwards.
    if (!board || board.pending) break;
    const { plan: both, clash } = mergePlans(base, plan, board.plan);
    const saved = await boards(owner).updateOne({ _id: projectId, revision: board.revision }, { $set: { plan: both, updatedAt }, $inc: { revision: 1 } });
    if (!saved.matchedCount) continue;
    if (clash.order || clash.scenes.length) break;
    return;
  }
  await videos(owner).updateOne({ _id: videoId }, { $set: { missingInStoryboard: true } });
}

/** Whether this person may open this video's files, and what to call the download. */
export async function videoTitle(owner: OwnerContext, projectId: string, videoId: string): Promise<string> {
  const [project, video] = await Promise.all([projects(owner).findOne({ _id: projectId }), videos(owner).findOne({ _id: videoId, projectId })]);
  if (!project || !video) throw notFound();
  return project.title;
}
