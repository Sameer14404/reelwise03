/** A failure the user can act on. Route handlers turn it into the API error envelope. */
export class DomainError extends Error {
  constructor(
    readonly code: string,
    readonly status: 400 | 401 | 403 | 404 | 409 | 413 | 415 | 416 | 422 | 429 | 503,
    message: string,
    readonly retryable = false,
    readonly details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = 'DomainError';
  }
}

/** Also used for records owned by someone else, so their existence is not revealed. */
export const notFound = () => new DomainError('NOT_FOUND', 404, 'We could not find that.');
