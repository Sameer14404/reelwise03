import Image from 'next/image';
import Link from 'next/link';

const NAV = [
  { label: 'Create', href: '#product-preview' },
  { label: 'Templates', href: '#made-with-reelwise' },
  { label: 'Pricing', href: '#how-it-works' },
];
const navLink = 'font-label text-label-lg text-on-surface-dark transition-opacity duration-state-change hover:opacity-80';
const focusRing =
  'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-surface';

export function Hero() {
  return (
    <section
      aria-label="Hero"
      className="relative flex min-h-[600px] w-full flex-col justify-between overflow-hidden rounded-xl bg-surface-dark text-on-surface-dark"
    >
      <Image
        src="/images/landing/hero_editorial_creator.jpg"
        alt="Thoughtful South Asian creator in a sunlit plant-filled studio holding a smartphone in golden-hour light"
        fill
        priority
        sizes="(min-width: 1280px) 1216px, 100vw"
        className="pointer-events-none object-cover object-center max-sm:object-[76%_center]"
      />
      {/* Darkens the photo behind the navigation and headline so the text stays readable. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'linear-gradient(to bottom, rgba(11,11,11,0.42) 0%, rgba(11,11,11,0) 24%), radial-gradient(ellipse 48% 50% at 50% 55%, rgba(11,11,11,0.62) 0%, rgba(11,11,11,0.28) 55%, rgba(11,11,11,0) 100%)',
        }}
      />

      <header className="relative z-10 flex w-full items-center justify-between gap-gutter-lg px-gutter-xl py-gutter-lg max-sm:gap-gutter-sm max-sm:px-gutter-md max-sm:py-gutter-md">
        <a href="#top" className="font-display text-headline-md tracking-tight text-on-surface-dark">
          Reelwise
        </a>
        <nav aria-label="Primary" className="hidden items-center gap-gutter-xl md:flex">
          {NAV.map(({ label, href }) => (
            <a key={label} href={href} className={navLink}>
              {label}
            </a>
          ))}
        </nav>
        <div className="flex items-center gap-gutter-md whitespace-nowrap max-sm:gap-gutter-xs">
          <Link href="/sign-in" className={`${navLink} px-gutter-sm py-2`}>
            Log in
          </Link>
          <Link
            href="/sign-in"
            className={`inline-flex items-center justify-center rounded-full border border-on-surface-dark/20 bg-primary px-gutter-lg py-2.5 max-sm:px-5 font-label text-label-lg text-on-primary transition-transform duration-state-change ease-state-change hover:opacity-90 active:scale-95 ${focusRing}`}
          >
            Sign up
          </Link>
        </div>
      </header>

      <div className="relative z-10 mx-auto flex max-w-3xl flex-col items-center gap-gutter-md px-gutter-xl pb-24 pt-gutter-xl text-center max-sm:px-gutter-lg max-sm:pb-gutter-xl">
        <h1 className="text-balance font-display text-display-xl-mobile text-on-surface-dark md:text-display-xl">
          Turn any idea into a reel
        </h1>
        <p className="text-pretty font-body text-body-lg text-on-surface-dark/90">
          Motion graphics, AI voiceover and captions. No camera, no editing.
        </p>
        <div className="flex flex-col items-center gap-gutter-sm pt-gutter-sm">
          <a
            href="#product-preview"
            className={`inline-flex items-center justify-center gap-gutter-sm rounded-full bg-surface px-gutter-xl py-3.5 font-label text-label-lg text-on-surface transition-transform duration-state-change ease-state-change hover:bg-surface-muted active:scale-95 ${focusRing}`}
          >
            Start creating
          </a>
          <span className="font-label text-label-md text-on-surface-dark/95 drop-shadow-[0_1px_2px_rgba(11,11,11,0.85)]">
            No credit card required
          </span>
        </div>
      </div>
    </section>
  );
}
