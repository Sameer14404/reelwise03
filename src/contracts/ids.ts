import { randomBytes } from 'node:crypto';
import { z } from 'zod';

/** Prefixes taken from the examples in API_DESIGN.md and DB_DESIGN.md. */
export type IdPrefix = 'prj' | 'cnv' | 'stb' | 'vid' | 'job' | 'apr' | 'ast' | 'igc' | 'pub' | 'pay' | 'req' | 'acc' | 'rlb';

export const appIdSchema = z.string().regex(/^[a-z]{2,8}_[A-Za-z0-9_-]{16,64}$/);

export const newId = (prefix: IdPrefix) => `${prefix}_${randomBytes(16).toString('base64url')}`;
