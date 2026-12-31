import { appOrigin } from '@/src/auth/auth';
import { currentSession } from '@/src/auth/session';
import { finishConnect } from '@/src/domain/instagram';
import { route } from '@/src/http/route';

/** Meta sends the person back here. Always answers with a page of the app, and never repeats what the address contained. */
export const GET = route(async (request) => {
  const query = new URL(request.url).searchParams;
  const to = (path: string) =>
    new Response(null, { status: 303, headers: { Location: `${appOrigin()}${path}`, 'Set-Cookie': 'instagram_state=; Path=/api/instagram/callback; Max-Age=0; HttpOnly; SameSite=Lax', 'Referrer-Policy': 'no-referrer' } });
  const session = await currentSession(request.headers);
  if (!session) return to('/sign-in?next=/dashboard');
  const cookie = /(?:^|;\s*)instagram_state=([^;]+)/.exec(request.headers.get('cookie') ?? '')?.[1];
  const { projectId, outcome } = await finishConnect({ ownerId: session.user.id }, { state: query.get('state'), code: query.get('code'), cookie });
  return to(`${projectId ? `/projects/${projectId}/publish` : '/settings'}?instagram=${outcome}`);
});
