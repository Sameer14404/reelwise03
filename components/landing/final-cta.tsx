import Image from 'next/image';
import { Icon } from './icon';

export function FinalCta() {
  return (
    <section
      aria-label="Get started"
      className="grid grid-cols-1 items-center gap-gutter-xl rounded-xl bg-surface-muted p-gutter-xl max-sm:p-gutter-lg text-on-surface-muted md:grid-cols-12 md:p-section-md"
    >
      <div className="flex flex-col items-start gap-gutter-lg md:col-span-6">
        <h2 className="text-balance font-display text-display-lg-mobile text-on-surface-muted md:text-display-lg">
          Ready to turn your next script into a reel?
        </h2>
        <p className="max-w-prose text-pretty font-body text-body-lg text-text-secondary">
          Start with a topic, a blog draft, or a lesson plan. Export a clean 9:16 explainer ready for your audience.
        </p>
        <a
          href="#product-preview"
          className="inline-flex items-center justify-center gap-gutter-sm rounded-full bg-primary px-gutter-xl py-3.5 font-label text-label-lg text-on-primary transition-transform duration-state-change ease-state-change hover:opacity-90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary active:scale-95"
        >
          Start creating
          <Icon name="arrow_forward" />
        </a>
      </div>
      <div className="md:col-span-6">
        <div className="relative aspect-[4/3] overflow-hidden rounded-xl border border-outline bg-surface-card shadow-[0_24px_60px_-12px_rgba(11,11,11,0.12)]">
          <Image
            src="/images/landing/cta_phone_desk.jpg"
            alt="Smartphone playing a motion-graphics explainer reel on a warm paper desk"
            fill
            sizes="(min-width: 768px) 528px, 100vw"
            className="object-cover"
          />
        </div>
      </div>
    </section>
  );
}
