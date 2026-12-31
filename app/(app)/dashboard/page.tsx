import Link from 'next/link';
import { EmptyLibrary } from '@/components/dashboard/empty-library';
import { KeepFresh } from '@/components/dashboard/keep-fresh';
import { VideoCard } from '@/components/dashboard/video-card';
import { requirePageSession } from '@/src/auth/page';
import { editedLabel, projectStatus, toProjectFilter, type ProjectFilter } from '@/src/contracts/project';
import { listProjects } from '@/src/domain/projects';
import { settleTasks } from '@/src/domain/tasks';

export const metadata = { title: 'Your videos — Reelwise' };

const PAGE = 24;
const TEXT: Record<ProjectFilter, { title: string; empty: string }> = {
  all: { title: 'All videos', empty: '' },
  drafts: { title: 'Drafts', empty: 'You have no drafts.' },
  ready: { title: 'Ready', empty: 'Finished videos will appear here.' },
  scheduled: { title: 'Scheduled', empty: 'Videos waiting to be posted will appear here.' },
  published: { title: 'Published', empty: 'Videos you have posted will appear here.' },
  needs_attention: { title: 'Needs attention', empty: 'Nothing needs your attention.' },
};

type Search = Promise<{ filter?: string | string[]; pages?: string | string[] }>;

export default async function DashboardPage({ searchParams }: { searchParams: Search }) {
  const search = await searchParams;
  const filter = toProjectFilter(search.filter);
  const pages = Math.min(Math.max(Math.trunc(Number(search.pages)) || 1, 1), 50);
  const query = new URLSearchParams({ ...(filter !== 'all' && { filter }), ...(pages > 1 && { pages: String(pages) }) }).toString();
  const { user } = await requirePageSession(query ? `/dashboard?${query}` : '/dashboard');
  const owner = { ownerId: user.id };
  // Otherwise a card would say "Creating" forever when its process is gone.
  await settleTasks(owner);
  const { projects, more } = await listProjects(owner, filter, pages * PAGE);
  const { title, empty } = TEXT[filter];

  return (
    <main className="flex max-w-none flex-col gap-4 px-4 pb-10 pt-5 sm:gap-gutter-lg lg:pb-section-lg lg:pl-5 lg:pr-page-margin lg:pt-page-margin">
      <h1 id="page-title" tabIndex={-1} className="text-balance font-display text-display-lg-mobile focus:outline-none lg:text-display-lg">
        {title}
      </h1>
      {projects.length > 0 ? (
        <section aria-label="Videos" className="grid grid-cols-2 items-stretch gap-3 sm:grid-cols-3 sm:gap-5 xl:grid-cols-4 2xl:grid-cols-5">
          {projects.map((p) => (
            <VideoCard
              key={p.id}
              video={{ id: p.id, title: p.title, revision: p.revision, status: projectStatus(p), edited: editedLabel(p.updatedAt), step: p.hasVideoStep ? 'video' : p.hasStoryboard ? 'storyboard' : 'idea', file: p.video }}
            />
          ))}
        </section>
      ) : filter === 'all' ? (
        <EmptyLibrary />
      ) : (
        <p className="text-body-lg text-text-secondary">{empty}</p>
      )}
      {projects.some((p) => p.activeJobId) && <KeepFresh />}
      {more && (
        <Link
          href={{ pathname: '/dashboard', query: { ...(filter !== 'all' && { filter }), pages: pages + 1 } }}
          scroll={false}
          className="self-center rounded-full border border-outline-strong bg-surface-card px-gutter-lg py-3 font-label text-label-lg hover:bg-surface-muted focus-visible:outline-primary"
        >
          Show more
        </Link>
      )}
    </main>
  );
}
