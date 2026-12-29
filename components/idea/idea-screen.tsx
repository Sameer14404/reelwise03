'use client';

import { ArrowRight, CircleAlert, CircleCheck, LoaderCircle, Minus, Plus, Sparkles } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, useSyncExternalStore, useTransition, type ReactNode } from 'react';
import { Modal } from '@/components/app/modal';
import { ProjectHeader } from '@/components/app/project-header';
import type { NamedVideo } from '@/components/app/video-dialogs';
import { LIMITS, shorten, VOICES, type DraftContent, type DraftView, type Idea, type TextField } from '@/src/contracts/draft';
import { TARGET_SECONDS } from '@/src/contracts/length';
import { Brainstorm, useBrainstorm } from './brainstorm';
import { draftSaver, FIELDS, type DraftSaver, type SaveState } from './draft-saver';
import { Narrator } from './narrator';

const EXAMPLES = ['How do vaccines work?', 'Why is the sea salty?', 'What is inflation?'];
const WIDE = '(min-width: 1280px)';

const field =
  'w-full rounded-lg border border-[#8A857B] bg-surface px-3.5 text-base placeholder:text-text-secondary focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary aria-[invalid=true]:border-red-700 sm:px-4';
const fieldLabel = 'font-label text-[15px] font-semibold';
const small = 'min-h-[44px] rounded-full border border-outline-strong bg-surface-card px-4 text-label-lg transition-colors duration-state-change hover:bg-surface-muted focus-visible:outline-primary';

