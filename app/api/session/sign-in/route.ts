import { z } from 'zod';
import { signIn } from '@/src/auth/session';
import { clientIp, readBody, route } from '@/src/http/route';

const body = z.object({ email: z.string().trim().min(1).max(254), password: z.string().min(1).max(128) }).strict();

export const POST = route(async (request) => {
  const { session, cookies } = await signIn(await readBody(request, body), clientIp(request));
  return { data: session, cookies };
});
