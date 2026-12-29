import 'server-only';
import { MongoClient, MongoNetworkError, MongoServerSelectionError, MongoTopologyClosedError, type Db } from 'mongodb';
import { readConfig } from '../config/env';

/** How long a request waits for the database before giving up. The driver's own default is 30 seconds. */
const TIMEOUT_MS = 5000;

// Kept on globalThis so dev hot reloads reuse one connection pool.
const cache = globalThis as typeof globalThis & { __mongoClient?: MongoClient };

/** Do not keep the result between requests: the client is replaced after a failed first connection. */
export function mongoClient(): MongoClient {
  if (cache.__mongoClient) return cache.__mongoClient;
  const client = new MongoClient(readConfig('database').MONGODB_URI, {
    serverSelectionTimeoutMS: TIMEOUT_MS,
    connectTimeoutMS: TIMEOUT_MS,
  });
  // A client whose first connection fails never works again, so the next request must start a new one.
  client.once('topologyClosed', () => {
    if (cache.__mongoClient === client) cache.__mongoClient = undefined;
  });
  return (cache.__mongoClient = client);
}

export function database(): Db {
  return mongoClient().db(readConfig('database').MONGODB_DB);
}

/** True when the database could not be reached. Better Auth wraps the driver's error, so causes are checked too. */
export function isDatabaseDown(error: unknown): boolean {
  for (let e = error; e instanceof Error; e = e.cause) {
    if (e instanceof MongoServerSelectionError || e instanceof MongoNetworkError || e instanceof MongoTopologyClosedError) return true;
    // Looking up a mongodb+srv:// address failed.
    if (/^query(Srv|Txt)$/.test((e as NodeJS.ErrnoException).syscall ?? '')) return true;
  }
  return false;
}
