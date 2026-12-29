/** App-owned collections from DB_DESIGN.md section 5. Better Auth manages its own. */
export const COLLECTIONS = [
  'internalAccess', 'preferences',
  'projects', 'drafts', 'conversations', 'messages',
  'storyboards', 'approvals', 'videos',
  'jobs', 'jobStages', 'stageAttempts', 'renderAttempts',
  'assets', 'mediaGrants', 'voiceSamples',
  'commands', 'outbox', 'resourceSlots', 'rateLimitBuckets', 'serviceNonces', 'schemaMigrations', 'diagnosticEvents',
  'instagramConnections', 'oauthStates', 'publishIntents', 'publishPayloads', 'publishAttempts',
] as const;

export type CollectionName = (typeof COLLECTIONS)[number];
