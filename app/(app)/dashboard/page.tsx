import Link from 'next/link';
import { requirePageSession } from '@/src/auth/page';

export const metadata = { title: 'Your videos — Reelwise' };

export default async function DashboardPage() {
  const { user } = await requirePageSession('/dashboard');
  return (
    <main className="max-w-[1280px] px-gutter-md py-gutter-xl sm:px-page-margin sm:py-section-md">
      <p className="text-body-lg text-text-secondary">Hello, {user.name}</p>
      <h1 className="mt-1 font-display text-display-xl-mobile sm:text-display-lg">Your videos</h1>
      <section className="mt-gutter-xl flex flex-col items-center gap-gutter-md rounded-xl border border-outline bg-surface-card px-gutter-lg py-section-md text-center">
        <h2 className="font-headline text-headline-md">No videos yet</h2>
        <p className="max-w-md text-body-md text-text-secondary">Start with an idea. Your videos will be kept here.</p>
        <Link
          href="/projects/new"
          className="rounded-full bg-primary px-gutter-xl py-3.5 font-label text-label-lg text-on-primary transition-opacity duration-state-change hover:opacity-90"
        >
          Create a video
        </Link>
      </section>
    </main>
  );
}
