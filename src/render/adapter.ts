import type { Timeline } from '../contracts/timeline';

export type RenderInput = { attemptId: string; timeline: Timeline };
export type RenderAttempt = { attemptId: string; sandboxId?: string; commandId?: string };
export type RenderStatus = { state: 'running' | 'succeeded' | 'failed'; percent: number | null };
export type RenderResult = { objectKey: string; sha256: string; bytes: number };

/**
 * From SYSTEM_DESIGN.md section 9. Local and Vercel Sandbox versions will implement it;
 * until then the CLI calls renderTimeline() in render.ts directly.
 */
export interface RenderAdapter {
  start(input: RenderInput): Promise<RenderAttempt>;
  status(attempt: RenderAttempt): Promise<RenderStatus>;
  cancel(attempt: RenderAttempt): Promise<void>;
  collect(attempt: RenderAttempt): Promise<RenderResult>;
}
