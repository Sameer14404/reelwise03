import { signOut } from '@/src/auth/session';
import { route } from '@/src/http/route';

export const POST = route(async (request) => ({ status: 204, cookies: await signOut(request.headers) }));