/** From the Stitch screens "Idea", "Idea blank", "Idea brainstorm" and "Idea (Mobile)". */
export function IdeaScreen({ project, draft }: { project: NamedVideo; draft: DraftView }) {
  const router = useRouter();
  const [saver] = useState(() => draftSaver(project.id, draft));
  const { content, save, title, other } = useSyncExternalStore(saver.subscribe, saver.read, saver.read);
  useEffect(() => saver.refresh(draft), [saver, draft]);
  // Saving can name the video. The page shows the name it was loaded with, so load it again when that is out of date.
  const shownTitle = useRef(project.title);
  useEffect(() => void (shownTitle.current = project.title), [project.title]);
  useEffect(() => {
    if (title !== undefined && title !== shownTitle.current) router.refresh();
  }, [title, router]);

  const chat = useBrainstorm(project.id, content);
  const [brainstorming, setBrainstorming] = useState(false);
  const wide = useSyncExternalStore(watchWide, () => window.matchMedia(WIDE).matches, () => true);
  const [notesOpen, setNotesOpen] = useState(content.notes !== '');
  const [replaced, setReplaced] = useState<string>();
  const [opening, startOpening] = useTransition();
  const [checking, setChecking] = useState(false);
  const topic = useRef<HTMLTextAreaElement>(null);
  const brainstormButton = useRef<HTMLButtonElement>(null);

  const side = brainstorming && wide;
  const blank = !content.topic.trim();
  const blocked = blank || save.kind === 'invalid' || save.kind === 'conflict';

  function type(change: Partial<DraftContent>) {
    if (change.topic !== undefined) setReplaced(undefined);
    saver.edit(change);
  }

  function setTopic(text: string, name: string) {
    const before = saver.read().content.topic;
    saver.useIdea(text, name);
    // Undo goes back to what the user wrote, however many ideas they try after that.
    setReplaced((own) => own ?? (before.trim() && before !== text ? before : undefined));
    topic.current?.focus();
  }

  function use(idea: Idea) {
    if (!wide) setBrainstorming(false);
    setTopic(idea.topic, idea.title);
  }

  function closeBrainstorm() {
    setBrainstorming(false);
    brainstormButton.current?.focus();
  }

  async function createStoryboard() {
    setChecking(true);
    const saved = await saver.flush();
    setChecking(false);
    if (saved) startOpening(() => router.push(`/projects/${project.id}/storyboard`));
  }

  const panel = <Brainstorm chat={chat} onUse={use} onClose={closeBrainstorm} />;

  return (
    <main className={`max-w-none px-4 pb-28 pt-4 sm:pb-16 lg:pl-5 lg:pr-page-margin lg:pt-6 ${side ? 'xl:pr-[396px]' : ''}`}>
      <div className={`mx-auto flex flex-col gap-5 lg:gap-6 ${side ? '' : 'max-w-4xl'}`}>
        <ProjectHeader project={project} step="idea">
          <SaveStatus save={save} />
        </ProjectHeader>
        <SaveProblem save={save} content={content} saver={saver} />
        {other && save.kind !== 'conflict' && <OtherVersion saver={saver} />}

        <h1 className={`text-balance font-display text-display-lg-mobile ${side ? 'lg:text-headline-lg' : 'lg:text-display-lg'}`}>What is your video about?</h1>

        <Card className="gap-4 sm:gap-5">
          <div className="flex flex-col gap-2">
            <label htmlFor="topic" className={fieldLabel}>
              Your topic
            </label>
            <textarea
              id="topic"
              ref={topic}
              rows={4}
              value={content.topic}
              onChange={(event) => type({ topic: event.target.value })}
              aria-invalid={content.topic.length > LIMITS.topic}
              aria-describedby="topic-count"
              placeholder="For example: Why do we see lightning before thunder?"
              className={`${field} min-h-[104px] py-3 leading-relaxed`}
            />
            {content.topic === '' && (
              <div role="group" aria-label="Example topics" className="flex flex-wrap gap-2 pt-1">
                {EXAMPLES.map((example) => (
                  <button
                    key={example}
                    type="button"
                    onClick={() => setTopic(example, example)}
                    className="min-h-[44px] rounded-full border border-outline bg-surface-chip px-4 text-[14px] transition-colors duration-state-change hover:bg-outline focus-visible:outline-primary"
                  >
                    {example}
                  </button>
                ))}
              </div>
            )}
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 pt-1">
              <div className="flex items-center gap-3">
                <Count field="topic" text={content.topic} />
                {replaced !== undefined && (
                  <button
                    type="button"
                    onClick={() => {
                      type({ topic: replaced });
                      topic.current?.focus();
                    }}
                    className="min-h-[44px] rounded px-1 text-label-lg underline underline-offset-4 focus-visible:outline-primary"
                  >
                    Undo
                  </button>
                )}
              </div>
              <button
                ref={brainstormButton}
                type="button"
                onClick={() => setBrainstorming(!brainstorming)}
                aria-expanded={brainstorming}
                className={`inline-flex min-h-[44px] items-center gap-2 rounded-full border px-3.5 text-[14px] transition-colors duration-state-change hover:bg-surface-muted focus-visible:outline-primary sm:px-4 sm:text-[15px] ${
                  brainstorming ? 'border-primary bg-surface-muted' : 'border-outline-strong bg-surface-card'
                }`}
              >
                <Sparkles size={18} aria-hidden="true" />
                Brainstorm with AI
              </button>
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <label htmlFor="audience" className={fieldLabel}>
              Who is it for? (optional)
            </label>
            <input
              id="audience"
              value={content.audience}
              onChange={(event) => type({ audience: event.target.value })}
              aria-invalid={content.audience.length > LIMITS.audience}
              aria-describedby="audience-count"
              placeholder="For example: High school students or beginners"
              className={`${field} min-h-[48px]`}
            />
            {/* Not in the design, so it only appears when the limit is near. */}
            {content.audience.length > LIMITS.audience * 0.8 && <Count field="audience" text={content.audience} />}
          </div>

          <div className="border-t border-outline pt-1">
            <button
              type="button"
              onClick={() => setNotesOpen(!notesOpen)}
              aria-expanded={notesOpen}
              aria-controls="notes-area"
              className={`flex min-h-[48px] w-full flex-col justify-center gap-x-2 gap-y-0.5 rounded-lg py-2 text-left transition-colors duration-state-change focus-visible:outline-primary ${
                side ? '' : 'sm:flex-row sm:items-center sm:justify-between'
              }`}
            >
              <span className={`flex items-center gap-2 ${fieldLabel}`}>
                {notesOpen ? <Minus size={18} aria-hidden="true" /> : <Plus size={18} aria-hidden="true" />}
                {notesOpen || content.notes ? 'Notes (optional)' : 'Add notes (optional)'}
              </span>
              <span className={`pl-[26px] text-[14px] text-text-secondary ${side ? '' : 'sm:pl-0'}`}>
                {!notesOpen && content.notes
                  ? `${content.notes.length.toLocaleString('en')} character${content.notes.length === 1 ? '' : 's'} added`
                  : 'Paste facts or a script you want us to use'}
              </span>
            </button>
            <div id="notes-area" hidden={!notesOpen} className="pt-1">
              <textarea
                aria-label="Notes"
                rows={6}
                value={content.notes}
                onChange={(event) => type({ notes: event.target.value })}
                aria-invalid={content.notes.length > LIMITS.notes}
                aria-describedby="notes-count"
                className={`${field} min-h-[104px] py-3 leading-relaxed`}
              />
              <Count field="notes" text={content.notes} />
            </div>
            {!notesOpen && <TooLong field="notes" text={content.notes} />}
          </div>
        </Card>

        <div className={`grid gap-5 lg:gap-6 ${side ? '' : 'md:grid-cols-2'}`}>
          <Card className="justify-between gap-3 sm:gap-4">
            <div className="flex flex-col gap-3">
              <h2 className="font-headline text-title-lg">Video length</h2>
              <fieldset className="grid min-w-0 grid-cols-3 gap-2 sm:gap-2.5">
                <legend className="sr-only">Video length</legend>
                {TARGET_SECONDS.map((seconds) => (
                  <label
                    key={seconds}
                    className="relative flex min-h-[48px] cursor-pointer items-center justify-center rounded-full border border-[#8A857B] bg-surface text-[15px] transition-colors duration-state-change hover:bg-surface-muted has-[:checked]:border-primary has-[:checked]:bg-primary has-[:checked]:text-on-primary has-[:focus-visible]:outline has-[:focus-visible]:outline-[3px] has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-primary"
                  >
                    <input
                      type="radio"
                      name="length"
                      value={seconds}
                      checked={content.targetSeconds === seconds}
                      onChange={() => type({ targetSeconds: seconds })}
                      className="sr-only"
                    />
                    {seconds} sec
                  </label>
                ))}
              </fieldset>
            </div>
            <p className="text-[14px] text-text-secondary">The final video may be a few seconds shorter or longer.</p>
          </Card>
          <Card className="gap-3">
            <h2 className="font-headline text-title-lg">Narrator</h2>
            <Narrator value={content.voicePreset} onChange={(voicePreset) => type({ voicePreset })} />
          </Card>
        </div>

        <div className="flex items-center justify-center gap-4 sm:justify-end sm:pt-2">
          <p id="next-hint" className="text-center text-[14px] text-text-secondary">
            {save.kind === 'invalid' ? save.message : save.kind === 'conflict' ? 'Choose a version to continue' : blank ? 'Add a topic to continue' : 'You review everything before the video is made.'}
          </p>
          <div className="max-sm:fixed max-sm:inset-x-0 max-sm:bottom-0 max-sm:z-10 max-sm:border-t max-sm:border-outline max-sm:bg-surface max-sm:px-4 max-sm:pb-[max(12px,env(safe-area-inset-bottom))] max-sm:pt-3">
            <button
              type="button"
              onClick={createStoryboard}
              disabled={blocked || checking || opening}
              aria-describedby="next-hint"
              className="inline-flex min-h-[48px] items-center justify-center gap-2 whitespace-nowrap rounded-full border border-primary bg-primary px-gutter-lg text-[15px] text-on-primary transition-transform duration-state-change ease-state-change hover:opacity-90 focus-visible:outline-primary active:scale-95 disabled:cursor-not-allowed disabled:border-outline-strong disabled:bg-surface-muted disabled:text-text-secondary disabled:opacity-100 disabled:active:scale-100 max-sm:w-full"
            >
              Create storyboard
              <ArrowRight size={18} aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>

      {side && (
        <aside
          aria-label="Brainstorm with AI"
          onKeyDown={(event) => event.key === 'Escape' && closeBrainstorm()}
          className="fixed bottom-4 right-4 top-4 z-20 w-[360px] overflow-hidden rounded-xl border border-outline bg-surface-card shadow-[0_16px_40px_-10px_rgba(11,11,11,0.16)]"
        >
          {panel}
        </aside>
      )}
      {brainstorming && !wide && (
        <Modal
          label="Brainstorm with AI"
          onClose={() => setBrainstorming(false)}
          className="m-0 ml-auto h-dvh max-h-none w-full max-w-none bg-surface-card text-on-surface-card backdrop:bg-surface-dark/55 sm:w-[400px]"
        >
          {panel}
        </Modal>
      )}
    </main>
  );
}

