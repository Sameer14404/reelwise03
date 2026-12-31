import 'server-only';
import { database } from './client';

/** From DB_DESIGN.md section 7. Each part of the app adds the ones it needs. Safe to run again. */
export async function ensureIndexes() {
  const db = database();
  await Promise.all([
    db.collection('internalAccess').createIndexes([
      { name: 'access_email', key: { normalizedEmail: 1 }, unique: true },
      { name: 'access_user', key: { provisionedUserId: 1 }, unique: true, partialFilterExpression: { provisionedUserId: { $type: 'string' } } },
    ]),
    db.collection('rateLimitBuckets').createIndexes([
      { name: 'rate_bucket', key: { subjectHash: 1, action: 1, windowStart: 1 }, unique: true },
      { name: 'rate_expiry', key: { expiresAt: 1 }, expireAfterSeconds: 0 },
    ]),
    db.collection('projects').createIndex({ ownerId: 1, updatedAt: -1, _id: -1 }, { name: 'project_list' }),
    // One Instagram login per person, and an Instagram account belongs to one person only.
    db.collection('instagramConnections').createIndexes([
      { name: 'connection_owner', key: { ownerId: 1 }, unique: true },
      { name: 'connection_account', key: { 'account.id': 1 }, unique: true, partialFilterExpression: { 'account.id': { $type: 'string' } } },
    ]),
    db.collection('oauthStates').createIndex({ expiresAt: 1 }, { name: 'oauth_expiry', expireAfterSeconds: 0 }),
    db.collection('publishIntents').createIndexes([
      // A video has at most one post that is waiting or on its way, so a double click cannot post twice.
      { name: 'intent_open', key: { projectId: 1 }, unique: true, partialFilterExpression: { open: true } },
      { name: 'intent_due', key: { state: 1, 'schedule.at': 1 } },
      { name: 'intent_flags', key: { flagsDue: 1 }, sparse: true },
      { name: 'intent_history', key: { ownerId: 1, projectId: 1, createdAt: -1 } },
    ]),
    // Better Auth checks for duplicates itself; these also stop two sign-ups at the same moment.
    // The names match indexes that already exist: MongoDB refuses the same index under a second name.
    db.collection('user').createIndex({ email: 1 }, { name: 'user_email_uidx', unique: true }),
    db.collection('session').createIndex({ token: 1 }, { name: 'session_token_uidx', unique: true }),
    db.collection('session').createIndex({ userId: 1 }, { name: 'session_userId_idx' }),
    db.collection('account').createIndex({ userId: 1 }, { name: 'account_userId_idx' }),
  ]);
}
