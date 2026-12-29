/** Where to go after sign-in. Anything that could leave this site falls back to the dashboard. */
export function safeReturnPath(value: unknown): string {
  const fallback = '/dashboard';
  if (typeof value !== 'string' || !value.startsWith('/') || value.length > 500) return fallback;
  const base = 'https://app.invalid';
  try {
    const url = new URL(value, base);
    if (url.origin !== base || url.pathname.startsWith('//') || /^\/(sign-in|api)(\/|$)/.test(url.pathname)) return fallback;
    return url.pathname + url.search;
  } catch {
    return fallback;
  }
}
