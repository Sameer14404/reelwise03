import { z } from 'zod';
import { requireOwner } from '@/src/auth/session';
import { appIdSchema } from '@/src/contracts/ids';
import { idSchema } from '@/src/contracts/plan';
import { dropChanges, proposeChange, readVideo, startVersion } from '@/src/domain/videos';
import { readBody, route } from '@/src/http/route';
import { launchVideo } from '@/src/workflows/launch';

type Context = { params: Promise<{ id: string }> };
const askBody = z.object({ videoId: appIdSchema, instruction: z.string().trim().min(1).max(2000), sceneId: idSchema.optional() }).strict();
const decideBody = z.object({ videoId: appIdSchema, make: z.boolean() }).strict();

/** Seconds. The AI can take a while to answer. */
export const maxDuration = 120;

/** Asks the AI to plan a change. The video itself stays as it is. */
export const POST = route(async (request, { params }: Context) => {
  const owner = await requireOwner(request.headers);
  const input = await readBody(request, askBody);
  return { data: await proposeChange(owner, (await params).id, input) };
});

/** Makes a new version with the planned changes, or forgets them. */
export const PATCH = route(async (request, { params }: Context) => {
  const owner = await requireOwner(request.headers);
  const { videoId, make } = await readBody(request, decideBody);
  const { id } = await params;
  if (make) {
    const job = await startVersion(owner, id, videoId);
    if (job) launchVideo(owner.ownerId, job);
  } else await dropChanges(owner, id, videoId);
  return { data: await readVideo(owner, id) };
});
