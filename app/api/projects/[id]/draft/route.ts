import { z } from 'zod';
import { requireOwner } from '@/src/auth/session';
import { draftChanges } from '@/src/contracts/draft';
import { saveDraft } from '@/src/domain/drafts';
import { projectTitle } from '@/src/domain/projects';
import { readBody, route } from '@/src/http/route';

const body = z.object({ expectedRevision: z.number().int().min(0), changes: draftChanges, name: projectTitle.optional() }).strict();

export const PATCH = route(async (request, { params }: { params: Promise<{ id: string }> }) => {
  const owner = await requireOwner(request.headers);
  const { expectedRevision, changes, name } = await readBody(request, body);
  return { data: await saveDraft(owner, (await params).id, expectedRevision, changes, name) };
});