function watchWide(listener: () => void) {
  const query = window.matchMedia(WIDE);
  query.addEventListener('change', listener);
  return () => query.removeEventListener('change', listener);
}

const Card = ({ className, children }: { className: string; children: ReactNode }) => (
  <section
    className={`flex min-w-0 flex-col rounded-xl border border-outline bg-surface-card p-4 text-on-surface-card shadow-[0_12px_32px_-8px_rgba(11,11,11,0.08)] sm:p-6 ${className}`}
  >
    {children}
  </section>
);

const Count = ({ field, text }: { field: TextField; text: string }) => (
  <div id={`${field}-count`} className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
    <span className={`font-mono text-[14px] tabular-nums ${text.length > LIMITS[field] ? 'text-red-700' : 'text-text-secondary'}`}>
      {text.length.toLocaleString('en')} / {LIMITS[field].toLocaleString('en')}
    </span>
    <TooLong field={field} text={text} />
  </div>
);

/** Beside the box it is about, so it can be seen on a phone too. */
const TooLong = ({ field, text }: { field: TextField; text: string }) => (
  <p role="alert" className="text-[14px] text-red-700 empty:hidden">
    {shorten(field, text)}
  </p>
);

function SaveStatus({ save }: { save: SaveState }) {
  const [Icon, text] =
    save.kind === 'saved' ? ([CircleCheck, 'Saved'] as const) : save.kind === 'saving' ? ([LoaderCircle, 'Saving…'] as const) : ([CircleAlert, 'Not saved'] as const);
  const bad = save.kind !== 'saved' && save.kind !== 'saving';
  return (
    <p className={`flex items-center gap-1.5 text-[14px] ${bad ? 'text-red-700' : 'text-text-secondary'}`}>
      <Icon size={16} aria-hidden="true" className={bad ? '' : `text-on-surface ${save.kind === 'saving' ? 'motion-safe:animate-spin' : ''}`} />
      {text}
    </p>
  );
}

