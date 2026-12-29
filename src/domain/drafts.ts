import 'server-only';
import { blankDraft, DEFAULT_TITLE, titleFromTopic, type DraftContent, type DraftView, type SavedDraft } from '../contracts/draft';
import { owned, type OwnedDoc } from '../db/owned';
import type { OwnerContext } from './context';
import { DomainError, notFound } from './errors';
import { findProject, touchProject } from './projects';

/** Its `_id` is the project's ID, so a project can never have two. Created by the first save, or with a project made from an example. */
export type Draft = OwnedDoc & DraftContent & { schemaVersion: 1; revision: number; createdAt: Date; updatedAt: Date };

const drafts = (owner: OwnerContext) => owned<Draft>(owner, 'drafts');

const view = ({ topic, audience, notes, targetSeconds, voicePreset, revision }: DraftView): DraftView => ({
  topic, audience, notes, targetSeconds, voicePreset, revision,
});

export async function readDraft(owner: OwnerContext, projectId: string): Promise<DraftView> {
  const draft = await drafts(owner).findOne({ _id: projectId });
  return draft ? view(draft) : blankDraft();
}

/** `name` is what an idea is called. It is used, instead of the start of the topic, when this save changes the topic. */
export async function saveDraft(
  owner: OwnerContext,
  projectId: string,
  expectedRevision: number,
  changes: Partial<DraftContent>,
  name?: string,
): Promise<SavedDraft> {
  const [before, previous] = await Promise.all([findProject(owner, projectId), readDraft(owner, projectId)]);
  if (!before) throw notFound();
  const now = new Date();
  const revision = expectedRevision + 1;

  let written: boolean;
  if (expectedRevision === 0) {
    written = await drafts(owner)
      .insertOne({ ...blankDraft(), ...changes, _id: projectId, schemaVersion: 1, revision, createdAt: now, updatedAt: now })
      .then(() => true, (e: { code?: number }) => (e.code === 11000 ? false : Promise.reject(e)));
  } else {
    const result = await drafts(owner).updateOne({ _id: projectId, revision: expectedRevision }, { $set: { ...changes, revision, updatedAt: now } });
    written = result.matchedCount > 0;
  }

  const current = await readDraft(owner, projectId);
  // The same save arriving again after its reply was lost is a success, not a conflict.
  const repeated = current.revision === revision && Object.entries(changes).every(([k, v]) => current[k as keyof DraftContent] === v);
  if (!written && !repeated) {
    throw new DomainError('REVISION_CONFLICT', 409, 'This video was changed in another tab.', false, { current });
  }
  const rename = current.topic !== previous.topic || before.title === DEFAULT_TITLE;
  const project = await touchProject(owner, projectId, rename ? (current.topic.trim() && name) || titleFromTopic(current.topic) : undefined);
  // The project was deleted while this was saving: leave nothing behind.
  if (!project) {
    await deleteDraft(owner, projectId);
    throw notFound();
  }
  return { ...current, title: project.title };
}

export const deleteDraft = (owner: OwnerContext, projectId: string) => drafts(owner).deleteOne({ _id: projectId });
