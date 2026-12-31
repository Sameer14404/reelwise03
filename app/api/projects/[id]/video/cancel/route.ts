import { requireOwner } from '@/src/auth/session';
import { cancelVideo, readVideo } from '@/src/domain/videos';
import { route } from '@/src/http/route';

export const POST = route(async (request, { params }: { params: Promise<{ id: string }> }) => {
  const owner = await requireOwner(request.headers);
  const { id } = await params;
  await cancelVideo(owner, id);
  return { data: await readVideo(owner, id) };
});
