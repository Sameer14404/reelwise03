import { z } from 'zod';
import { requireOwner } from '@/src/auth/session';
import { approveStoryboard } from '@/src/domain/storyboards';
import { readBody, route } from '@/src/http/route';

const body = z.object({ expectedRevision: z.number().int().min(1) }).strict();

export const POST = route(async (request, { params }: { params: Promise<{ id: string }> }) => {
  const owner = await requireOwner(request.headers);
  const { expectedRevision } = await readBody(request, body);
  return { data: await approveStoryboard(owner, (await params).id, expectedRevision) };
});
