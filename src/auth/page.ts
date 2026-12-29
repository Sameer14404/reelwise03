import 'server-only';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { cache } from 'react';
import { DomainError } from '../domain/errors';
import { currentSession } from './session';

/** For pages. A disabled account counts as signed out. One lookup per request. */
export const pageSession = cache(async () => {
  try {
    return await currentSession(await headers());
  } catch (e) {
    if (e instanceof DomainError && e.code === 'ACCESS_DISABLED') return null;
    throw e;
  }
});

/** Call this in every private page: layouts are not re-run when moving between pages. */
export async function requirePageSession(returnTo: string) {
  return (await pageSession()) ?? redirect(`/sign-in?next=${encodeURIComponent(returnTo)}`);
}
