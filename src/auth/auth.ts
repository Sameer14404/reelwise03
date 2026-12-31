import 'server-only';
import { betterAuth } from 'better-auth';
import { mongodbAdapter } from 'better-auth/adapters/mongodb';
import type { MongoClient } from 'mongodb';
import { readConfig } from '../config/env';
import { database, mongoClient } from '../db/client';

const WEEK = 60 * 60 * 24 * 7;

/**
 * Never mount Better Auth's own handler on a route: it would skip the approved-email check.
 * Everything goes through session.ts. Only the operator script passes `allowSignUp`.
 */
export function createAuth({ allowSignUp = false } = {}) {
  const { BETTER_AUTH_SECRET, BETTER_AUTH_URL } = readConfig('auth');
  return betterAuth({
    secret: BETTER_AUTH_SECRET,
    baseURL: BETTER_AUTH_URL,
    trustedOrigins: [appOrigin()],
    database: mongodbAdapter(database(), { client: mongoClient() }),
    emailAndPassword: { enabled: true, disableSignUp: !allowSignUp, autoSignIn: false, minPasswordLength: 12 },
    session: { expiresIn: WEEK },
    telemetry: { enabled: false },
  });
}

export const appOrigin = () => new URL(readConfig('auth').BETTER_AUTH_URL).origin;

let shared: { client: MongoClient; auth: ReturnType<typeof createAuth> } | undefined;

/** Rebuilt when the database client is replaced, because it holds on to the client it was made with. */
export function auth() {
  const client = mongoClient();
  if (shared?.client !== client) shared = { client, auth: createAuth() };
  return shared.auth;
}
