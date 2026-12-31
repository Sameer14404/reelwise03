/** Reads a Range header with one part. Null means the whole file, which is also right for a header nobody understands. */
export function byteRange(header: string | null, size: number): { start: number; end: number } | 'invalid' | null {
  const match = header && /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  if (!match || (!match[1] && !match[2])) return null;
  // "-500" is the last 500 bytes.
  const start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
  const end = match[1] && match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
  return start <= end && start < size ? { start, end } : 'invalid';
}
