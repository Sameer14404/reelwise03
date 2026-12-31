import 'server-only';
import { createHash } from 'node:crypto';
import { openAsBlob } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { readConfig } from '../config/env';

/**
 * Videos in Cloudinary. Everything is stored as "authenticated": only an address signed with the secret opens it, and those
 * addresses stay on the server. Nothing outside this file knows Cloudinary's addresses.
 */
export type MediaType = 'video' | 'image';
const UPLOAD_TIMEOUT_MS = 5 * 60_000;
const TIMEOUT_MS = 30_000;

/** Has codes only, so it is safe for the log. */
export class CloudinaryError extends Error {
  constructor(what: string, readonly status: number) {
    super(`Cloudinary ${what} failed (${status || 'no answer'})`);
    this.name = 'CloudinaryError';
  }
}

const settings = () => readConfig('media');
const api = (path: string) => `https://api.cloudinary.com/v1_1/${settings().CLOUDINARY_CLOUD_NAME}/${path}`;

export function signature(params: Record<string, string>, secret: string): string {
  const text = Object.entries(params).map(([key, value]) => `${key}=${value}`).sort().join('&');
  return createHash('sha1').update(text + secret).digest('hex');
}

/** `name` is the public id with its extension. Asking for the format it was uploaded in gives the file unchanged. */
export function signedUrl(type: MediaType, name: string): string {
  const { CLOUDINARY_CLOUD_NAME: cloud, CLOUDINARY_API_SECRET: secret } = settings();
  const sign = createHash('sha1').update(name + secret).digest('base64url').slice(0, 8);
  return `https://res.cloudinary.com/${cloud}/${type}/authenticated/s--${sign}--/v1/${name}`;
}

async function ask(what: string, url: string, init: RequestInit): Promise<Response> {
  const response = await fetch(url, init).catch(() => null);
  if (!response) throw new CloudinaryError(what, 0);
  if (!response.ok) {
    await response.body?.cancel();
    throw new CloudinaryError(what, response.status);
  }
  return response;
}

/** Tries again after a problem that may pass. Everything here can safely be repeated. */
async function patiently<T>(work: () => Promise<T>, signal?: AbortSignal): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await work();
    } catch (e) {
      const passing = !(e instanceof CloudinaryError) || !e.status || e.status === 429 || e.status >= 500;
      if (signal?.aborted || !passing || attempt === 3) throw e;
      await sleep(attempt * 1000);
    }
  }
}

export async function upload(type: MediaType, publicId: string, file: string, signal?: AbortSignal): Promise<void> {
  const blob = await openAsBlob(file);
  await patiently(async () => {
    const { CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET } = settings();
    const params = { public_id: publicId, timestamp: String(Math.floor(Date.now() / 1000)), type: 'authenticated' };
    const body = new FormData();
    for (const [key, value] of Object.entries({ ...params, api_key: CLOUDINARY_API_KEY, signature: signature(params, CLOUDINARY_API_SECRET) })) body.set(key, value);
    body.set('file', blob, 'file');
    const limit = AbortSignal.timeout(UPLOAD_TIMEOUT_MS);
    const response = await ask('upload', api(`${type}/upload`), { method: 'POST', body, signal: signal ? AbortSignal.any([signal, limit]) : limit });
    const { bytes } = (await response.json()) as { bytes?: number };
    if (bytes !== blob.size) throw new CloudinaryError('upload check', 0);
  }, signal);
}

/** The answer to a request for the file, or for the part of it that `range` asks for. */
export const open = (type: MediaType, name: string, range?: string | null, signal?: AbortSignal): Promise<Response> =>
  ask('download', signedUrl(type, name), { headers: range ? { Range: range } : {}, signal });

export async function download(type: MediaType, name: string): Promise<Uint8Array> {
  return patiently(async () => new Uint8Array(await (await open(type, name, null, AbortSignal.timeout(UPLOAD_TIMEOUT_MS))).arrayBuffer()));
}

/** Removes everything whose public id starts with `prefix`. A signed address can keep working for a while, from Cloudinary's caches. */
export async function removeAll(prefix: string): Promise<void> {
  const { CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET } = settings();
  const headers = { Authorization: `Basic ${Buffer.from(`${CLOUDINARY_API_KEY}:${CLOUDINARY_API_SECRET}`).toString('base64')}` };
  for (const type of ['video', 'image'] as const) {
    // Up to 1,000 at a time.
    for (let more = true; more; ) {
      const query = new URLSearchParams({ prefix, invalidate: 'true' });
      const response = await patiently(() => ask('delete', api(`resources/${type}/authenticated?${query}`), { method: 'DELETE', headers, signal: AbortSignal.timeout(TIMEOUT_MS) }));
      more = ((await response.json()) as { partial?: boolean }).partial === true;
    }
  }
}
