import { requireOwner } from '@/src/auth/session';
import { cancelPostBody, changePostBody, postBody } from '@/src/contracts/publish';
import { cancelPost, changePost, createPost, readPublish } from '@/src/domain/posts';
import { readBody, route } from '@/src/http/route';

type Context = { params: Promise<{ id: string }> };

export const GET = route(async (request, { params }: Context) => {
  const owner = await requireOwner(request.headers);
  return { data: await readPublish(owner, (await params).id) };
});

/** Posts now or schedules. The posting itself happens in a process of its own. */
export const POST = route(async (request, { params }: Context) => {
  const owner = await requireOwner(request.headers);
  const { id } = await params;
  await createPost(owner, id, await readBody(request, postBody));
  return { data: await readPublish(owner, id) };
});

export const PATCH = route(async (request, { params }: Context) => {
  const owner = await requireOwner(request.headers);
  const { id } = await params;
  await changePost(owner, id, await readBody(request, changePostBody));
  return { data: await readPublish(owner, id) };
});

export const DELETE = route(async (request, { params }: Context) => {
  const owner = await requireOwner(request.headers);
  const { id } = await params;
  await cancelPost(owner, id, await readBody(request, cancelPostBody));
  return { data: await readPublish(owner, id) };
});
