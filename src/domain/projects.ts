import 'server-only';
import { createHash } from 'node:crypto';
import { z } from 'zod';
import { newId } from '../contracts/ids';
import type { ProjectFilter, ProjectFlags, ProjectView } from '../contracts/project';
import { owned, type OwnedDoc } from '../db/owned';
import type { OwnerContext } from './context';
import { DomainError, notFound } from './errors';

/** What the user typed on the Idea screen will live in `drafts`, created by its first save. */
type Project = OwnedDoc & {
  schemaVersion: 1;
  title: string;
  revision: number;
  conversationId: string;
  activeJobId: string | null;
  flags: ProjectFlags;
  createdAt: Date;
  updatedAt: Date;
};

export const projectTitle = z.string().trim().min(1).max(100);

const projects = (owner: OwnerContext) => owned<Project>(owner, 'projects');

const view = (p: Project): ProjectView => ({
  id: p._id,
  title: p.title,
  revision: p.revision,
  conversationId: p.conversationId,
  activeJobId: p.activeJobId,
  flags: p.flags,
  createdAt: p.createdAt.toISOString(),
  updatedAt: p.updatedAt.toISOString(),
});

/** The ID comes from the request's key, so sending the same request twice cannot make two projects. */
export async function createProject(owner: OwnerContext, key: string, title = 'Untitled video'): Promise<ProjectView> {
  const _id = `prj_${createHash('sha256').update(`${owner.ownerId}\n${key}`).digest('base64url').slice(0, 22)}`;
  const now = new Date();
  const project: Omit<Project, 'ownerId'> = {
    _id,
    schemaVersion: 1,
    title,
    revision: 1,
    conversationId: newId('cnv'),
    activeJobId: null,
    flags: { drafts: true, ready: false, scheduled: false, published: false, needsAttention: false },
    createdAt: now,
    updatedAt: now,
  };
  await projects(owner).insertOne(project).catch((e: { code?: number }) => {
    if (e.code !== 11000) throw e;
  });
  return (await findProject(owner, _id)) ?? Promise.reject(notFound());
}

export async function findProject(owner: OwnerContext, id: string): Promise<ProjectView | null> {
  const project = await projects(owner).findOne({ _id: id });
  return project && view(project);
}

/** Newest first. `more` says whether there are others beyond `limit`. */
export async function listProjects(owner: OwnerContext, filter: ProjectFilter, limit: number) {
  const flag = filter === 'needs_attention' ? 'needsAttention' : filter;
  const found = await projects(owner).find(flag === 'all' ? {} : { [`flags.${flag}`]: true }, {
    sort: { updatedAt: -1, _id: -1 },
    limit: limit + 1,
  });
  return { projects: found.slice(0, limit).map(view), more: found.length > limit };
}

export async function renameProject(owner: OwnerContext, id: string, expectedRevision: number, title: string): Promise<ProjectView> {
  const { matchedCount } = await projects(owner).updateOne(
    { _id: id, revision: expectedRevision },
    { $set: { title, updatedAt: new Date() }, $inc: { revision: 1 } },
  );
  const project = await findProject(owner, id);
  if (!project) throw notFound();
  if (!matchedCount) throw changedElsewhere(project);
  return project;
}

/** A project is one record for now. Parts 4 and 5 must also stop its jobs and remove its drafts, storyboards and files. */
export async function deleteProject(owner: OwnerContext, id: string, expectedRevision: number): Promise<void> {
  const { deletedCount } = await projects(owner).deleteOne({ _id: id, revision: expectedRevision });
  if (deletedCount) return;
  const project = await findProject(owner, id);
  throw project ? changedElsewhere(project) : notFound();
}

const changedElsewhere = (project: ProjectView) =>
  new DomainError('REVISION_CONFLICT', 409, 'This video was changed in another tab. Check it and try again.', false, {
    currentRevision: project.revision,
  });
