/** Shared by the server and the dashboard. See API_DESIGN.md section 4.1. */

/** Not exclusive: a project can have a draft and an older scheduled video. */
export type ProjectFlags = { drafts: boolean; ready: boolean; scheduled: boolean; published: boolean; needsAttention: boolean; /** The latest post on Instagram. Missing until the first one. */ post?: 'posting' | 'trouble' | null };

export type ProjectView = {
  id: string;
  title: string;
  revision: number;
  conversationId: string;
  activeJobId: string | null;
  hasStoryboard: boolean;
  /** A video was started at least once. */
  hasVideoStep: boolean;
  video: { id: string; seconds: number; approved: boolean } | null;
  flags: ProjectFlags;
  createdAt: string;
  updatedAt: string;
};

export type Step = 'idea' | 'storyboard' | 'video' | 'publish';
/** The steps that can be opened from anywhere in the project. */
export const openSteps = (p: Pick<ProjectView, 'hasStoryboard' | 'hasVideoStep' | 'video'> & { flags?: ProjectFlags }): Step[] => [
  'idea', ...(p.hasStoryboard ? ['storyboard' as const] : []), ...(p.hasVideoStep ? ['video' as const] : []), ...(p.video?.approved || p.flags?.scheduled || p.flags?.published || p.flags?.post ? ['publish' as const] : []),
];

export const PROJECT_FILTERS = ['all', 'drafts', 'ready', 'scheduled', 'published', 'needs_attention'] as const;
export type ProjectFilter = (typeof PROJECT_FILTERS)[number];

export const toProjectFilter = (value: unknown): ProjectFilter => PROJECT_FILTERS.find((f) => f === value) ?? 'all';

export type ProjectStatus = 'creating' | 'posting' | 'attention' | 'scheduled' | 'published' | 'ready' | 'draft';

/** The one status shown on a card: whatever most needs the creator's eye comes first. */
export function projectStatus({ activeJobId, flags }: Pick<ProjectView, 'activeJobId' | 'flags'>): ProjectStatus {
  if (activeJobId) return 'creating';
  if (flags.post === 'posting') return 'posting';
  if (flags.needsAttention || flags.post === 'trouble') return 'attention';
  if (flags.scheduled) return 'scheduled';
  if (flags.published) return 'published';
  return flags.ready ? 'ready' : 'draft';
}

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** "Edited 2 hours ago", or a date after a week. Dates are in UTC until Settings has a timezone. */
export function editedLabel(updatedAt: string, now = Date.now()): string {
  const age = Math.max(0, now - Date.parse(updatedAt));
  if (age < MINUTE) return 'Edited just now';
  const ago = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });
  if (age < HOUR) return `Edited ${ago.format(-Math.floor(age / MINUTE), 'minute')}`;
  if (age < DAY) return `Edited ${ago.format(-Math.floor(age / HOUR), 'hour')}`;
  if (age < 7 * DAY) return `Edited ${ago.format(-Math.floor(age / DAY), 'day')}`;
  const date = new Date(updatedAt);
  const year = date.getUTCFullYear() === new Date(now).getUTCFullYear() ? undefined : 'numeric';
  return `Edited ${date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year, timeZone: 'UTC' })}`;
}

/** The page a card opens: the one its status is about. */
export function cardStep(p: ProjectView): Step {
  const { needsAttention, scheduled, published, post } = p.flags;
  // A newer version that still has to be watched comes before the one that is online.
  const online = published && p.video?.approved !== false;
  if (!p.activeJobId && !needsAttention && (scheduled || online || post)) return 'publish';
  return p.hasVideoStep ? 'video' : p.hasStoryboard ? 'storyboard' : 'idea';
}
