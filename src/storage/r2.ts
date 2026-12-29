import 'server-only';
import { S3Client } from '@aws-sdk/client-s3';
import { readConfig } from '../config/env';

export function r2Client(): S3Client {
  const c = readConfig('storage');
  return new S3Client({
    region: 'auto',
    endpoint: `https://${c.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
    credentials: { accessKeyId: c.R2_ACCESS_KEY_ID, secretAccessKey: c.R2_SECRET_ACCESS_KEY },
  });
}
