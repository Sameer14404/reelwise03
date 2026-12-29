import Link from 'next/link';

export const metadata = { title: 'Page not found — Reelwise' };

/** For wrong links, and for videos that were deleted or belong to someone else: these must look the same. */
export default function NotFound() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-surface p-gutter-md font-body text-on-surface antialiased">
      <main className="w-full max-w-md rounded-xl border border-outline bg-surface-card p-gutter-xl text-center shadow-[0_24px_60px_-12px_rgba(11,11,11,0.10)]">
        <Link href="/" className="font-display text-headline-md tracking-tight text-on-surface-card focus-visible:outline-primary">
          Reelwise
        </Link>
        <h1 className="mt-gutter-xl text-balance font-display text-display-lg-mobile">We could not find this page</h1>
        <p className="mt-gutter-sm text-pretty text-body-md text-text-secondary">The link may be wrong, or the video may have been deleted.</p>
        <Link
          href="/dashboard"
          className="mt-gutter-lg flex min-h-[48px] w-full items-center justify-center rounded-full bg-primary px-gutter-lg py-3 font-label text-label-lg text-on-primary transition-[transform,opacity] duration-state-change ease-state-change hover:opacity-90 focus-visible:outline-primary active:scale-95"
        >
          Back to your videos
        </Link>
      </main>
    </div>
  );
}
