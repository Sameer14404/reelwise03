import 'server-only';
import { APIError } from 'better-auth/api';
import type { OwnerContext } from '../domain/context';
import { DomainError } from '../domain/errors';
import { hasAccess, normalizeEmail } from './access';
import { auth } from './auth';
import { returnAttempt, takeAttempt } from './rate-limit';

export type SessionView = {
  user: { id: string; email: string; name: string };
  expiresAt: string;
  workspaceId: string;
  capabilities: { generation: boolean; instagramPublishing: boolean };
};

/** The same answer for a wrong password, an unknown email and a disabled account. */
const badCredentials = () => new DomainError('INVALID_CREDENTIALS', 401, 'That email and password do not match.');

type Found = { user: { id: string; email: string; name: string }; session: { expiresAt: Date } };
const view = ({ user, session }: Found): SessionView => ({
  user: { id: user.id, email: user.email, name: user.name },
  expiresAt: session.expiresAt.toISOString(),
  workspaceId: user.id,
  // Neither works in the web app yet; see docs/BUILD_PLAN.md parts 5 and 9.
  capabilities: { generation: false, instagramPublishing: false },
});

/** Null when signed out. Access is checked every time, so disabling someone takes effect at once. */
export async function currentSession(headers: Headers): Promise<SessionView | null> {
  // Pages cannot set cookies, so only renewSession may extend a session. Otherwise the database and cookie disagree.
  return admitted(await auth().api.getSession({ headers, query: { disableRefresh: true } }));
}

/** Like currentSession, but also extends a session older than a day. Send the cookies on to the browser. */
export async function renewSession(headers: Headers): Promise<{ session: SessionView | null; cookies: string[] }> {
  const result = await auth().api.getSession({ headers, returnHeaders: true });
  return { session: await admitted(result.response), cookies: result.headers.getSetCookie() };
}

async function admitted(found: Found | null): Promise<SessionView | null> {
  if (!found) return null;
  if (!(await hasAccess(found.user.id))) {
    throw new DomainError('ACCESS_DISABLED', 403, 'This account no longer has access.');
  }
  return view(found);
}

/** Every private API route starts here. */
export async function requireOwner(headers: Headers): Promise<OwnerContext> {
  const session = await currentSession(headers);
  if (!session) throw new DomainError('UNAUTHENTICATED', 401, 'Please sign in.');
  return { ownerId: session.user.id };
}

export async function signIn(input: { email: string; password: string }, ip: string) {
  const email = normalizeEmail(input.email);
  const emailAtIp = `${email}\n${ip}`;
  await takeAttempt('sign-in:ip', ip);
  // Before the email-wide count, so one address cannot use up an email's allowance and lock its owner out.
  await takeAttempt('sign-in:email-ip', emailAtIp);
  await takeAttempt('sign-in:email', email);

  const result = await auth()
    .api.signInEmail({ body: { email, password: input.password }, returnHeaders: true })
    .catch((e: unknown) => {
      if (e instanceof APIError && (e.status === 'UNAUTHORIZED' || e.status === 'BAD_REQUEST')) throw badCredentials();
      throw e;
    });

  const cookies = result.headers.getSetCookie();
  if (!(await hasAccess(result.response.user.id))) {
    await (await auth().$context).internalAdapter.deleteSession(result.response.token);
    throw badCredentials();
  }
  await Promise.all([
    returnAttempt('sign-in:ip', ip),
    returnAttempt('sign-in:email-ip', emailAtIp),
    returnAttempt('sign-in:email', email),
  ]);
  const session = await currentSession(new Headers({ cookie: cookies.map((c) => c.split(';')[0]).join('; ') }));
  if (!session) throw new Error('The new session could not be read back');
  return { session, cookies };
}

/**
 * Also succeeds when the session has already ended. Returns cookies that clear the browser.
 * Better Auth only logs a failed delete, so the session is looked up before (an outage throws) and after.
 */
export async function signOut(headers: Headers): Promise<string[]> {
  const active = () => auth().api.getSession({ headers, query: { disableRefresh: true } });
  await active();
  const result = await auth().api.signOut({ headers, returnHeaders: true });
  if (await active()) throw new DomainError('SERVICE_UNAVAILABLE', 503, 'You are still signed in. Please try again.', true);
  return result.headers.getSetCookie();
}
