import 'server-only';
import { takeAttempt } from '../auth/rate-limit';
import { readConfig } from '../config/env';
import { newId } from '../contracts/ids';
import type { TargetSeconds } from '../contracts/length';
import type { Plan, Scene } from '../contracts/plan';
import { changedScenes, factsNow, planChanged, readyPlan, undoChange, type Finding, type Stage, type StoryboardState, type StoryboardView } from '../contracts/storyboard';
import type { DraftView, VoicePreset } from '../contracts/draft';
import { owned, type OwnedDoc } from '../db/owned';
import { findMistakes } from '../providers/fact-checker';
import { GeminiPlanner } from '../providers/planner';
import type { OwnerContext } from './context';
import { readDraft } from './drafts';
import { DomainError, notFound } from './errors';
import { projects, touchProject } from './projects';

/** What the storyboard was written from. The narrator is not part of it: another voice reads the same words. */
type Source = { topic: string; audience: string; notes: string; targetSeconds: TargetSeconds };

/** The working copy, one per project: its `_id` is the project's ID. */
type Storyboard = OwnedDoc & {
  schemaVersion: 1;
  revision: number;
  plan: Plan;
  source: Source;
  pending: { instruction: string; summary: string; before: Plan; after: Plan } | null;
  /** `checked` is what the scenes were at that moment. */
  facts?: { findings: Finding[]; checked: Scene[] } | null;
  approval: { id: string; revision: number; voicePreset: VoicePreset } | null;
  createdAt: Date;
  updatedAt: Date;
};
/** Never changed after it is written. This, not the working copy, is what a video is made from. */
type Approval = OwnedDoc & {
  schemaVersion: 1; projectId: string; storyboardRevision: number; plan: Plan; voicePreset: VoicePreset; targetSeconds: TargetSeconds; createdAt: Date;
};
type Job = OwnedDoc & {
  schemaVersion: 1;
  projectId: string;
  type: 'storyboard';
  /** "saving" can no longer be cancelled. */
  state: 'running' | 'saving' | 'succeeded' | 'failed' | 'cancelled';
  stage: Stage;
  source: Source;
  voicePreset: VoicePreset;
  error: string | null;
  createdAt: Date;
  /** After this the task counts as failed: the server was probably restarted. */
  expiresAt: Date;
};

const boards = (owner: OwnerContext) => owned<Storyboard>(owner, 'storyboards');
const jobs = (owner: OwnerContext) => owned<Job>(owner, 'jobs');
const approvals = (owner: OwnerContext) => owned<Approval>(owner, 'approvals');

const AI_MS = 100_000;
const JOB_MS = 130_000;
const FAILED = 'The storyboard could not be written. Your idea is safe, so please try again.';

const sourceOf = ({ topic, audience, notes, targetSeconds }: Source): Source => ({
  topic: topic.trim(), audience: audience.trim(), notes: notes.trim(), targetSeconds,
});
const sameSource = (a: Source, b: Source) => JSON.stringify(sourceOf(a)) === JSON.stringify(sourceOf(b));

const view = (board: Storyboard, draft: DraftView): StoryboardView => ({
  revision: board.revision,
  asOf: Date.now(),
  plan: board.plan,
  targetSeconds: board.source.targetSeconds,
  voicePreset: draft.voicePreset,
  pending: board.pending && {
    instruction: board.pending.instruction,
    summary: board.pending.summary,
    sceneIds: changedScenes(board.pending.before, board.pending.after),
  },
  facts: board.facts ? factsNow(board.facts, board.plan) : null,
  outdated: !sameSource(board.source, draft),
  approved: board.approval?.revision === board.revision && board.approval.voicePreset === draft.voicePreset,
});

const conflict = (current: StoryboardView) => new DomainError('REVISION_CONFLICT', 409, 'This storyboard was changed in another tab.', false, { current });

