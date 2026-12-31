import 'server-only';
import { owned, type OwnedDoc } from '../db/owned';
import type { OwnerContext } from './context';
import { DomainError } from './errors';
import { projects } from './projects';

/** What the storyboard and video tasks have in common. A project has at most one that runs: its `activeJobId`. */
type Task = OwnedDoc & {
  projectId: string;
  type: 'storyboard' | 'video';
  state: 'running' | 'saving' | 'succeeded' | 'failed' | 'cancelled';
  error: string | null;
  expiresAt: Date;
};
type Ref = Pick<Task, '_id' | 'projectId' | 'type'>;

export const FAILED: Record<Task['type'], string> = {
  storyboard: 'The storyboard could not be written. Your idea is safe, so please try again.',
  video: 'The video could not be made. Your storyboard is safe, so please try again.',
};

const tasks = (owner: OwnerContext) => owned<Task>(owner, 'jobs');

/** Lets the project start another task. */
const release = (owner: OwnerContext, { _id, projectId, type }: Ref, failed: boolean) =>
  projects(owner).updateOne({ _id: projectId, activeJobId: _id }, { $set: { activeJobId: null, ...(failed && type === 'video' && { 'flags.needsAttention': true }) } });

/** Ends a task once. False if it had already ended. */
export async function endTask(owner: OwnerContext, task: Ref, state: 'succeeded' | 'failed' | 'cancelled', error: string | null = null): Promise<boolean> {
  // "saving" can no longer be cancelled.
  const from = state === 'cancelled' ? ['running' as const] : ['running' as const, 'saving' as const];
  const { matchedCount } = await tasks(owner).updateOne({ _id: task._id, state: { $in: from } }, { $set: { state, error } });
  if (matchedCount) await release(owner, task, state === 'failed');
  return matchedCount > 0;
}

/** Ends tasks whose process is gone, in one project or in all of them, so that nothing waits for them forever. */
export async function settleTasks(owner: OwnerContext, projectId?: string): Promise<void> {
  const waiting = await projects(owner).find({ activeJobId: { $ne: null }, ...(projectId !== undefined && { _id: projectId }) });
  if (!waiting.length) return;
  const found = await tasks(owner).find({ _id: { $in: waiting.map((p) => p.activeJobId!) } });
  await Promise.all(
    found.map(async (task) => {
      if (task.state !== 'running' && task.state !== 'saving') {
        // Ending a task takes two writes, and the second one failed.
        await release(owner, task, task.state === 'failed');
      } else if (task.expiresAt.getTime() < Date.now()) await endTask(owner, task, 'failed', FAILED[task.type]);
    }),
  );
}

/** Says why a task cannot start while one of the other kind runs. */
export async function refuseIfBusy(owner: OwnerContext, projectId: string, type: Task['type']): Promise<void> {
  const project = await projects(owner).findOne({ _id: projectId });
  const task = project?.activeJobId ? await tasks(owner).findOne({ _id: project.activeJobId }) : null;
  if (!task || task.type === type) return;
  const doing = task.type === 'video' ? 'The video is being made right now.' : 'The storyboard is being written right now.';
  throw new DomainError('PROJECT_BUSY', 409, `${doing} Wait until it is finished, then try again.`, true);
}
