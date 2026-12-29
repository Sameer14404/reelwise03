import { requireOwner } from '@/src/auth/session';
import { cancelStoryboard, readStoryboard } from '@/src/domain/storyboards';
import { route } from '@/src/http/route';

export const POST = route(async (request, { params }: { params: Promise<{ id: string }> }) => {
  const owner = await requireOwner(request.headers);
  const { id } = await params;
  await cancelStoryboard(owner, id);
  return { data: await readStoryboard(owner, id) };
});