async function load(owner: OwnerContext, projectId: string) {
  const [project, board, draft] = await Promise.all([
    projects(owner).findOne({ _id: projectId }),
    boards(owner).findOne({ _id: projectId }),
    readDraft(owner, projectId),
  ]);
  if (!project) throw notFound();
  return { project, board, draft };
}
async function loadBoard(owner: OwnerContext, projectId: string) {
  const { board, draft } = await load(owner, projectId);
  if (!board) throw notFound();
  return { board, draft };
}

export async function readStoryboard(owner: OwnerContext, projectId: string): Promise<StoryboardState> {
  const { project, board, draft } = await load(owner, projectId);
  let job = project.storyboardJobId ? await jobs(owner).findOne({ _id: project.storyboardJobId }) : null;
  if (job && isActive(job) && job.expiresAt.getTime() < Date.now()) {
    await end(owner, job, 'failed', FAILED);
    job = await jobs(owner).findOne({ _id: job._id });
  }
  // Ending a task takes two writes. If the second one failed, the project would wait for the ended task forever.
  if (job && !isActive(job) && project.activeJobId === job._id) await release(owner, job);
  // The task may have finished between the two reads above.
  if (job?.state === 'succeeded' && !board) return readStoryboard(owner, projectId);
  return {
    board: board && view(board, draft),
    job: job && isActive(job) ? { stage: job.stage } : null,
    failed: job?.state === 'failed' ? job.error : null,
  };
}

const isActive = (job: Job) => job.state === 'running' || job.state === 'saving';

/** Lets the project start another task. */
const release = (owner: OwnerContext, job: Pick<Job, '_id' | 'projectId'>) =>
  projects(owner).updateOne({ _id: job.projectId, activeJobId: job._id }, { $set: { activeJobId: null } });

/** Ends a task once. False if it had already ended. */
async function end(owner: OwnerContext, job: Pick<Job, '_id' | 'projectId'>, state: 'succeeded' | 'failed' | 'cancelled', error: string | null = null) {
  const from = state === 'cancelled' ? ['running' as const] : ['running' as const, 'saving' as const];
  const { matchedCount } = await jobs(owner).updateOne({ _id: job._id, state: { $in: from } }, { $set: { state, error } });
  if (matchedCount) await release(owner, job);
  return matchedCount > 0;
}

/**
 * Starts writing in the background and returns the task's ID, for `writeStoryboard`. Null when there is nothing to start:
 * a task is already running, or there is a storyboard and `replace` is false.
 */
export async function startStoryboard(owner: OwnerContext, projectId: string, replace: boolean): Promise<string | null> {
  // Also ends a task that got stuck.
  const state = await readStoryboard(owner, projectId);
  if (state.job || (state.board && !replace)) return null;
  const draft = await readDraft(owner, projectId);
  if (!draft.topic.trim()) throw new DomainError('INVALID_DRAFT', 422, 'Add a topic first.');
  await takeAttempt('storyboard:owner', owner.ownerId);

  const _id = newId('job');
  const now = Date.now();
  await jobs(owner).insertOne({
    _id, schemaVersion: 1, projectId, type: 'storyboard', state: 'running', stage: 'idea', source: sourceOf(draft), voicePreset: draft.voicePreset,
    error: null, createdAt: new Date(now), expiresAt: new Date(now + JOB_MS),
  });
  // Only one of several requests at the same moment gets the project.
  const { matchedCount } = await projects(owner).updateOne({ _id: projectId, activeJobId: null }, { $set: { activeJobId: _id, storyboardJobId: _id } });
  if (matchedCount) return _id;
  await jobs(owner).deleteOne({ _id });
  return null;
}

