import type { VoicePreset } from './draft';
import type { Scene } from './plan';

/** Shared by the server and the Video screen. */

export type VideoStage = 'prepare' | 'narration' | 'timing' | 'render' | 'check';

export type VideoView = {
  id: string;
  seconds: number;
  voicePreset: VoicePreset;
  scenes: { scene: Scene; startSeconds: number }[];
  approved: boolean;
  /** A change from the chat that is in this video but could not be added to the storyboard, because both changed the same scene. */
  missingInStoryboard: boolean;
  /** Changes asked for in the chat, waiting for "Make new version". */
  proposal: { requests: { instruction: string; summary: string }[] } | null;
};

export type VideoState = {
  /** When the server read it, to tell which of two is newer. */
  asOf: number;
  /** The latest finished video. It stays while a new version is being made. */
  video: VideoView | null;
  job: { stage: VideoStage; scene: { now: number; of: number } | null; percent: number | null } | null;
  failed: string | null;
  /** How the video compares with the storyboard: made from it, an approved one is waiting, or it needs approval first. */
  storyboard: 'same' | 'approved' | 'unapproved';
};

/** 64 -> "1:04" */
export const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;

/** 64 -> "1 min 4 sec" */
export function spokenLength(seconds: number): string {
  const total = Math.round(seconds);
  const [min, sec] = [Math.floor(total / 60), total % 60];
  return [min && `${min} min`, (sec || !min) && `${sec} sec`].filter(Boolean).join(' ');
}

export const videoFile = (projectId: string, videoId: string, file: 'video.mp4' | 'poster.jpg') => `/api/projects/${projectId}/video/${videoId}/${file}`;
