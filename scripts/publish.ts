import 'dotenv/config';
import { mongoClient } from '../src/db/client';
import { publishPost } from '../src/workflows/publish';

/** Started by the web app (src/workflows/launch.ts), not by hand. */
const [ownerId, postId] = process.argv.slice(2);
if (!ownerId || !postId) throw new Error('usage: publish <ownerId> <postId>');
await publishPost({ ownerId }, postId);
await mongoClient().close();
process.exit(0);
