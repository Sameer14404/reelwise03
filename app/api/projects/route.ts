import { z } from 'zod';
import { requireOwner } from '@/src/auth/session';
import { DomainError } from '@/src/domain/errors';
import { createProject, projectTitle } from '@/src/domain/projects';
import { readBody, route } from '@/src/http/route';

const body = z.object({ title: projectTitle.optional() }).strict();

export const POST = route(async (request) => {
  const owner = await requireOwner(request.headers);
  const key = request.headers.get('idempotency-key') ?? '';
  if (!/^[!-~]{16,128}$/.test(key)) throw new DomainError('VALIDATION_FAILED', 422, 'The request needs an Idempotency-Key.');
  const { title } = await readBody(request, body);
  return { status: 201, data: await createProject(owner, key, title) };
});
