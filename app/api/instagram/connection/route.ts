import { requireOwner } from '@/src/auth/session';
import { chooseBody } from '@/src/contracts/publish';
import { readConnection } from '@/src/domain/connection';
import { chooseAccount, disconnect } from '@/src/domain/instagram';
import { readBody, route } from '@/src/http/route';

export const PATCH = route(async (request) => {
  const owner = await requireOwner(request.headers);
  await chooseAccount(owner, (await readBody(request, chooseBody)).accountId);
  return { data: await readConnection(owner) };
});

export const DELETE = route(async (request) => {
  const owner = await requireOwner(request.headers);
  await disconnect(owner);
  return { data: await readConnection(owner) };
});
