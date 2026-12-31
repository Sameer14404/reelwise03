import { requireOwner } from '@/src/auth/session';
import { captionBody } from '@/src/contracts/publish';
import { writeCaption } from '@/src/domain/captions';
import { saveCaption } from '@/src/domain/posts';
import { readBody, route } from '@/src/http/route';

type Context = { params: Promise<{ id: string }> };

/** Seconds. The AI can take a while to answer. */
export const maxDuration = 60;

/** Suggests a caption. It is saved only when the screen saves it. */
export const POST = route(async (request, { params }: Context) => {
  const owner = await requireOwner(request.headers);
  return { data: { caption: await writeCaption(owner, (await params).id) } };
});

export const PATCH = route(async (request, { params }: Context) => {
  const owner = await requireOwner(request.headers);
  await saveCaption(owner, (await params).id, (await readBody(request, captionBody)).caption);
  return { status: 204 };
});
