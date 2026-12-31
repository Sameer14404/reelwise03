type Failure = { error: string; code?: string; details?: Record<string, unknown> };

/**
 * Calls the app's API. Failures come back as a message to show; no `code` means no answer arrived.
 * An ended session goes to sign-in, except in the background, where that would throw away what is on the screen.
 */
export async function send<T>(
  method: 'GET' | 'POST' | 'PATCH' | 'DELETE',
  url: string,
  body: unknown,
  headers: Record<string, string> = {},
  { background = false } = {},
): Promise<{ data: T } | Failure> {
  const json = body === undefined ? undefined : JSON.stringify(body);
  let response: Response;
  try {
    // Lets a small save finish even if the tab closes. Browsers allow 64 KB, at most 3 bytes per character.
    const keepalive = background && json !== undefined && json.length < 20_000;
    response = await fetch(url, { method, headers: { 'Content-Type': 'application/json', ...headers }, body: json, keepalive });
  } catch {
    return { error: 'Could not reach Reelwise. Check your connection and try again.' };
  }
  if (response.status === 204) return { data: undefined as T };
  const reply = (await response.json().catch(() => null)) as { data?: T; error?: { code: string; message: string; details?: Record<string, unknown> } } | null;
  if (response.ok && reply) return { data: reply.data as T };
  const { code, message, details } = reply?.error ?? {};
  const signedOut = code === 'UNAUTHENTICATED' || code === 'ACCESS_DISABLED';
  if (signedOut && !background) {
    window.location.assign(`/sign-in?next=${encodeURIComponent(window.location.pathname + window.location.search)}`);
  }
  return { error: message ?? 'Something went wrong. Please try again.', code: signedOut ? 'UNAUTHENTICATED' : code, details };
}
