import Image from 'next/image';
import Link from 'next/link';
import { Icon } from './icon';

const STEPS = [
  { icon: 'lightbulb', label: 'Idea' },
  { icon: 'view_agenda', label: 'Storyboard' },
  { icon: 'auto_awesome', label: 'Generate' },
  { icon: 'play_circle', label: 'Preview' },
  { icon: 'publish', label: 'Publish' },
];
const ACTIVE_STEP = 'Storyboard';

const SCENES = [
  { time: '0:00–0:10', type: 'Title', text: 'Near a black hole, gravity stretches space so hard that clocks actually tick slower.' },
  { time: '0:10–0:22', type: 'Big stat', text: 'Light needs 299,792 km per second to escape, yet inside the horizon it bends inward.' },
  { time: '0:22–0:36', type: 'Flow', text: 'Massive star collapses, mass concentrates, spacetime curves into a steep gravity well.' },
  { time: '0:36–0:48', type: 'Comparison', text: 'One hour near the horizon can equal years passing for an observer watching from afar.' },
  { time: '0:48–1:00', type: 'Takeaway', text: 'Time isn’t a fixed metronome—gravity sets the pace wherever you stand.' },
];

/** A static picture of the studio, built in HTML so it stays sharp. */
export function ProductPreview() {
  return (
    <section id="product-preview" aria-label="Product preview" className="flex flex-col gap-gutter-xl">
      <div className="mx-auto flex max-w-2xl flex-col items-center gap-gutter-sm text-center">
        <h2 className="text-balance font-display text-display-lg-mobile text-on-surface md:text-display-lg">
          Your reel studio, start to finish
        </h2>
        <p className="text-pretty font-body text-body-lg text-text-secondary">
          Turn a rough topic into timed motion-graphics scenes, natural voiceover, and synced captions in one clean
          workspace.
        </p>
      </div>

      <div className="rounded-xl border border-outline bg-surface-muted p-gutter-md shadow-[0_24px_60px_-12px_rgba(11,11,11,0.12)] max-sm:p-gutter-sm md:p-gutter-lg">
        <div className="flex flex-col overflow-hidden rounded-lg border border-outline bg-surface-card text-on-surface-card">
          <div className="flex flex-wrap items-center justify-between gap-gutter-md border-b border-outline bg-surface-card px-gutter-lg py-gutter-md max-sm:px-gutter-md">
            <div className="flex items-center gap-gutter-md max-sm:w-full max-sm:justify-between">
              <span className="font-display text-label-lg text-on-surface-card max-sm:hidden">Reelwise</span>
              <span className="text-outline-strong max-sm:hidden" aria-hidden="true">
                /
              </span>
              <span className="font-label text-label-md text-text-secondary">How black holes bend time</span>
              <span className="rounded-full bg-surface-chip px-2.5 py-0.5 font-mono text-mono-sm text-on-surface-chip">
                1:00
              </span>
            </div>
            <Link
              href="/sign-in"
              className="inline-flex items-center justify-center gap-gutter-sm rounded-full bg-accent px-gutter-lg py-2.5 max-sm:w-full font-label text-label-lg text-on-accent transition-transform duration-state-change ease-state-change hover:brightness-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary active:scale-95"
            >
              Generate reel
              <Icon name="arrow_forward" />
            </Link>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12">
            <aside
              aria-label="Studio steps"
              className="flex flex-col gap-gutter-xs border-b border-outline bg-surface p-gutter-lg max-sm:p-gutter-md lg:col-span-3 lg:border-b-0 lg:border-r"
            >
              <span className="mb-gutter-sm font-mono text-mono-sm text-text-secondary">Workflow</span>
              {STEPS.map(({ icon, label }) => (
                <div
                  key={label}
                  className={`flex items-center gap-gutter-sm rounded-md px-gutter-md py-2.5 ${
                    label === ACTIVE_STEP ? 'bg-primary text-on-primary' : 'text-text-secondary'
                  }`}
                >
                  <Icon name={icon} />
                  <span className="font-label text-label-lg">{label}</span>
                </div>
              ))}
            </aside>

            <div className="flex flex-col gap-gutter-sm bg-surface-card p-gutter-lg max-sm:p-gutter-md lg:col-span-5">
              {SCENES.map(({ time, type, text }, i) => (
                <div
                  key={type}
                  className={`flex flex-col gap-gutter-xs rounded-md border bg-surface p-gutter-md max-sm:p-3 ${
                    i === 0 ? 'border-primary' : 'border-outline'
                  }`}
                >
                  <div className="flex items-center justify-between gap-gutter-sm whitespace-nowrap max-sm:flex-wrap max-sm:gap-y-gutter-xs">
                    <span className="font-mono text-mono-sm text-text-secondary max-sm:tracking-normal">
                      {`Scene 0${i + 1} · ${time}`}
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 font-label text-label-md ${
                        i === 0 ? 'bg-primary/10 text-primary' : 'bg-surface-chip text-on-surface-chip'
                      }`}
                    >
                      {type}
                    </span>
                  </div>
                  <p className="font-body text-body-md text-on-surface">{text}</p>
                </div>
              ))}
            </div>

            <div className="flex flex-col items-center justify-center gap-gutter-md border-t border-outline bg-surface p-gutter-lg lg:col-span-4 lg:border-l lg:border-t-0">
              <div className="relative flex aspect-[9/16] w-full max-w-[260px] flex-col justify-between overflow-hidden rounded-xl border border-outline-strong bg-surface-dark p-gutter-md text-on-surface-dark shadow-[0_24px_60px_-12px_rgba(11,11,11,0.22)]">
                <Image
                  src="/images/landing/reel_space.jpg"
                  alt="Vertical 9:16 phone preview of black hole explainer reel"
                  fill
                  sizes="260px"
                  className="object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-surface-dark/90 via-surface-dark/20 to-surface-dark/55" />
                <div className="relative z-10 flex items-center justify-between">
                  <span className="rounded-full bg-surface-dark/70 px-2.5 py-1 font-mono text-mono-sm text-on-surface-dark">
                    0:04 / 1:00
                  </span>
                  <Icon name="volume_up" className="text-lg text-on-surface-dark" />
                </div>
                <div className="relative z-10 mb-gutter-sm flex flex-col items-center gap-gutter-sm text-center">
                  <span className="font-display text-headline-md uppercase tracking-tight text-on-surface-dark">
                    Gravity bends time
                  </span>
                  <div className="h-1 w-full overflow-hidden rounded-full bg-on-surface-dark/25">
                    <div className="h-full w-1/3 rounded-full bg-surface" />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
