import { renewSession } from '@/src/auth/session';
import { DomainError } from '@/src/domain/errors';
import { route } from '@/src/http/route';

export const GET = route(async (request) => {
  const { session, cookies } = await renewSession(request.headers);
  if (!session) throw new DomainError('UNAUTHENTICATED', 401, 'Please sign in.');
  return { data: session, cookies };
});
