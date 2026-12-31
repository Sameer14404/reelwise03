import { expect, it } from 'vitest';
import { safeReturnPath } from '@/src/auth/return-path';

it('returns to pages on this site only', () => {
  expect(safeReturnPath('/projects/prj_1/idea?x=1')).toBe('/projects/prj_1/idea?x=1');
  for (const bad of [undefined, ['/a'], '', 'https://evil.test', '//evil.test', '/\\evil.test', '/\t/evil.test', '/.//evil.test', '/sign-in?next=/a', '/api/session', 'javascript:alert(1)']) {
    expect(safeReturnPath(bad)).toBe('/dashboard');
  }
});
