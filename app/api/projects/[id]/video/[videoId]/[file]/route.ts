import { requireOwner } from '@/src/auth/session';
import { DomainError, notFound } from '@/src/domain/errors';
import { videoTitle } from '@/src/domain/videos';
import { route } from '@/src/http/route';
import { openMedia } from '@/src/storage/media';

const FILES = { 'video.mp4': ['mp4', 'video/mp4'], 'poster.jpg': ['jpg', 'image/jpeg'] } as const;
type Context = { params: Promise<{ id: string; videoId: string; file: string }> };

/** The files of a video, for its owner only. Players ask for parts of it, to start fast and to jump. */
export const GET = route(async (request, { params }: Context) => {
  const owner = await requireOwner(request.headers);
  const { id, videoId, file } = await params;
  if (!Object.hasOwn(FILES, file)) throw notFound();
  const [ext, type] = FILES[file as keyof typeof FILES];
  const title = await videoTitle(owner, id, videoId);
  const part = await openMedia(id, videoId, ext, request.headers.get('range'), request.signal);
  if (part === 'missing') throw notFound();
  if (part === 'invalid') throw new DomainError('INVALID_RANGE', 416, 'That part of the video does not exist.');

  const headers = new Headers({ 'Content-Type': type, 'Accept-Ranges': 'bytes', 'X-Content-Type-Options': 'nosniff' });
  if (new URL(request.url).searchParams.has('download')) {
    // Cut by whole characters: half an emoji cannot be sent.
    const name = `${[...title.replace(/[\\/:*?"<>|\p{C}]+/gu, ' ').trim()].slice(0, 80).join('') || 'video'}.${ext}`;
    headers.set('Content-Disposition', `attachment; filename="video.${ext}"; filename*=UTF-8''${encodeURIComponent(name).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16)}`)}`);
  }
  if (part.length) headers.set('Content-Length', part.length);
  if (part.range) headers.set('Content-Range', part.range);
  return new Response(part.body, { status: part.status, headers });
});
