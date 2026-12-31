import 'server-only';
import { openAsBlob } from 'node:fs';
import { appOrigin } from '../auth/auth';
import { readConfig } from '../config/env';
import type { InstagramAccount } from '../contracts/publish';

/**
 * Instagram API with Unified Login, checked against Meta's documentation on December 31, 2026:
 * https://developers.facebook.com/documentation/instagram-platform/
 * Nothing outside this file knows Meta's addresses or error codes.
 */
const VERSION = 'v27.0';
const TIMEOUT_MS = 30_000;
const UPLOAD_TIMEOUT_MS = 5 * 60_000;

/** Tests use a stand-in for Meta. Only this computer can be one, so a token can never be sent elsewhere by mistake. */
function hosts() {
  const fake = process.env.INSTAGRAM_FAKE_URL;
  if (fake && ['localhost', '127.0.0.1'].includes(new URL(fake).hostname)) return { login: fake, graph: fake, upload: fake };
  return { login: 'https://www.facebook.com', graph: 'https://graph.facebook.com', upload: 'https://rupload.facebook.com' };
}

/**
 * - `signin`: the login no longer works, or lacks a permission
 * - `limit`: the account's posts for today are used up
 * - `account`: Instagram restricted the account
 * - `rejected`: Instagram does not accept this video or caption
 * - `temporary`: a problem on Meta's side; the request was answered
 * - `silent`: no usable answer, so the request may have worked
 */
export type InstagramErrorKind = 'signin' | 'limit' | 'account' | 'rejected' | 'temporary' | 'silent';
export class InstagramError extends Error {
  /** `detail` has codes only, so it is safe for the log. `refused`: Instagram answered that it did not do it. */
  constructor(readonly kind: InstagramErrorKind, detail: string, readonly refused = !['temporary', 'silent'].includes(kind)) {
    super(`Instagram: ${kind} (${detail})`);
    this.name = 'InstagramError';
  }
}

type MetaError = { code?: number; error_subcode?: number; is_transient?: boolean; message?: string };
function kindOf(status: number, { code = 0, error_subcode: sub = 0, is_transient }: MetaError): InstagramErrorKind {
  if (sub === 2207042) return 'limit';
  if (sub === 2207050 || sub === 2207051) return 'account';
  if (code === 190 || code === 102 || code === 10 || (code >= 200 && code < 300) || status === 401) return 'signin';
  if (is_transient || status >= 500 || status === 429 || [-2, -1, 1, 2, 4, 17, 32, 341, 613, 9007].includes(code) || sub === 2207008) return 'temporary';
  return 'rejected';
}

async function call<T>(url: URL, init: RequestInit = {}, timeout = TIMEOUT_MS): Promise<T> {
  let response: Response;
  let body: (T & { error?: MetaError }) | null;
  try {
    response = await fetch(url, { ...init, redirect: 'error', signal: AbortSignal.timeout(timeout) });
    body = (await response.json()) as typeof body;
  } catch {
    // The error itself is not kept: it can contain the address, and that can contain a secret.
    throw new InstagramError('silent', 'no answer');
  }
  if (response.ok && body && !body.error) return body;
  const error = body?.error;
  if (!error) throw new InstagramError('silent', `status ${response.status}`);
  const kind = kindOf(response.status, error);
  // "Not ready yet" and "no longer there" are temporary, but certain.
  const refused = !['temporary', 'silent'].includes(kind) || [2207027, 2207008].includes(error.error_subcode ?? 0);
  const problem = new InstagramError(kind, `status ${response.status}, code ${error.code}/${error.error_subcode ?? '-'}`, refused);
  throw Object.assign(problem, { aboutRedirect: /redirect_uri/i.test(error.message ?? '') });
}

const graph = (path: string, query: Record<string, string> = {}) => new URL(`/${VERSION}/${path}?${new URLSearchParams(query)}`, hosts().graph);
const auth = (token: string) => ({ Authorization: `Bearer ${token}` });
const id = (value: string) => encodeURIComponent(value);
const post = (token: string, body: Record<string, string>): RequestInit => ({ method: 'POST', headers: auth(token), body: new URLSearchParams(body) });

/** Must be the same, letter for letter, as the one saved in the Meta app. */
export const redirectUrl = () => process.env.INSTAGRAM_REDIRECT_URL?.trim() || `${appOrigin()}/api/instagram/callback`;

