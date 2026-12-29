import { configStatus } from '@/src/config/env';
import { success } from '@/src/contracts/api';
import { newId } from '@/src/contracts/ids';

export const dynamic = 'force-dynamic';

/** Which config groups are present. Never returns values or variable names. */
export function GET() {
  const requestId = newId('req');
  return Response.json(success({ status: 'ok', configured: configStatus() }, requestId), {
    headers: { 'Cache-Control': 'private, no-store', 'X-Request-Id': requestId },
  });
}
