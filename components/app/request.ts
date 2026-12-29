/** Calls the app's API. Failures come back as a message to show. An ended session goes to sign-in. */
export async function send<T>(
  method: 'POST' | 'PATCH' | 'DELETE',
  url: string,
  body: unknown,
  headers: Record<string, string> = {},
): Promise<{ data: T } | { error: string }> {
  let response: Response;
  try {
    response = await fetch(url, { method, headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) });
  } catch {
    return { error: 'Could not reach Reelwise. Check your connection and try again.' };
  }
  if (response.status === 204) return { data: undefined as T };
  const json = (await response.json().catch(() => null)) as { data?: T; error?: { code?: string; message?: string } } | null;
  if (response.ok && json) return { data: json.data as T };
  if (json?.error?.code === 'UNAUTHENTICATED' || json?.error?.code === 'ACCESS_DISABLED') {
    window.location.assign(`/sign-in?next=${encodeURIComponent(window.location.pathname + window.location.search)}`);
  }
  return { error: json?.error?.message ?? 'Something went wrong. Please try again.' };
}
