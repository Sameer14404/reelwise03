import { appOrigin } from '@/src/auth/auth';
import { requireOwner } from '@/src/auth/session';
import { connectBody } from '@/src/contracts/publish';
import { startConnect, STATE_SECONDS } from '@/src/domain/instagram';
import { readBody, route } from '@/src/http/route';

/** Starts connecting. The browser then goes to the official Meta page. */
export const POST = route(async (request) => {
  const owner = await requireOwner(request.headers);
  const { url, state } = await startConnect(owner, (await readBody(request, connectBody)).projectId);
  const secure = appOrigin().startsWith('https:') ? '; Secure' : '';
  return { data: { url }, cookies: [`instagram_state=${state}; Path=/api/instagram/callback; Max-Age=${STATE_SECONDS}; HttpOnly; SameSite=Lax${secure}`] };
});
