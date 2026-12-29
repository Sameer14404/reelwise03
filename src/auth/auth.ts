import 'server-only';
import { betterAuth } from 'better-auth';
import { mongodbAdapter } from 'better-auth/adapters/mongodb';
import { readConfig } from '../config/env';
import { database, mongoClient } from '../db/client';

/**
 * Not mounted on a route yet. Sign-in also needs the internalAccess allowlist check,
 * so expose this through the /api/session facade, not Better Auth's own handler.
 */
export function createAuth() {
  const { BETTER_AUTH_SECRET, BETTER_AUTH_URL } = readConfig('auth');
  return betterAuth({
    secret: BETTER_AUTH_SECRET,
    baseURL: BETTER_AUTH_URL,
    trustedOrigins: [new URL(BETTER_AUTH_URL).origin],
    database: mongodbAdapter(database(), { client: mongoClient() }),
    emailAndPassword: { enabled: true, disableSignUp: true, minPasswordLength: 12 },
    session: { expiresIn: 60 * 60 * 24 * 7 },
  });
}
