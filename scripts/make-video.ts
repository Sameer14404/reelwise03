import 'dotenv/config';
import { mongoClient } from '../src/db/client';
import { makeVideo } from '../src/workflows/make-video';

/** Started by the web app (src/workflows/launch.ts), not by hand. */
const [ownerId, jobId] = process.argv.slice(2);
if (!ownerId || !jobId) throw new Error('usage: make-video <ownerId> <jobId>');
await makeVideo({ ownerId }, jobId);
await mongoClient().close();
process.exit(0);
