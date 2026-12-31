import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { signature } from '@/src/storage/cloudinary';
import { videoPath } from '@/src/storage/files';
import { discardVideo, openMedia, removeProjectMedia, storeVideo, withVideoFile } from '@/src/storage/media';

type Call = { url: string; init: RequestInit };
let calls: Call[];
let dir: string;
const answers = (answer: (call: Call) => Response | Promise<Response>) =>
  vi.stubGlobal('fetch', async (url: string, init: RequestInit = {}) => {
    calls.push({ url: String(url), init });
    return answer({ url: String(url), init });
  });
const files = () => {
  const made = { mp4: path.join(dir, 'a.mp4'), jpg: path.join(dir, 'a.jpg') };
  writeFileSync(made.mp4, 'video');
  writeFileSync(made.jpg, 'pic');
  return made;
};
const sizes = ({ init }: Call) => Response.json({ bytes: ((init.body as FormData).get('file') as Blob).size });

beforeEach(() => {
  calls = [];
  dir = mkdtempSync(path.join(tmpdir(), 'reelwise-media-'));
  vi.stubEnv('REELWISE_DATA_DIR', path.join(dir, 'data'));
  vi.stubEnv('CLOUDINARY_CLOUD_NAME', 'demo');
  vi.stubEnv('CLOUDINARY_API_KEY', 'key');
  vi.stubEnv('CLOUDINARY_API_SECRET', 'secret');
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  rmSync(dir, { recursive: true, force: true });
});

describe('Cloudinary', () => {
  it('signs the way Cloudinary documents', () => {
    const params = { timestamp: '1315060510', public_id: 'sample_image', eager: 'w_400,h_300,c_pad|w_260,h_200,c_crop' };
    expect(signature(params, 'abcd')).toBe('bfd09f95f331f558cbd1320e67aa8d488770583e');
  });

  it('stores both files privately and never sends the secret', async () => {
    answers(sizes);
    await storeVideo('prj_1', 'vid_1', files());
    expect(calls.map((c) => c.url).sort()).toEqual(['image', 'video'].map((t) => `https://api.cloudinary.com/v1_1/demo/${t}/upload`));
    for (const { init } of calls) {
      const body = init.body as FormData;
      expect(body.get('type')).toBe('authenticated');
      expect(body.get('public_id')).toBe('reelwise/projects/prj_1/videos/vid_1');
      expect([...body.values()]).not.toContain('secret');
    }
  });

  it('gives up at once when the keys are refused, and does not name them', async () => {
    answers(() => new Response('bad key', { status: 401 }));
    await expect(storeVideo('prj_1', 'vid_1', files())).rejects.toThrow('Cloudinary upload failed (401)');
    expect(calls).toHaveLength(2);
  });

  it('tries again after a problem that passes', async () => {
    let first = true;
    answers((call) => {
      if (call.url.includes('/video/') && first) return (first = false), new Response(null, { status: 503 });
      return sizes(call);
    });
    await storeVideo('prj_1', 'vid_1', files());
    expect(calls).toHaveLength(3);
  });

  it('passes on the part a player asks for', async () => {
    answers(() => new Response('ide', { status: 206, headers: { 'content-length': '3', 'content-range': 'bytes 1-3/5' } }));
    const part = await openMedia('prj_1', 'vid_1', 'mp4', 'bytes=1-3');
    expect(part).toMatchObject({ status: 206, length: '3', range: 'bytes 1-3/5' });
    expect(calls[0]!.init.headers).toEqual({ Range: 'bytes=1-3' });
    expect(calls[0]!.url).toMatch(/^https:\/\/res\.cloudinary\.com\/demo\/video\/authenticated\/s--[\w-]{8}--\/v1\/reelwise\/projects\/prj_1\/videos\/vid_1\.mp4$/);
  });

  it('tells a missing file and an impossible part from a failure', async () => {
    for (const [status, result] of [[404, 'missing'], [416, 'invalid']] as const) {
      answers(() => new Response(null, { status }));
      expect(await openMedia('prj_1', 'vid_1', 'mp4', null)).toBe(result);
    }
    answers(() => new Response(null, { status: 500 }));
    await expect(openMedia('prj_1', 'vid_1', 'mp4', null)).rejects.toThrow('(500)');
  });

  it('plays a video from before Cloudinary from this computer', async () => {
    answers(() => new Response(null, { status: 500 }));
    const file = videoPath('prj_1', 'old', 'mp4');
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, 'older');
    const part = await openMedia('prj_1', 'old', 'mp4', 'bytes=0-1');
    if (typeof part === 'string') throw new Error(part);
    expect(await new Response(part.body).text()).toBe('ol');
    expect(await withVideoFile('prj_1', 'old', async (f) => f)).toBe(file);
    expect(calls).toHaveLength(0);
  });

  it('fetches a video for posting and removes the copy', async () => {
    answers(() => new Response('video'));
    const used = await withVideoFile('prj_1', 'vid_1', async (file) => (expect(readFileSync(file, 'utf8')).toBe('video'), file));
    expect(() => readFileSync(used)).toThrow();
  });

  it('deletes one video or one project, never more', async () => {
    let more = true;
    answers(({ url }) => (url.includes('/video/') && more ? ((more = false), Response.json({ partial: true })) : Response.json({ partial: false })));
    await removeProjectMedia('prj_1');
    await discardVideo('prj_1', 'vid_1');
    const prefixes = calls.map((c) => new URL(c.url).searchParams.get('prefix'));
    expect(prefixes).toEqual([...Array(3).fill('reelwise/projects/prj_1/'), ...Array(2).fill('reelwise/projects/prj_1/videos/vid_1')]);
    await expect(removeProjectMedia('')).rejects.toThrow('unsafe');
    await expect(removeProjectMedia('../x')).rejects.toThrow('unsafe');
    expect(calls).toHaveLength(5);
  });
});

it('keeps everything on this computer without Cloudinary', async () => {
  vi.stubEnv('CLOUDINARY_API_SECRET', '');
  answers(() => new Response(null, { status: 500 }));
  await storeVideo('prj_1', 'vid_1', files());
  expect(readFileSync(videoPath('prj_1', 'vid_1', 'mp4'), 'utf8')).toBe('video');
  expect(await openMedia('prj_1', 'other', 'mp4', null)).toBe('missing');
  await removeProjectMedia('prj_1');
  expect(await openMedia('prj_1', 'vid_1', 'mp4', null)).toBe('missing');
  expect(calls).toHaveLength(0);
});
