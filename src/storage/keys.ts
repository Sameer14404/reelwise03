import { z } from 'zod';

const segment = z.string().regex(/^[A-Za-z0-9_-]+$/, 'unsafe object key segment');
const extension = z.string().regex(/^[a-z0-9]{1,5}$/, 'unsafe file extension');

/** The only place R2 object keys are built. Layout from SYSTEM_DESIGN.md section 10. */
export function assetKey(p: {
  ownerId: string;
  projectId: string;
  videoId: string;
  attemptId: string;
  assetId: string;
  ext: string;
}): string {
  const [owner, project, video, attempt, asset] = [p.ownerId, p.projectId, p.videoId, p.attemptId, p.assetId].map((s) =>
    segment.parse(s),
  );
  return `owners/${owner}/projects/${project}/videos/${video}/attempts/${attempt}/${asset}.${extension.parse(p.ext)}`;
}
