import 'dotenv/config';
import { randomBytes } from 'node:crypto';
import { afterAll } from 'vitest';
import { database, mongoClient } from '@/src/db/client';

// Each test file gets its own throwaway database, so the real one is never touched.
const name = `reelwise_test_${randomBytes(5).toString('hex')}`;
process.env.MONGODB_DB = name;
// Nor the real video storage: the tests keep their files in a folder.
for (const key of Object.keys(process.env)) if (key.startsWith('CLOUDINARY_')) delete process.env[key];

afterAll(async () => {
  const db = database();
  if (db.databaseName !== name) throw new Error('Refusing to delete a database the tests did not create');
  await db.dropDatabase();
  await mongoClient().close();
});
