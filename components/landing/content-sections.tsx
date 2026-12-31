import Image from 'next/image';
import { Icon } from './icon';

const FEATURES = [
  { icon: 'edit_note', title: 'AI script and storyboard', text: 'Turns a topic into scenes in seconds.' },
  { icon: 'bar_chart', title: 'Motion-graphics scenes', text: 'Stats, flows, comparisons and lists, no stock footage.' },
  { icon: 'graphic_eq', title: 'Natural AI voiceover', text: 'Male and female voices, timed to every word.' },
  { icon: 'subtitles', title: 'Word-synced captions', text: 'Bold captions that land on the spoken word.' },
  { icon: 'timer', title: '30, 60 or 90 seconds', text: 'Scripts written to fit your length.' },
  { icon: 'download', title: 'Instagram-ready export', text: '1080x1920 MP4, ready to post.' },
];

const HOW_IT_WORKS = [
  { title: 'Type a topic', text: 'Enter a one-line idea or paste an existing script, then pick a 30s, 60s, or 90s runtime.' },
  { title: 'Review the storyboard', text: 'Tweak any scene’s diagram, stat callout, voiceover pacing, or kinetic caption word before rendering.' },
  { title: 'Export for Instagram', text: 'Download a crisp 9:16 vertical MP4 with burned-in animated captions, ready to publish immediately.' },
];

/** Made-up quotes from the design, labelled "Sample". Replace with real ones before launch. */
const TESTIMONIALS = [
  { image: 'avatar_educator', name: 'Nadia Okafor', role: 'Educator', quote: 'I paste my lecture outline and get a clean visual recap my students can rewatch before exams.' },
  { image: 'avatar_founder', name: 'Tomas Lindqvist', role: 'Founder', quote: 'Turning product release notes into a 60-second vertical walkthrough takes minutes instead of an afternoon.' },
  { image: 'avatar_creator', name: 'Hana Takahashi', role: 'Creator', quote: 'The motion diagrams and synced captions look sharp on mobile without ever stepping in front of a camera.' },
];

const heading = 'font-headline text-headline-lg text-on-surface';
const paperCard =
  'flex h-full flex-col rounded-xl border border-outline bg-surface-card p-gutter-xl max-sm:p-gutter-lg text-on-surface-card shadow-[0_12px_32px_-8px_rgba(11,11,11,0.09)]';

export function Features() {
  return (
    <section id="features" aria-label="Features" className="flex flex-col gap-gutter-lg">
      <h2 className={heading}>Everything you need to explain on autopilot</h2>
      <div className="grid grid-cols-1 items-stretch gap-gutter-lg max-sm:gap-gutter-md sm:grid-cols-2 lg:grid-cols-3">
        {FEATURES.map(({ icon, title, text }) => (
          <article key={icon} className={`${paperCard} gap-gutter-md`}>
            <Icon name={icon} className="text-2xl text-on-surface-card" />
            <div className="flex flex-col gap-gutter-xs">
              <h3 className="font-headline text-title-lg text-on-surface-card">{title}</h3>
              <p className="font-body text-body-md text-text-secondary">{text}</p>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}

export function Benefits() {
  return (
    <section
      aria-label="Product overview"
      className="grid grid-cols-1 items-center gap-gutter-xl max-sm:p-gutter-lg rounded-xl bg-surface-muted p-gutter-xl max-sm:p-gutter-lg text-on-surface-muted md:grid-cols-12 md:p-section-md"
    >
      <h2 className="text-balance font-display text-display-lg-mobile text-on-surface-muted md:col-span-6 md:text-display-lg">
        From prompt to post-ready reel
      </h2>
      <div className="flex max-w-prose flex-col gap-gutter-md text-pretty font-body text-body-lg md:col-span-6">
        <p>
          Give Reelwise a rough topic, lecture note, or product script. It structures the narrative into punchy 30 to 90
          second beats, pairs each scene with crisp motion graphics, and renders natural AI voiceover with
          frame-accurate captions.
        </p>
        <p className="text-text-secondary">
          Built for educators, founders, and creators who want clear visual explainers without setting up a camera,
          lighting rig, or timeline editor.
        </p>
      </div>
    </section>
  );
}

export function HowItWorks() {
  return (
    <section id="how-it-works" className="flex flex-col gap-gutter-lg">
      <h2 className={heading}>How it works</h2>
      <div className="grid grid-cols-1 items-stretch gap-gutter-lg max-sm:gap-gutter-md md:grid-cols-3">
        {HOW_IT_WORKS.map(({ title, text }, i) => (
          <article
            key={title}
            className="flex h-full flex-col justify-between gap-gutter-xl max-sm:p-gutter-lg rounded-xl bg-surface-dark p-gutter-xl max-sm:p-gutter-lg text-on-surface-dark"
          >
            <header className="flex flex-col gap-gutter-sm">
              <span className="font-mono text-mono-sm text-text-muted-dark">{`Step 0${i + 1}`}</span>
              <h3 className="font-headline text-headline-md text-on-surface-dark">{title}</h3>
            </header>
            <p className="text-pretty font-body text-body-md text-text-muted-dark">{text}</p>
          </article>
        ))}
      </div>
    </section>
  );
}

export function Testimonials() {
  return (
    <section aria-label="Creator notes" className="flex flex-col gap-gutter-lg">
      <h2 className={heading}>Built for explainers</h2>
      <div className="grid grid-cols-1 items-stretch gap-gutter-lg max-sm:gap-gutter-md md:grid-cols-3">
        {TESTIMONIALS.map(({ image, name, role, quote }) => (
          <article key={image} className={`${paperCard} justify-between gap-gutter-lg`}>
            <div className="flex flex-col gap-gutter-md">
              <span className="self-start rounded-full bg-surface-chip px-2.5 py-1 font-mono text-mono-sm text-text-secondary">
                Sample
              </span>
              <p className="text-pretty font-body text-body-lg text-on-surface-card">{`“${quote}”`}</p>
            </div>
            <div className="flex items-center gap-gutter-md border-t border-outline pt-gutter-sm">
              <Image
                src={`/images/landing/${image}.jpg`}
                alt={`Portrait of ${name}`}
                width={44}
                height={44}
                className="h-11 w-11 rounded-full object-cover"
              />
              <div className="flex flex-col">
                <span className="font-label text-label-lg text-on-surface-card">{name}</span>
                <span className="font-label text-label-md text-text-secondary">{role}</span>
              </div>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
