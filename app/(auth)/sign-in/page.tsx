import Image from 'next/image';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { SignInForm } from '@/components/app/sign-in-form';
import { pageSession } from '@/src/auth/page';
import { safeReturnPath } from '@/src/auth/return-path';

export const metadata = { title: 'Sign in — Reelwise' };

/** From the Stitch screens "Sign in" and "Sign in error". Below lg the photo sits above the card, as in their mobile versions. */
export default async function SignInPage({ searchParams }: { searchParams: Promise<{ next?: string | string[] }> }) {
  const returnTo = safeReturnPath((await searchParams).next);
  if (await pageSession()) redirect(returnTo);
  return (
    <div className="relative flex min-h-screen justify-center bg-surface font-body text-on-surface antialiased sm:items-center lg:px-page-margin lg:py-gutter-xl">
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 bg-[url('/images/landing/paper_grain.jpg')] bg-[length:420px_420px] bg-repeat opacity-25 mix-blend-multiply"
      />
      <main className="relative z-10 flex w-full max-w-[390px] flex-col gap-gutter-md p-gutter-md phone-landscape:max-w-[640px] phone-landscape:p-gutter-sm lg:grid lg:max-w-5xl lg:grid-cols-2 lg:rounded-xl lg:border lg:border-outline lg:bg-surface-card lg:shadow-[0_24px_60px_-12px_rgba(11,11,11,0.10)]">
        <div className="relative h-[180px] shrink-0 overflow-hidden rounded-xl border border-outline bg-surface-dark shadow-[0_12px_32px_-8px_rgba(11,11,11,0.10)] short:h-24 shorter:hidden lg:order-last lg:h-auto lg:min-h-[640px] lg:rounded-lg lg:border-0 lg:shadow-none">
          <Image
            src="/images/auth/storyboard_creator.jpg"
            alt="A creator pinning sketched storyboard cards to a sunlit studio wall"
            fill
            priority
            sizes="(min-width: 1024px) 490px, 390px"
            className="object-cover object-[50%_28%] lg:object-center"
          />
        </div>
        <section
          aria-label="Sign in"
          className="flex flex-col gap-gutter-md rounded-xl border border-outline bg-surface-card p-gutter-lg shadow-[0_12px_32px_-8px_rgba(11,11,11,0.08)] phone-landscape:gap-gutter-sm phone-landscape:p-gutter-md lg:gap-gutter-xl lg:border-0 lg:p-gutter-xl lg:shadow-none"
        >
          <Link
            href="/"
            className="inline-flex min-h-[48px] items-center self-start font-display text-headline-md tracking-tight text-on-surface-card transition-opacity duration-state-change hover:opacity-80 lg:min-h-0"
          >
            Reelwise
          </Link>
          <div className="flex w-full flex-col gap-gutter-md phone-landscape:gap-gutter-sm lg:mx-auto lg:my-auto lg:max-w-md lg:gap-gutter-lg">
            <div className="flex flex-col gap-gutter-xs lg:gap-gutter-sm">
              <h1 className="text-balance font-display text-display-lg-mobile lg:text-headline-lg">Welcome back</h1>
              <p className="text-pretty text-body-md text-text-secondary phone-landscape:hidden">Sign in to make and manage your videos.</p>
            </div>
            <SignInForm returnTo={returnTo} />
            <p className="text-pretty text-center text-body-md text-text-secondary">
              Reelwise is invite-only. For an account or a new password, ask the person who invited you.
            </p>
          </div>
        </section>
      </main>
    </div>
  );
}
