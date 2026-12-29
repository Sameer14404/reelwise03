/** Approximate glyph widths for bold DM Sans, in ems. Slightly generous, so text never touches the frame edge. */
const glyph = (c: string) =>
  /[0-9]/.test(c) ? 0.67 : /[.,:;'!|]/.test(c) ? 0.32 : /\s/.test(c) ? 0.28 : /[mwMW%@]/.test(c) ? 1 : /[A-Z]/.test(c) ? 0.8 : /[a-z/()-]/.test(c) ? 0.66 : 0.9;

/** Largest font size, up to `max`, at which `text` fits on one line of `width` pixels. */
export function fitFontSize(text: string, width: number, max: number): number {
  const ems = [...text].reduce((n, c) => n + glyph(c), 0);
  return Math.min(max, Math.floor(width / Math.max(ems, 1)));
}
