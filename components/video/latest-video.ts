import type { VideoState } from '@/src/contracts/video';

/** By project: the newest state this browser tab has seen. Written only in the browser, because the server's memory is shared by everyone. */
const latest = new Map<string, VideoState>();

/** `state`, or what was seen later: the browser's Back button brings a page back with its old data. */
export function newest(projectId: string, state: VideoState): VideoState {
  const seen = latest.get(projectId);
  return seen && seen.asOf > state.asOf ? seen : state;
}

/** Keeps `state` unless a newer one is known, and returns the newest. */
export function remember(projectId: string, state: VideoState): VideoState {
  const now = newest(projectId, state);
  latest.set(projectId, now);
  return now;
}