/** Runs after the request was answered. Whatever happens, the task ends. */
export async function writeStoryboard(owner: OwnerContext, jobId: string): Promise<void> {
  const job = await jobs(owner).findOne({ _id: jobId, state: 'running' });
  if (!job) return;
  try {
    const { source, voicePreset, projectId } = job;
    // Only for show, so a failure here must not stop the work.
    const onStage = (stage: Stage) => void jobs(owner).updateOne({ _id: jobId, state: 'running' }, { $set: { stage } }).catch(() => {});
    const plan = await planner({ onStage }).plan({ ...source, voicePreset });

    // From here on it can no longer be cancelled.
    const { matchedCount } = await jobs(owner).updateOne({ _id: jobId, state: 'running' }, { $set: { state: 'saving' } });
    if (!matchedCount) return;
    const now = new Date();
    const fresh = { plan, source, pending: null, facts: null, approval: null, updatedAt: now };
    const replaced = await boards(owner).updateOne({ _id: projectId }, { $set: fresh, $inc: { revision: 1 } });
    if (!replaced.matchedCount) await boards(owner).insertOne({ ...fresh, _id: projectId, schemaVersion: 1, revision: 1, createdAt: now });
    await projects(owner).updateOne({ _id: projectId }, { $set: { hasStoryboard: true } });
    if (!(await touchProject(owner, projectId))) {
      // The project was deleted meanwhile: leave nothing behind.
      await Promise.all([boards(owner).deleteOne({ _id: projectId }), jobs(owner).deleteOne({ _id: jobId })]);
      return;
    }
    await end(owner, job, 'succeeded');
  } catch (e) {
    console.error(`Storyboard ${jobId} failed: ${reason(e)}`);
    await end(owner, job, 'failed', FAILED);
  }
}

/** Only the kind of problem: the rest of a message can repeat what the user wrote. */
const reason = (e: unknown) => (e instanceof Error ? `${e.name} ${e.message.split(':')[0]}` : 'unknown error');

function planner(options: { onStage?: (stage: 'script' | 'scenes') => void } = {}) {
  const { GEMINI_API_KEY, GEMINI_MODEL } = readConfig('planner');
  return new GeminiPlanner(GEMINI_API_KEY, GEMINI_MODEL, { ...options, signal: AbortSignal.timeout(AI_MS) });
}

export async function cancelStoryboard(owner: OwnerContext, projectId: string): Promise<void> {
  const { project } = await load(owner, projectId);
  if (project.activeJobId && project.activeJobId === project.storyboardJobId) await end(owner, { _id: project.activeJobId, projectId }, 'cancelled');
}

/** Saves only if nobody else did since `board` was read. */
async function store(owner: OwnerContext, board: Storyboard, change: Partial<Pick<Storyboard, 'plan' | 'pending'>>): Promise<StoryboardView> {
  const { matchedCount } = await boards(owner).updateOne(
    { _id: board._id, revision: board.revision },
    { $set: { ...change, updatedAt: new Date() }, $inc: { revision: 1 } },
  );
  const now = await loadBoard(owner, board._id);
  if (!matchedCount) throw conflict(view(now.board, now.draft));
  await touchProject(owner, board._id);
  return view(now.board, now.draft);
}

/** `narration` is by scene ID, exactly as typed. */
export async function saveNarration(owner: OwnerContext, projectId: string, expectedRevision: number, narration: Record<string, string>) {
  const { board, draft } = await loadBoard(owner, projectId);
  const plan = { ...board.plan, scenes: board.plan.scenes.map((s) => (Object.hasOwn(narration, s.id) ? { ...s, narration: narration[s.id]! } : s)) };
  if (board.revision !== expectedRevision) {
    // The same save arriving again after its reply was lost is a success, not a conflict.
    const repeated = board.revision === expectedRevision + 1 && plan.scenes.every((s, i) => s.narration === board.plan.scenes[i]!.narration);
    if (repeated) return view(board, draft);
    throw conflict(view(board, draft));
  }
  return store(owner, board, { plan });
}

const unfinished = () => new DomainError('INVALID_DRAFT', 422, 'Some scenes are not finished. Check the marked narration first.');

