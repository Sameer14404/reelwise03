import { expect, it } from 'vitest';
import { editedLabel, projectStatus, toProjectFilter } from '@/src/contracts/project';

it('says how long ago a project was edited', () => {
  const now = Date.parse('2026-12-29T12:00:00Z');
  const label = (at: string) => editedLabel(at, now);
  expect(label('2026-12-29T11:59:30Z')).toBe('Edited just now');
  expect(label('2026-12-29T12:00:05Z')).toBe('Edited just now');
  expect(label('2026-12-29T11:59:00Z')).toBe('Edited 1 minute ago');
  expect(label('2026-12-29T10:00:00Z')).toBe('Edited 2 hours ago');
  expect(label('2026-12-28T11:00:00Z')).toBe('Edited yesterday');
  expect(label('2026-12-20T11:00:00Z')).toBe('Edited 20 Dec');
  expect(label('2025-12-20T11:00:00Z')).toBe('Edited 20 Dec 2025');
});

it('shows the status that matters most, and ignores unknown filters', () => {
  const flags = { drafts: true, ready: true, scheduled: false, published: false, needsAttention: false };
  expect(projectStatus({ activeJobId: null, flags })).toBe('ready');
  expect(projectStatus({ activeJobId: null, flags: { ...flags, needsAttention: true, published: true } })).toBe('attention');
  expect(projectStatus({ activeJobId: 'job_1', flags })).toBe('creating');
  expect(projectStatus({ activeJobId: null, flags: { ...flags, ready: false } })).toBe('draft');
  expect(toProjectFilter('ready')).toBe('ready');
  expect(toProjectFilter(['ready', 'x'])).toBe('all');
});
