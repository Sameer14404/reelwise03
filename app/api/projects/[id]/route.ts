import { z } from 'zod';
import { requireOwner } from '@/src/auth/session';
import { deleteProject, projectTitle, renameProject } from '@/src/domain/projects';
import { readBody, route } from '@/src/http/route';

type Context = { params: Promise<{ id: string }> };
const expectedRevision = z.number().int().min(1);
const renameBody = z.object({ expectedRevision, title: projectTitle }).strict();
const deleteBody = z.object({ expectedRevision, confirm: z.literal(true) }).strict();

export const PATCH = route(async (request, { params }: Context) => {
  const owner = await requireOwner(request.headers);
  const { expectedRevision, title } = await readBody(request, renameBody);
  return { data: await renameProject(owner, (await params).id, expectedRevision, title) };
});

export const DELETE = route(async (request, { params }: Context) => {
  const owner = await requireOwner(request.headers);
  const { expectedRevision } = await readBody(request, deleteBody);
  await deleteProject(owner, (await params).id, expectedRevision);
  return { status: 204 };
});