const NAMES: Record<keyof DraftContent, string> = {
  topic: 'Topic', audience: 'Who is it for?', notes: 'Notes', targetSeconds: 'Video length', voicePreset: 'Narrator',
};
function shown(name: keyof DraftContent, content: DraftContent): string {
  if (name === 'targetSeconds') return `${content.targetSeconds} seconds`;
  if (name === 'voicePreset') return VOICES.find((v) => v.preset === content.voicePreset)!.label;
  return content[name];
}

const box = 'flex flex-col gap-3 rounded-lg border bg-surface-card px-4 py-3 text-body-md';

/** Says why something is not saved, and what to do about it. Text that is too long is explained next to its box instead. */
function SaveProblem({ save, content, saver }: { save: SaveState; content: DraftContent; saver: DraftSaver }) {
  if (save.kind === 'conflict') return <Conflict theirs={save.theirs} mine={content} saver={saver} />;
  const failed = save.kind === 'failed' ? save : null;
  const message =
    failed?.code === 'UNAUTHENTICATED'
      ? 'You have been signed out. Sign in again in a new tab, then come back and try again.'
      : failed?.code === 'NOT_FOUND'
        ? 'This video was deleted, so changes can no longer be saved.'
        : failed && `Your last change is not saved. ${failed.message}`;
  return (
    <div role="alert" className="empty:hidden">
      {failed && (
        <div className={`${box} border-red-700 sm:flex-row sm:items-center sm:justify-between`}>
          <p>{message}</p>
          {failed.code !== 'NOT_FOUND' && (
            <div className="flex shrink-0 flex-wrap gap-2">
              {failed.code === 'UNAUTHENTICATED' && (
                <a href="/sign-in" target="_blank" className={`${small} inline-flex items-center`}>
                  Sign in
                </a>
              )}
              <button type="button" onClick={() => void saver.flush()} className={small}>
                Try again
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/** Shows both versions of everything that differs, so the choice is not a guess. */
function Conflict({ theirs, mine, saver }: { theirs: DraftContent; mine: DraftContent; saver: DraftSaver }) {
  const version = (label: string, text: string) => (
    <div className="min-w-0 rounded-md border border-outline bg-surface px-3 py-2">
      <dt className="text-[13px] text-text-secondary">{label}</dt>
      {/* Can be reached with Tab, so long notes can be scrolled with the keyboard. */}
      <dd tabIndex={0} aria-label={label} className="mt-0.5 max-h-40 overflow-y-auto whitespace-pre-wrap break-words focus-visible:outline-primary">
        {text.trim() ? text : <span className="text-text-secondary">Empty</span>}
      </dd>
    </div>
  );
  return (
    <section aria-label="Choose a version" className={`${box} border-red-700`}>
      <p role="alert">This video was changed in another tab. Which version do you want to keep?</p>
      {FIELDS.filter((name) => mine[name] !== theirs[name]).map((name) => (
        <div key={name} className="flex flex-col gap-1.5">
          <h2 className="font-label text-[15px] font-semibold">{NAMES[name]}</h2>
          <dl className="grid gap-2 sm:grid-cols-2">
            {version('This tab', shown(name, mine))}
            {version('Other tab', shown(name, theirs))}
          </dl>
        </div>
      ))}
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => saver.resolve('mine')} className={small}>
          Keep this tab
        </button>
        <button type="button" onClick={() => saver.resolve('theirs')} className={small}>
          Keep the other tab
        </button>
      </div>
    </section>
  );
}

/** After choosing, the other version is one click away, until it is dismissed or the page is reloaded. */
function OtherVersion({ saver }: { saver: DraftSaver }) {
  return (
    <div role="status" className={`${box} border-outline-strong sm:flex-row sm:items-center sm:justify-between`}>
      <p>The version you did not keep is still here if you need it.</p>
      <div className="flex shrink-0 flex-wrap gap-2">
        <button type="button" onClick={() => saver.swap()} className={small}>
          Switch versions
        </button>
        <button type="button" onClick={() => saver.forgetOther()} className={small}>
          Dismiss
        </button>
      </div>
    </div>
  );
}
