import { z } from 'zod';
import { requireOwner } from '@/src/auth/session';
import { appIdSchema } from '@/src/contracts/ids';
import { approveVideo } from '@/src/domain/videos';
import { readBody, route } from '@/src/http/route';

const body = z.object({ videoId: appIdSchema }).strict();

export const POST = route(async (request, { params }: { params: Promise<{ id: string }> }) => {
  const owner = await requireOwner(request.headers);
  const { videoId } = await readBody(request, body);
  return { data: await approveVideo(owner, (await params).id, videoId) };
});
