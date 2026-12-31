import { z } from 'zod';
import { requireOwner } from '@/src/auth/session';
import { checkFacts } from '@/src/domain/storyboards';
import { readBody, route } from '@/src/http/route';

const body = z.object({ expectedRevision: z.number().int().min(1) }).strict();

/** Seconds. The AI can take a while to answer. */
export const maxDuration = 120;

export const POST = route(async (request, { params }: { params: Promise<{ id: string }> }) => {
  const owner = await requireOwner(request.headers);
  const { expectedRevision } = await readBody(request, body);
  return { data: await checkFacts(owner, (await params).id, expectedRevision) };
});