export function loginUrl(state: string): string {
  const { META_APP_ID, META_LOGIN_CONFIG_ID } = readConfig('instagram');
  const query = new URLSearchParams({ client_id: META_APP_ID, config_id: META_LOGIN_CONFIG_ID, redirect_uri: redirectUrl(), response_type: 'code', prompt: 'login', state });
  return `${hosts().login}/dialog/oauth?${query}`;
}

export async function exchangeCode(code: string): Promise<string> {
  const { META_APP_ID, META_APP_SECRET } = readConfig('instagram');
  const query = { client_id: META_APP_ID, client_secret: META_APP_SECRET, code };
  const ask = (more = {}) => call<{ access_token?: string }>(graph('oauth/access_token', { ...query, ...more }));
  // The Instagram pages leave the redirect address out, the general login page asks for it.
  const { access_token } = await ask().catch((e) => (e.aboutRedirect ? ask({ redirect_uri: redirectUrl() }) : Promise.reject(e)));
  if (!access_token) throw new InstagramError('silent', 'no token');
  return access_token;
}

/** The Instagram accounts the person shared on the Meta page. */
export async function listAccounts(token: string): Promise<InstagramAccount[]> {
  const { data } = await call<{ data?: Partial<InstagramAccount>[] }>(graph('me/assigned_instagram_accounts', { fields: 'id,username', limit: '100' }), { headers: auth(token) });
  return (data ?? []).flatMap(({ id, username }) => (id && username ? [{ id: String(id), username }] : []));
}

/** A container is Instagram's name for a post that is being prepared. Nothing is visible to anyone yet. */
export async function createContainer(token: string, accountId: string, { caption, coverMs }: { caption: string; coverMs: number }): Promise<string> {
  const body = { media_type: 'REELS', upload_type: 'resumable', caption, thumb_offset: String(coverMs) };
  const { id: container } = await call<{ id?: string }>(graph(`${id(accountId)}/media`), post(token, body));
  if (!container) throw new InstagramError('temporary', 'no container');
  return String(container);
}

export async function uploadVideo(token: string, container: string, file: string): Promise<void> {
  const body = await openAsBlob(file);
  const headers = { Authorization: `OAuth ${token}`, offset: '0', file_size: String(body.size) };
  const { success } = await call<{ success?: boolean }>(new URL(`/ig-api-upload/${VERSION}/${id(container)}`, hosts().upload), { method: 'POST', headers, body }, UPLOAD_TIMEOUT_MS);
  if (!success) throw new InstagramError('temporary', 'upload not confirmed');
}

export type ContainerStatus = 'IN_PROGRESS' | 'FINISHED' | 'ERROR' | 'EXPIRED' | 'PUBLISHED';
/** `subcode` says why, for ERROR. */
export async function containerStatus(token: string, container: string): Promise<{ status: ContainerStatus; subcode: string }> {
  const answer = await call<{ status_code?: ContainerStatus; status?: string }>(graph(id(container), { fields: 'status_code,status' }), { headers: auth(token) });
  if (!answer.status_code) throw new InstagramError('temporary', 'no status');
  return { status: answer.status_code, subcode: /\b2207\d{3}\b/.exec(answer.status ?? '')?.[0] ?? '' };
}

/** Makes the post visible. The only call that must never be repeated without checking first. */
export async function publishContainer(token: string, accountId: string, container: string): Promise<string> {
  const { id: media } = await call<{ id?: string }>(graph(`${id(accountId)}/media_publish`), post(token, { creation_id: container }));
  if (!media) throw new InstagramError('silent', 'no media');
  return String(media);
}

export async function postLink(token: string, media: string): Promise<string | null> {
  const { permalink } = await call<{ permalink?: string }>(graph(id(media), { fields: 'permalink' }), { headers: auth(token) });
  return safeLink(permalink);
}

/** Finds a post whose confirmation got lost. */
export async function findPost(token: string, accountId: string, caption: string, since: Date): Promise<{ id: string; permalink: string | null } | null> {
  const { data } = await call<{ data?: { id: string; caption?: string; permalink?: string; timestamp?: string }[] }>(
    graph(`${id(accountId)}/media`, { fields: 'id,caption,permalink,timestamp', limit: '10' }), { headers: auth(token) },
  );
  // A minute of room, because clocks differ.
  const found = data?.find((m) => (m.caption ?? '').trim() === caption.trim() && Date.parse(m.timestamp ?? '') > since.getTime() - 60_000);
  return found ? { id: String(found.id), permalink: safeLink(found.permalink) } : null;
}

const safeLink = (link: string | undefined) => (link && /^https:\/\/(www\.)?instagram\.com\//.test(link) ? link : null);
