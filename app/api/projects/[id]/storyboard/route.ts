import { after } from 'next/server';
import { z } from 'zod';
import { requireOwner } from '@/src/auth/session';
import { idSchema } from '@/src/contracts/plan';
import { NARRATION } from '@/src/contracts/storyboard';
import { readStoryboard, saveNarration, startStoryboard, writeStoryboard } from '@/src/domain/storyboards';
import { readBody, route } from '@/src/http/route';

type Context = { params: Promise<{ id: string }> };
const startBody = z.object({ replace: z.boolean() }).strict();
const saveBody = z.object({ expectedRevision: z.number().int().min(1), changes: z.record(idSchema, z.string().max(NARRATION.max)) }).strict();

/** Seconds. The AI writes after the reply was sent, within this limit. */
export const maxDuration = 150;

export const GET = route(async (request, { params }: Context) => {
  const owner = await requireOwner(request.headers);
  return { data: await readStoryboard(owner, (await params).id) };
});

export const POST = route(async (request, { params }: Context) => {
  const owner = await requireOwner(request.headers);
  const { replace } = await readBody(request, startBody);
  const { id } = await params;
  const job = await startStoryboard(owner, id, replace);
  if (job) after(() => writeStoryboard(owner, job));
  return { status: job ? 202 : 200, data: await readStoryboard(owner, id) };
});

export const PATCH = route(async (request, { params }: Context) => {
  const owner = await requireOwner(request.headers);
  const { expectedRevision, changes } = await readBody(request, saveBody);
  return { data: await saveNarration(owner, (await params).id, expectedRevision, changes) };
});