/** The change is made at once and stays marked until it is kept or undone. Asking again keeps the one before. */
export async function changeStoryboard(owner: OwnerContext, projectId: string, input: { expectedRevision: number; instruction: string; sceneId?: string }) {
  const { board, draft } = await loadBoard(owner, projectId);
  if (board.revision !== input.expectedRevision) throw conflict(view(board, draft));
  if (input.sceneId !== undefined && !board.plan.scenes.some((s) => s.id === input.sceneId)) throw notFound();
  const ready = readyPlan(board.plan);
  if (!ready.ok) throw unfinished();
  await takeAttempt('change:owner', owner.ownerId);

  let result: { plan: Plan; summary: string };
  try {
    result = await planner().change(ready.plan, input.instruction, board.source.targetSeconds, input.sceneId);
  } catch (e) {
    console.error(`Storyboard change failed: ${reason(e)}`);
    throw new DomainError('AI_UNAVAILABLE', 503, 'That change did not work. Nothing was changed. Try again, or say it in another way.', true);
  }
  const changed = planChanged(ready.plan, result.plan);
  const summary = result.summary || (changed ? 'Done.' : 'I did not change anything.');
  if (!changed) return { board: view(board, draft), summary };
  const pending = { instruction: input.instruction, summary, before: ready.plan, after: result.plan };
  return { board: await store(owner, board, { plan: result.plan, pending }), summary };
}

export async function decideChange(owner: OwnerContext, projectId: string, expectedRevision: number, keep: boolean) {
  const { board, draft } = await loadBoard(owner, projectId);
  if (board.revision !== expectedRevision) throw conflict(view(board, draft));
  if (!board.pending) {
    // Approving in another tab kept the change, so there is nothing left to undo.
    if (!keep) throw conflict(view(board, draft));
    return view(board, draft);
  }
  const { before, after } = board.pending;
  return store(owner, board, { pending: null, ...(!keep && { plan: undoChange(before, after, board.plan) }) });
}

/** Changes nothing in the storyboard: it only remembers what looked wrong. */
export async function checkFacts(owner: OwnerContext, projectId: string, expectedRevision: number) {
  const { board, draft } = await loadBoard(owner, projectId);
  if (board.revision !== expectedRevision) throw conflict(view(board, draft));
  if (!readyPlan(board.plan).ok) throw unfinished();
  await takeAttempt('facts:owner', owner.ownerId);
  const { GEMINI_API_KEY: apiKey, GEMINI_MODEL: model } = readConfig('planner');
  let findings: Finding[];
  try {
    findings = await findMistakes({ apiKey, model }, { ...board.plan, audience: board.source.audience }, AbortSignal.timeout(AI_MS));
  } catch (e) {
    console.error(`Fact check failed: ${reason(e)}`);
    throw new DomainError('AI_UNAVAILABLE', 503, 'The facts could not be checked right now. Please try again in a moment.', true);
  }
  // Also right if the storyboard was edited meanwhile: findings about a changed scene are left out when it is read.
  await boards(owner).updateOne({ _id: projectId }, { $set: { facts: { findings, checked: board.plan.scenes } } });
  const now = await loadBoard(owner, projectId);
  return view(now.board, now.draft);
}

/** Stores a copy that later edits cannot change. Approving the same version again gives the same approval. */
export async function approveStoryboard(owner: OwnerContext, projectId: string, expectedRevision: number) {
  const { board, draft } = await loadBoard(owner, projectId);
  const seen = view(board, draft);
  if (board.revision !== expectedRevision) throw conflict(seen);
  if (seen.approved) return seen;
  const ready = readyPlan(board.plan);
  if (!ready.ok) throw unfinished();

  const { voicePreset } = draft;
  const approval = { id: newId('apr'), revision: board.revision, voicePreset };
  await approvals(owner).insertOne({
    _id: approval.id, schemaVersion: 1, projectId, storyboardRevision: board.revision, plan: { ...ready.plan, voicePreset }, voicePreset,
    targetSeconds: board.source.targetSeconds, createdAt: new Date(),
  });
  // What is on the screen is approved, so a change that was still marked counts as kept.
  const { matchedCount } = await boards(owner).updateOne({ _id: projectId, revision: expectedRevision }, { $set: { approval, pending: null } });
  const now = await loadBoard(owner, projectId);
  if (!matchedCount) {
    await approvals(owner).deleteOne({ _id: approval.id });
    throw conflict(view(now.board, now.draft));
  }
  return view(now.board, now.draft);
}
