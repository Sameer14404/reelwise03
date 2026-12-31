import { requireOwner } from '@/src/auth/session';
import { brainstormBody } from '@/src/contracts/draft';
import { brainstorm } from '@/src/domain/brainstorm';
import { readBody, route } from '@/src/http/route';

/** Seconds. The AI can take a while to answer. */
export const maxDuration = 60;

export const POST = route(async (request, { params }: { params: Promise<{ id: string }> }) => {
  const owner = await requireOwner(request.headers);
  const input = await readBody(request, brainstormBody);
  return { data: { ideas: await brainstorm(owner, (await params).id, input) } };
});
