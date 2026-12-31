import 'server-only';
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { readConfig } from '../config/env';

const key = () => Buffer.from(readConfig('instagram').INSTAGRAM_TOKEN_KEY, 'base64');

/** Encrypts a login for the database. `place` is where it is stored, so a copy moved to another record cannot be opened. */
export function seal(secret: string, place: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key(), iv).setAAD(Buffer.from(place));
  const data = Buffer.concat([cipher.update(secret, 'utf8'), cipher.final()]);
  return ['v1', ...[iv, cipher.getAuthTag(), data].map((part) => part.toString('base64url'))].join('.');
}

/** Null when it was changed, moved, or made with another key. */
export function unseal(sealed: string, place: string): string | null {
  const [version, ...parts] = sealed.split('.');
  if (version !== 'v1' || parts.length !== 3) return null;
  const [iv, tag, data] = parts.map((part) => Buffer.from(part, 'base64url')) as [Buffer, Buffer, Buffer];
  try {
    const decipher = createDecipheriv('aes-256-gcm', key(), iv, { authTagLength: 16 }).setAAD(Buffer.from(place)).setAuthTag(tag);
    return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
  } catch {
    return null;
  }
}
