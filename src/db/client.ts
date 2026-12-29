import 'server-only';
import { MongoClient, type Db } from 'mongodb';
import { readConfig } from '../config/env';

// Kept on globalThis so dev hot reloads reuse one connection pool.
const cache = globalThis as typeof globalThis & { __mongoClient?: MongoClient };

export function mongoClient(): MongoClient {
  return (cache.__mongoClient ??= new MongoClient(readConfig('database').MONGODB_URI));
}

export function database(): Db {
  return mongoClient().db(readConfig('database').MONGODB_DB);
}
