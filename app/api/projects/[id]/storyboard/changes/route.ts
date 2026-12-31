import { z } from 'zod';
import { requireOwner } from '@/src/auth/session';
import { idSchema } from '@/src/contracts/plan';
import { changeStoryboard, decideChange } from '@/src/domain/storyboards';
import { readBody, route } from '@/src/http/route';

type Context = { params: Promise<{ id: string }> };
const expectedRevision = z.number().int().min(1);
const askBody = z.object({ expectedRevision, instruction: z.string().trim().min(1).max(2000), sceneId: idSchema.optional() }).strict();
const decideBody = z.object({ expectedRevision, keep: z.boolean() }).strict();

/** Seconds. The AI can take a while to answer. */
export const maxDuration = 120;

/** Asks the AI for a change. */
export const POST = route(async (request, { params }: Context) => {
  const owner = await requireOwner(request.headers);
  const input = await readBody(request, askBody);
  return { data: await changeStoryboard(owner, (await params).id, input) };
});

/** Keeps or undoes the last change. */
export const PATCH = route(async (request, { params }: Context) => {
  const owner = await requireOwner(request.headers);
  const { expectedRevision, keep } = await readBody(request, decideBody);
  return { data: await decideChange(owner, (await params).id, expectedRevision, keep) };
});
