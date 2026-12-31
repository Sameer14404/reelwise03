import 'server-only';
import type { z } from 'zod';
import { appOrigin } from '../auth/auth';
import { failure, success, type FieldError } from '../contracts/api';
import { newId } from '../contracts/ids';
import { isDatabaseDown } from '../db/client';
import { DomainError } from '../domain/errors';

const MAX_BODY = 256 * 1024;

type Reply = { status?: number; data?: unknown; cookies?: string[] };

/** Wraps a private API handler: request id, no caching, origin check on writes, one error format. */
export function route<Args extends unknown[]>(handler: (request: Request, ...args: Args) => Promise<Reply | Response>) {
  return async (request: Request, ...args: Args): Promise<Response> => {
    const requestId = newId('req');
    const headers = new Headers({ 'Cache-Control': 'private, no-store', 'X-Request-Id': requestId });
    try {
      if (!['GET', 'HEAD'].includes(request.method) && request.headers.get('origin') !== appOrigin()) {
        throw new DomainError('UNTRUSTED_ORIGIN', 403, 'This request did not come from the app.');
      }
      const reply = await handler(request, ...args);
      if (reply instanceof Response) {
        headers.forEach((value, name) => reply.headers.set(name, value));
        return reply;
      }
      const { status = 200, data, cookies = [] } = reply;
      for (const cookie of cookies) headers.append('Set-Cookie', cookie);
      return status === 204 ? new Response(null, { status, headers }) : Response.json(success(data, requestId), { status, headers });
    } catch (caught) {
      const down = isDatabaseDown(caught);
      if (down) console.error(`[${requestId}] ${request.method} failed: the database could not be reached`);
      const e = down
        ? new DomainError('SERVICE_UNAVAILABLE', 503, 'Reelwise is temporarily unavailable. Please try again in a moment.', true)
        : caught;
      if (e instanceof DomainError) {
        const { retryAfterSeconds, fieldErrors, ...details } = (e.details ?? {}) as { retryAfterSeconds?: number; fieldErrors?: FieldError[] };
        if (retryAfterSeconds) headers.set('Retry-After', String(retryAfterSeconds));
        return Response.json(
          failure({
            code: e.code,
            message: e.message,
            requestId,
            retryable: e.retryable,
            ...(fieldErrors && { fieldErrors }),
            ...(Object.keys(details).length && { details }),
          }),
          { status: e.status, headers },
        );
      }
      // The name only: messages from drivers can contain addresses or user content.
      console.error(`[${requestId}] ${request.method} failed: ${e instanceof Error ? e.name : 'unknown error'}`);
      return Response.json(
        failure({ code: 'INTERNAL_ERROR', message: 'Something went wrong. Please try again.', requestId, retryable: true }),
        { status: 500, headers },
      );
    }
  };
}

export async function readBody<T extends z.ZodTypeAny>(request: Request, schema: T): Promise<z.infer<T>> {
  if (!request.headers.get('content-type')?.toLowerCase().startsWith('application/json')) {
    throw new DomainError('UNSUPPORTED_MEDIA_TYPE', 415, 'Send JSON.');
  }
  const tooLarge = () => new DomainError('BODY_TOO_LARGE', 413, 'That is too much text to send at once.');
  if (Number(request.headers.get('content-length') ?? 0) > MAX_BODY) throw tooLarge();
  const text = await request.text();
  if (Buffer.byteLength(text) > MAX_BODY) throw tooLarge();
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    throw new DomainError('INVALID_JSON', 400, 'The request was not valid JSON.');
  }
  const result = schema.safeParse(json);
  if (result.success) return result.data;
  throw new DomainError('VALIDATION_FAILED', 422, 'Please check the highlighted fields.', false, {
    fieldErrors: result.error.issues.map((i) => ({ path: i.path.join('.'), code: i.code, message: i.message })),
  });
}

/** Vercel sets x-forwarded-for itself, so a visitor cannot fake it there. */
export const clientIp = (request: Request) => request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'local';
