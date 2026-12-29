import Image from 'next/image';
import { Icon } from './icon';

const REELS = [
  { image: 'reel_space', topic: 'Science', length: '1:00', title: 'How black holes bend time', alt: 'Space explainer reel thumbnail' },
  { image: 'reel_brain', topic: 'Health', length: '0:30', title: 'Why sleep resets memory', alt: 'Human brain neural pathways reel thumbnail' },
  { image: 'reel_finance', topic: 'Finance', length: '1:00', title: 'The math of compounding', alt: 'Compound interest investing reel thumbnail' },
  { image: 'reel_climate', topic: 'Science', length: '1:30', title: 'Where ocean currents turn', alt: 'Climate currents reel thumbnail' },
  { image: 'reel_coding', topic: 'Tech', length: '1:00', title: 'Inside a modern compiler', alt: 'Compiler architecture coding reel thumbnail' },
  { image: 'reel_history', topic: 'History', length: '1:30', title: 'How Roman aqueducts worked', alt: 'Roman aqueduct engineering reel thumbnail' },
  { image: 'reel_business', topic: 'Business', length: '0:30', title: 'Pricing tiers that convert', alt: 'Startup pricing tiers business reel thumbnail' },
  { image: 'reel_physics', topic: 'Tech', length: '1:00', title: 'Qubits explained visually', alt: 'Quantum computing qubits reel thumbnail' },
];

const TEMPLATES = [
  { image: 'tpl_big_stat', name: 'Big Stat' },
  { image: 'tpl_step_flow', name: 'Step Flow' },
  { image: 'tpl_comparison', name: 'Comparison' },
  { image: 'tpl_listicle', name: 'Listicle' },
];

const lift = 'group transition-transform duration-card-hover ease-card-hover hover:-translate-y-1';
const zoom = 'object-cover transition-transform duration-card-hover ease-card-hover group-hover:scale-105';
const pill = 'rounded-full border border-on-surface-dark/15 bg-surface-dark/70 px-2.5 py-1 text-on-surface-dark max-sm:px-2 max-[359px]:px-1.5';

export function ReelGallery() {
  return (
    <section id="made-with-reelwise" className="flex flex-col gap-gutter-lg">
      <h2 className="font-headline text-headline-lg text-on-surface">Made with Reelwise</h2>
      <div className="grid grid-cols-2 items-stretch gap-gutter-lg max-sm:gap-3 sm:grid-cols-4">
        {REELS.map(({ image, topic, length, title, alt }) => (
          <article
            key={image}
            className={`relative aspect-[9/16] overflow-hidden rounded-xl bg-surface-dark text-on-surface-dark shadow-[0_12px_32px_-8px_rgba(11,11,11,0.14)] ${lift}`}
          >
            <Image
              src={`/images/landing/${image}.jpg`}
              alt={alt}
              fill
              sizes="(min-width: 1280px) 286px, (min-width: 640px) 25vw, 50vw"
              className={zoom}
            />
            <div className="absolute inset-0 bg-gradient-to-t from-surface-dark/90 via-surface-dark/20 to-surface-dark/65" />
            <div className="relative z-10 flex h-full flex-col justify-between p-gutter-md max-sm:p-3 max-[359px]:p-gutter-sm">
              <div className="flex items-center justify-between gap-gutter-xs">
                <span className={`${pill} font-label text-label-md`}>{topic}</span>
                <span className={`${pill} font-mono text-mono-sm`}>{length}</span>
              </div>
              <h3 className="text-balance font-display text-title-lg leading-snug text-on-surface-dark max-sm:text-[17px]">{title}</h3>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}

export function Templates() {
  return (
    <section id="templates" className="flex flex-col gap-gutter-lg">
      <h2 className="font-headline text-headline-lg text-on-surface">Templates</h2>
      <div className="grid grid-cols-1 items-stretch gap-gutter-lg max-sm:gap-gutter-md sm:grid-cols-2 lg:grid-cols-4">
        {TEMPLATES.map(({ image, name }) => (
          <article
            key={image}
            className={`flex flex-col overflow-hidden rounded-xl border border-outline bg-surface-card text-on-surface-card shadow-[0_12px_32px_-8px_rgba(11,11,11,0.09)] ${lift}`}
          >
            <div className="relative aspect-video w-full overflow-hidden bg-surface-muted">
              <Image
                src={`/images/landing/${image}.jpg`}
                alt={`${name} motion-graphics template preview`}
                fill
                sizes="(min-width: 1280px) 286px, (min-width: 1024px) 25vw, (min-width: 640px) 50vw, 100vw"
                className={zoom}
              />
            </div>
            <div className="flex items-center justify-between p-gutter-md">
              <h3 className="font-headline text-title-lg text-on-surface-card">{name}</h3>
              <Icon name="arrow_forward" className="text-lg text-text-secondary" />
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
