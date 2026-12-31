import 'server-only';
import { createHash } from 'node:crypto';
import { z } from 'zod';
import { blankDraft, DEFAULT_TITLE } from '../contracts/draft';
import { newId } from '../contracts/ids';
import type { ProjectFilter, ProjectFlags, ProjectView } from '../contracts/project';
import { owned, type OwnedDoc } from '../db/owned';
import type { OwnerContext } from './context';
import type { Draft } from './drafts';
import { removeProjectMedia } from '../storage/media';
import { DomainError, notFound } from './errors';

/** What the user typed on the Idea screen lives in `drafts`. */
export type Project = OwnedDoc & {
  schemaVersion: 1;
  title: string;
  /** The name follows the topic until someone chooses one. Missing on projects made before this existed. */
  autoTitle?: boolean;
  revision: number;
  conversationId: string;
  /** The AI task that is running now. Only one at a time. */
  activeJobId: string | null;
  /** The latest storyboard task, kept after it ends so its outcome can be shown. */
  storyboardJobId?: string;
  hasStoryboard?: boolean;
  /** The latest video task, kept after it ends so its outcome can be shown. */
  videoJobId?: string;
  /** The latest finished video. */
  video?: { id: string; seconds: number; approved: boolean };
  flags: ProjectFlags;
  /** The caption being written for Instagram. A post keeps its own copy. */
  postCaption?: string;
  createdAt: Date;
  updatedAt: Date;
};

export const projectTitle = z.string().trim().min(1).max(100);

export const projects = (owner: OwnerContext) => owned<Project>(owner, 'projects');

const view = (p: Project): ProjectView => ({
  id: p._id,
  title: p.title,
  revision: p.revision,
  conversationId: p.conversationId,
  activeJobId: p.activeJobId,
  hasStoryboard: p.hasStoryboard ?? false,
  hasVideoStep: p.videoJobId !== undefined,
  video: p.video ?? null,
  flags: p.flags,
  createdAt: p.createdAt.toISOString(),
  updatedAt: p.updatedAt.toISOString(),
});

/**
 * The ID comes from the request's key, so sending the same request twice cannot make two projects.
 * A title given here is an example the user picked, so it is stored as the topic too; renaming later must not change that.
 */
export async function createProject(owner: OwnerContext, key: string, example?: string): Promise<ProjectView> {
  const _id = `prj_${createHash('sha256').update(`${owner.ownerId}\n${key}`).digest('base64url').slice(0, 22)}`;
  const now = new Date();
  const project: Omit<Project, 'ownerId'> = {
    _id,
    schemaVersion: 1,
    title: example ?? DEFAULT_TITLE,
    autoTitle: true,
    revision: 1,
    conversationId: newId('cnv'),
    activeJobId: null,
    flags: { drafts: true, ready: false, scheduled: false, published: false, needsAttention: false },
    createdAt: now,
    updatedAt: now,
  };
  const alreadyThere = (e: { code?: number }) => {
    if (e.code !== 11000) throw e;
  };
  await projects(owner).insertOne(project).catch(alreadyThere);
  // Tried on a repeated request too, in case the first one stopped halfway. It never replaces a draft.
  if (example !== undefined) {
    const draft = { ...blankDraft(), topic: example, _id, schemaVersion: 1 as const, revision: 1, createdAt: now, updatedAt: now };
    await owned<Draft>(owner, 'drafts').insertOne(draft).catch(alreadyThere);
  }
  return (await findProject(owner, _id)) ?? Promise.reject(notFound());
}

export async function findProject(owner: OwnerContext, id: string): Promise<ProjectView | null> {
  const project = await projects(owner).findOne({ _id: id });
  return project && view(project);
}

/** Newest first. `more` says whether there are others beyond `limit`. */
export async function listProjects(owner: OwnerContext, filter: ProjectFilter, limit: number) {
  const where = filter === 'all' ? {} : filter === 'needs_attention' ? { $or: [{ 'flags.needsAttention': true }, { 'flags.post': 'trouble' as const }] } : { [`flags.${filter}`]: true };
  const found = await projects(owner).find(where, {
    sort: { updatedAt: -1, _id: -1 },
    limit: limit + 1,
  });
  return { projects: found.slice(0, limit).map(view), more: found.length > limit };
}

export async function renameProject(owner: OwnerContext, id: string, expectedRevision: number, title: string): Promise<ProjectView> {
  const { matchedCount } = await projects(owner).updateOne(
    { _id: id, revision: expectedRevision },
    { $set: { title, autoTitle: false, updatedAt: new Date() }, $inc: { revision: 1 } },
  );
  const project = await findProject(owner, id);
  if (!project) throw notFound();
  if (!matchedCount) throw changedElsewhere(project);
  return project;
}

/**
 * Moves a project up the list after its draft changed, and names it if nobody has. Null if it is gone.
 * Its revision is only for renames by a person, so an automatic name never makes one of those fail.
 */
export async function touchProject(owner: OwnerContext, id: string, autoTitle?: string): Promise<ProjectView | null> {
  const updatedAt = new Date();
  await projects(owner).updateOne({ _id: id }, { $set: { updatedAt } });
  if (autoTitle !== undefined) {
    const unnamed = { $or: [{ autoTitle: true }, { autoTitle: { $exists: false }, title: DEFAULT_TITLE }] };
    await projects(owner).updateOne({ _id: id, ...unnamed }, { $set: { title: autoTitle, autoTitle: true } });
  }
  return findProject(owner, id);
}

/** A running task finds its project gone, stores nothing and removes the files it made. */
export async function deleteProject(owner: OwnerContext, id: string, expectedRevision: number): Promise<void> {
  const posts = owned<OwnedDoc & { projectId: string; state: string }>(owner, 'publishIntents');
  if (await posts.findOne({ projectId: id, state: 'posting' })) throw new DomainError('PROJECT_BUSY', 409, 'This video is being posted right now. Wait until it is finished, then try again.', true);
  const { deletedCount } = await projects(owner).deleteOne({ _id: id, revision: expectedRevision });
  const project = deletedCount ? null : await findProject(owner, id);
  if (project) throw changedElsewhere(project);
  // Also when it was already gone, in case an earlier delete stopped halfway.
  await Promise.all([
    owned(owner, 'drafts').deleteOne({ _id: id }),
    owned(owner, 'storyboards').deleteOne({ _id: id }),
    owned<OwnedDoc & { projectId: string }>(owner, 'videos').deleteMany({ projectId: id }),
    owned<OwnedDoc & { projectId: string }>(owner, 'jobs').deleteMany({ projectId: id }),
    owned<OwnedDoc & { projectId: string }>(owner, 'approvals').deleteMany({ projectId: id }),
    // Also stops its schedule. What is on Instagram stays there.
    posts.deleteMany({ projectId: id }),
  ]);
  if (!deletedCount) throw notFound();
  // The project is gone for its owner either way. Files that are left behind cannot be opened by anyone.
  await removeProjectMedia(id).catch((e) => console.error(`Files of deleted project ${id} are left: ${e instanceof Error ? e.message : 'unknown error'}`));
}

const changedElsewhere = (project: ProjectView) =>
  new DomainError('REVISION_CONFLICT', 409, 'This video was changed in another tab. Check it and try again.', false, {
    currentRevision: project.revision,
  });
