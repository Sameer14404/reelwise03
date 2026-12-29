import { describe, expect, it } from 'vitest';
import { configStatus, readConfig } from '@/src/config/env';
import { appIdSchema, newId } from '@/src/contracts/ids';
import { assetKey } from '@/src/storage/keys';

describe('ids', () => {
  it('match the documented format and are unique', () => {
    const a = newId('prj');
    expect(appIdSchema.safeParse(a).success).toBe(true);
    expect(newId('prj')).not.toBe(a);
  });
});

describe('config', () => {
  it('treats blank values as not configured', () => {
    expect(configStatus({ MONGODB_URI: ' ', MONGODB_DB: 'x' }).database).toBe(false);
    expect(configStatus({ MONGODB_URI: 'mongodb://localhost', MONGODB_DB: 'x' }).database).toBe(true);
  });

  it('names the missing variable without leaking values', () => {
    expect(() => readConfig('database', { MONGODB_URI: 'secret-uri' })).toThrow(/MONGODB_DB/);
    expect(() => readConfig('database', { MONGODB_URI: 'secret-uri' })).not.toThrow(/secret-uri/);
  });
});

describe('asset keys', () => {
  const parts = { ownerId: 'u1', projectId: 'prj_1', videoId: 'vid_1', attemptId: 'att_1', assetId: 'ast_1', ext: 'mp4' };

  it('follow the documented layout', () => {
    expect(assetKey(parts)).toBe('owners/u1/projects/prj_1/videos/vid_1/attempts/att_1/ast_1.mp4');
  });

  it('reject path traversal', () => {
    expect(() => assetKey({ ...parts, projectId: '../other' })).toThrow();
    expect(() => assetKey({ ...parts, ext: 'mp4/..' })).toThrow();
  });
});
