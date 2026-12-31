import type { Visual } from './plan';

/** Character-level speech timing, as returned by ElevenLabs "with timestamps". */
export type Alignment = {
  characters: string[];
  startSeconds: number[];
  endSeconds: number[];
};

export type SceneSpeech = {
  sceneId: string;
  /** Path relative to the run's public/ folder, e.g. "audio/hook.mp3". */
  audioSrc: string;
  durationSeconds: number;
  text: string;
  alignment: Alignment;
  provider: string;
  /** True when timings are estimated (offline fixture voice), not measured by the provider. */
  estimated: boolean;
  fingerprint: string;
};

export type TimelineEvent = { targetId: string; action: 'reveal' | 'emphasize'; frame: number };
export type Caption = { text: string; startFrame: number; endFrame: number };

export type TimelineScene = {
  id: string;
  kicker: string;
  startFrame: number;
  durationFrames: number;
  audioSrc: string | null;
  visual: Visual;
  largeText?: boolean;
  events: TimelineEvent[];
  captions: Caption[];
};

export type Timeline = {
  schemaVersion: 1;
  title: string;
  fps: number;
  width: number;
  height: number;
  totalFrames: number;
  scenes: TimelineScene[];
  provenance: { planHash: string; speechProvider: string; estimatedTiming: boolean; compilerVersion: string };
};
