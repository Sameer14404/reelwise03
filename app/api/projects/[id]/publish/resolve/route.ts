import { requireOwner } from '@/src/auth/session';
import { resolvePostBody } from '@/src/contracts/publish';
import { readPublish, resolvePost } from '@/src/domain/posts';
import { readBody, route } from '@/src/http/route';

export const POST = route(async (request, { params }: { params: Promise<{ id: string }> }) => {
  const owner = await requireOwner(request.headers);
  const { id } = await params;
  const { postId, answer } = await readBody(request, resolvePostBody);
  await resolvePost(owner, id, postId, answer);
  return { data: await readPublish(owner, id) };
});
