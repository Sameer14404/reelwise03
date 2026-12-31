import { requireOwner } from '@/src/auth/session';
import { readVideo, startVideo } from '@/src/domain/videos';
import { route } from '@/src/http/route';
import { launchVideo } from '@/src/workflows/launch';

type Context = { params: Promise<{ id: string }> };

export const GET = route(async (request, { params }: Context) => {
  const owner = await requireOwner(request.headers);
  return { data: await readVideo(owner, (await params).id) };
});

/** Makes a video from the approved storyboard. */
export const POST = route(async (request, { params }: Context) => {
  const owner = await requireOwner(request.headers);
  const { id } = await params;
  const job = await startVideo(owner, id);
  if (job) launchVideo(owner.ownerId, job);
  return { status: job ? 202 : 200, data: await readVideo(owner, id) };
});
