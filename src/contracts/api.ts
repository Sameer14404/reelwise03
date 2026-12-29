/** Response envelopes from API_DESIGN.md sections 2.2 and 11. */

export type FieldError = { path: string; code: string; message: string };

export type ApiError = {
  code: string;
  message: string;
  requestId: string;
  retryable: boolean;
  fieldErrors?: FieldError[];
  details?: Record<string, unknown>;
};

export const success = <T>(data: T, requestId: string) => ({ data, meta: { requestId } });

export const list = <T>(data: T[], nextCursor: string | null, requestId: string) => ({
  data,
  page: { nextCursor, hasMore: nextCursor !== null },
  meta: { requestId },
});

export const failure = (error: ApiError) => ({ error });
