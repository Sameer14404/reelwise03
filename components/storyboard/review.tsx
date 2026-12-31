'use client';

import { ArrowRight, CircleCheck, Play, SearchCheck, Sparkles, TriangleAlert, X } from 'lucide-react';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, useSyncExternalStore, useTransition } from 'react';
import { Handle, Modal, sheet } from '@/components/app/modal';
import { ProjectHeader } from '@/components/app/project-header';
import { send } from '@/components/app/request';
import { messageBox, SaveFailed, SaveStatus, smallButton } from '@/components/app/save-status';
import { SidePanel, useWide } from '@/components/app/side-panel';
import type { NamedVideo } from '@/components/app/video-dialogs';
import { VOICES } from '@/src/contracts/draft';
import type { Scene } from '@/src/contracts/plan';
import type { Step } from '@/src/contracts/project';
import { describeVisual, narrationProblem, sceneSeconds, totalSeconds, type Finding, type StoryboardView } from '@/src/contracts/storyboard';
import { ChangesPanel, type Turn } from './changes-panel';
import { storyboardSaver } from './storyboard-saver';

// Only in the browser: the video code measures and loads its own font.
const ScenePreview = dynamic(() => import('./scene-preview'), { ssr: false });
const ScenePlayer = dynamic(() => import('./scene-player'), { ssr: false });

type Props = { project: NamedVideo; open: Step[]; board: StoryboardView; rewriteProblem?: string; rewriting: boolean; onRewrite: () => void };

/** From the Stitch screens "Storyboard", "Storyboard changes" and "Storyboard (Mobile)". */
export function Review({ project, open, board: loaded, rewriteProblem, rewriting, onRewrite }: Props) {
  const router = useRouter();
  const [saver] = useState(() => storyboardSaver(project.id, loaded));
  const { board, text, save } = useSyncExternalStore(saver.subscribe, saver.read, saver.read);
  useEffect(() => saver.adopt(loaded), [saver, loaded]);

  const wide = useWide();
  const [panel, setPanel] = useState(false);
  const [sceneId, setSceneId] = useState<string>();
  const [request, setRequest] = useState('');
  const [turns, setTurns] = useState<Turn[]>([]);
  const [asking, setAsking] = useState<string>();
  const [busy, setBusy] = useState<'deciding' | 'approving' | 'checking'>();
  const [error, setError] = useState<string>();
  const [approveProblem, setApproveProblem] = useState<string>();
  const [reading, setReading] = useState(false);
  const [playing, setPlaying] = useState<number>();
  const [factsProblem, setFactsProblem] = useState<string>();
  const [opening, startOpening] = useTransition();
  const input = useRef<HTMLInputElement>(null);
  const panelOpener = useRef<HTMLElement | null>(null);

  const { scenes } = board.plan;
  const side = panel && wide;
  // While the AI works on it, or a decision is stored, typing would be about an old version.
  const locked = asking !== undefined || busy !== undefined || rewriting;
  const narrations = scenes.map((s) => text[s.id] ?? '');
  const seconds = totalSeconds(narrations);
  const far = Math.abs(seconds - board.targetSeconds) > board.targetSeconds * 0.15;
  const unfinished = narrations.findIndex((n) => narrationProblem(n) !== null);
  const approved = board.approved && save.kind === 'saved';
  const chosen = scenes.findIndex((s) => s.id === sceneId);
  const facts = `${scenes.length} scenes · about ${seconds} seconds · ${board.voicePreset === 'female' ? 'Female' : 'Male'} narrator`;

  /** Stores what was typed, then sends something about exactly that version. */
  async function act<T>(method: 'POST' | 'PATCH', path: string, body: object, boardOf: (data: T) => StoryboardView): Promise<{ data: T } | { error: string }> {
    const changedElsewhere = { error: 'This storyboard was changed in another tab. You now see the latest version. Check it and try again.' };
    const settled = await saver.settle();
    if (settled === 'unsaved') return { error: 'Your last edit is not saved yet. Check the message at the top of the page first.' };
    if (settled === 'changed') return changedElsewhere;
    const result = await send<T>(method, `/api/projects/${project.id}/storyboard/${path}`, { expectedRevision: saver.read().board.revision, ...body }, {}, { background: true });
    if ('data' in result) {
      saver.adopt(boardOf(result.data));
      return result;
    }
    const current = result.code === 'REVISION_CONFLICT' ? (result.details?.current as StoryboardView | undefined) : undefined;
    if (current) {
      saver.adopt(current);
      return changedElsewhere;
    }
    return { error: result.code === 'UNAUTHENTICATED' ? 'You have been signed out. Sign in again to continue.' : result.error };
  }

  async function ask(typed = request, about = chosen >= 0 ? sceneId : undefined) {
    const instruction = typed.trim();
    if (!instruction || locked) return;
    if (unfinished >= 0) return setError(`Finish the narration of scene ${unfinished + 1} first.`);
    setAsking(instruction);
    if (typed === request) setRequest('');
    setError(undefined);
    let asked = 0;
    const before = saver.read().board.pending;
    const result = await act<{ board: StoryboardView; summary: string }>('POST', 'changes', { instruction, sceneId: about }, (d) => {
      asked = saver.read().board.revision;
      return d.board;
    });
    setAsking(undefined);
    if ('error' in result) {
      // Hand the request back, so it can be sent again, unless something new was typed.
      setRequest((now) => now || instruction);
      return setError(result.error);
    }
    const { pending } = result.data.board;
    if (!pending || result.data.board.revision === asked) return setTurns((t) => [...t, { instruction, summary: result.data.summary, outcome: null }]);
    // Asking for the next change keeps the one before it.
    if (before) setTurns((t) => [...t, { ...before, outcome: 'Kept' }]);
    const first = pending.sceneIds[0];
    if (first) document.getElementById(`scene-${first}`)?.scrollIntoView({ block: 'nearest' });
  }

  async function decide(keep: boolean) {
    const { pending } = board;
    if (!pending || locked) return;
    setBusy('deciding');
    setError(undefined);
    const result = await act<StoryboardView>('PATCH', 'changes', { keep }, (d) => d);
    setBusy(undefined);
    if ('error' in result) return setError(result.error);
    setTurns((t) => [...t, { instruction: pending.instruction, summary: pending.summary, outcome: keep ? 'Kept' : 'Undone' }]);
    input.current?.focus();
  }

  async function checkFacts() {
    if (unfinished >= 0) return setFactsProblem(`Finish the narration of scene ${unfinished + 1} first.`);
    setBusy('checking');
    setFactsProblem(undefined);
    const result = await act<StoryboardView>('POST', 'facts', {}, (d) => d);
    setBusy(undefined);
    if ('error' in result) return setFactsProblem(result.error);
    const first = result.data.facts?.findings[0]?.sceneId;
    if (first) document.getElementById(`scene-${first}`)?.scrollIntoView({ block: 'nearest' });
  }

  function correct({ sceneId: id, claim, problem, fix }: Finding) {
    openPanel(id);
    void ask(`Correct this: “${claim}” ${problem} Say instead: ${fix}`, id);
  }

  async function approve() {
    if (!approved) {
      if (unfinished >= 0) {
        const box = document.getElementById(`narration-${scenes[unfinished]!.id}`);
        box?.scrollIntoView({ block: 'center' });
        return box?.focus({ preventScroll: true });
      }
      setBusy('approving');
      setApproveProblem(undefined);
      const result = await act<StoryboardView>('POST', 'approve', {}, (d) => d);
      if ('error' in result) return setBusy(undefined), setApproveProblem(result.error);
      // If this fails, the Video page offers to start it, so opening that page is right either way.
      await send('POST', `/api/projects/${project.id}/video`, {}, {}, { background: true });
      setBusy(undefined);
    }
    startOpening(() => router.push(`/projects/${project.id}/video`));
  }

  function openPanel(id?: string) {
    if (!panel) panelOpener.current = document.activeElement as HTMLElement | null;
    setSceneId(id);
    setPanel(true);
    input.current?.focus();
  }
  function closePanel() {
    setPanel(false);
    panelOpener.current?.focus();
  }

  return (
    <main className={`max-w-none px-4 pt-4 sm:pb-4 lg:pl-5 lg:pr-page-margin lg:pt-6 ${side ? 'xl:pr-[396px]' : ''}`}>
      <div className={`mx-auto flex flex-col gap-5 lg:gap-6 ${side ? '' : 'max-w-4xl'}`}>
        <ProjectHeader project={project} step="storyboard" open={open}>
          <SaveStatus kind={save.kind} />
        </ProjectHeader>
        <SaveFailed failed={save.kind === 'failed' ? save : null} onRetry={() => void saver.flush()} />
        {save.kind === 'conflict' && (
          <section aria-label="Choose a version" className={`${messageBox} border-red-700`}>
            <p role="alert">This storyboard was changed in another tab. Which version do you want to keep?</p>
            {scenes.map((scene, i) =>
              save.theirs[scene.id] === undefined ? null : (
                <div key={scene.id} className="flex flex-col gap-1.5">
                  <h2 className="text-label-lg">Scene {i + 1}</h2>
                  <dl className="grid gap-2 sm:grid-cols-2">
                    <Version label="This tab" text={text[scene.id]!} />
                    <Version label="Other tab" text={save.theirs[scene.id]!} />
                  </dl>
                </div>
              ),
            )}
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => saver.resolve('mine')} className={smallButton}>
                Keep this tab
              </button>
              <button type="button" onClick={() => saver.resolve('theirs')} className={smallButton}>
                Keep the other tab
              </button>
            </div>
          </section>
        )}
        {(board.outdated || rewriteProblem) && (
          <section aria-label="Your idea changed" className={`${messageBox} border-outline-strong sm:flex-row sm:items-center sm:justify-between`}>
            <div>
              <p>
                {board.outdated
                  ? 'You changed your idea after this storyboard was written. Writing it again replaces this storyboard, including your edits.'
                  : 'This is your earlier storyboard. Nothing was replaced.'}
              </p>
              <p role="alert" className="text-red-700 empty:hidden">
                {rewriteProblem}
              </p>
            </div>
            <button type="button" onClick={onRewrite} disabled={locked} className={`${smallButton} shrink-0`}>
              Write it again
            </button>
          </section>
        )}

        <div className={`flex flex-wrap items-end justify-between gap-3 sm:gap-4 ${side ? 'xl:flex-col xl:items-start' : ''}`}>
          <div className="flex flex-col gap-1.5">
            <h1 className={`text-balance font-display text-display-lg-mobile ${side ? 'lg:text-headline-lg' : 'lg:text-display-lg'}`}>Review your storyboard</h1>
            <p title={VOICES.find((v) => v.preset === board.voicePreset)!.label} className="text-body-md text-text-secondary">
              {facts}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
            <button type="button" onClick={() => setReading(true)} className={`${smallButton} font-normal`}>
              Read full script
            </button>
            <button
              type="button"
              onClick={() => void checkFacts()}
              disabled={locked || save.kind === 'conflict'}
              className={`${smallButton} inline-flex items-center gap-2 font-normal`}
            >
              <SearchCheck size={18} aria-hidden="true" />
              {busy === 'checking' ? 'Checking facts…' : 'Check facts'}
            </button>
            <button
              type="button"
              onClick={() => (panel ? closePanel() : openPanel())}
              aria-expanded={panel}
              className={`${smallButton} inline-flex items-center gap-2 font-normal ${panel ? '!border-primary !bg-surface-muted' : ''}`}
            >
              <Sparkles size={18} aria-hidden="true" />
              Ask for changes
            </button>
          </div>
        </div>

        <div className="text-[14px]">
          <p role="status" className="text-text-secondary">
            {factsMessage(board.facts, busy === 'checking')}
          </p>
          <p role="alert" className="text-red-700 empty:hidden">
            {factsProblem}
          </p>
        </div>

        <ol className="flex flex-col gap-4">
          {scenes.map((scene, i) => (
            <SceneCard
              key={scene.id}
              scene={scene}
              number={i + 1}
              text={narrations[i]!}
              onType={(narration) => saver.edit(scene.id, narration)}
              locked={locked}
              changed={board.pending?.sceneIds.includes(scene.id) ?? false}
              onChange={() => openPanel(scene.id)}
              onPlay={() => setPlaying(i)}
              findings={board.facts?.findings.filter((f) => f.sceneId === scene.id) ?? []}
              onCorrect={correct}
            />
          ))}
        </ol>

        <div className="sticky bottom-0 z-10 max-sm:-mx-4 max-sm:border-t max-sm:border-outline max-sm:bg-surface max-sm:px-4 max-sm:pb-[max(12px,env(safe-area-inset-bottom))] max-sm:pt-3 sm:bottom-4 sm:rounded-xl sm:border sm:border-outline sm:bg-surface-card/95 sm:px-5 sm:py-3.5 sm:shadow-[0_12px_32px_-8px_rgba(11,11,11,0.14)] sm:backdrop-blur-sm">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
            <div className="flex min-w-0 flex-col gap-0.5">
              <p className={`text-label-lg ${far ? '' : 'max-sm:hidden'}`}>
                About {seconds} seconds{far && `. You chose ${board.targetSeconds}.`}
              </p>
              <p id="approve-hint" className="text-[14px] text-text-secondary max-sm:hidden">
                {approved ? (
                  <span className="inline-flex items-center gap-1.5">
                    <CircleCheck size={16} aria-hidden="true" />
                    Approved. Edit anything to approve again.
                  </span>
                ) : (
                  'After you approve, this script is used to make the video.'
                )}
              </p>
              <p role="alert" className="text-[14px] text-red-700 empty:hidden">
                {approveProblem ?? (unfinished >= 0 ? `Finish the narration of scene ${unfinished + 1} first.` : undefined)}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void approve()}
              disabled={locked || opening || save.kind === 'conflict'}
              aria-describedby="approve-hint"
              className="inline-flex min-h-[48px] shrink-0 items-center justify-center gap-2 rounded-full bg-primary px-6 text-[15px] text-on-primary transition-transform duration-state-change ease-state-change hover:opacity-90 focus-visible:outline-primary active:scale-95 disabled:cursor-not-allowed disabled:opacity-50 disabled:active:scale-100"
            >
              {busy === 'approving' ? 'Approving…' : approved ? 'Go to video' : 'Approve and make video'}
              <ArrowRight size={18} aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>

      {panel && (
        <SidePanel label="Ask for changes" wide={wide} onClose={closePanel}>
          <ChangesPanel
            turns={turns}
            pending={board.pending}
            asking={asking}
            deciding={busy !== undefined}
            error={error}
            text={request}
            setText={setRequest}
            scene={chosen >= 0 ? { number: chosen + 1 } : undefined}
            onClearScene={() => {
              setSceneId(undefined);
              input.current?.focus();
            }}
            onAsk={() => void ask()}
            onDecide={(keep) => void decide(keep)}
            onClose={closePanel}
            input={input}
          />
        </SidePanel>
      )}
      {playing !== undefined && scenes[playing] && (
        <ScenePlayback number={playing + 1} scene={{ ...scenes[playing], narration: narrations[playing]! }} onClose={() => setPlaying(undefined)} />
      )}
      {reading && <FullScript title={project.title} facts={facts} narrations={narrations} onClose={() => setReading(false)} />}
    </main>
  );
}

const Version = ({ label, text }: { label: string; text: string }) => (
  <div className="min-w-0 rounded-md border border-outline bg-surface px-3 py-2">
    <dt className="text-[13px] text-text-secondary">{label}</dt>
    <dd tabIndex={0} aria-label={label} className="mt-0.5 max-h-40 overflow-y-auto whitespace-pre-wrap break-words focus-visible:outline-primary">
      {text.trim() ? text : <span className="text-text-secondary">Empty</span>}
    </dd>
  </div>
);

function SceneCard({
  scene, number, text, onType, locked, changed, onChange, onPlay, findings, onCorrect,
}: {
  scene: Scene;
  number: number;
  text: string;
  onType: (text: string) => void;
  locked: boolean;
  changed: boolean;
  onChange: () => void;
  onPlay: () => void;
  findings: Finding[];
  onCorrect: (finding: Finding) => void;
}) {
  const problem = narrationProblem(text);
  const box = `narration-${scene.id}`;
  return (
    <li
      id={`scene-${scene.id}`}
      className={`grid scroll-mb-32 scroll-mt-4 grid-cols-[76px_minmax(0,1fr)] gap-x-3.5 rounded-xl border bg-surface-card p-4 text-on-surface-card shadow-[0_12px_32px_-8px_rgba(11,11,11,0.08)] [grid-template-areas:'picture_head''picture_screen''script_script''change_change'] [grid-template-rows:auto_1fr_auto_auto] sm:grid-cols-[120px_minmax(0,1fr)_auto] sm:gap-x-5 sm:p-5 sm:[grid-template-areas:'picture_head_head''picture_script_script''picture_screen_change'] sm:[grid-template-rows:auto_auto_1fr] ${
        changed ? 'border-primary ring-1 ring-primary' : 'border-outline'
      }`}
    >
      <button
        type="button"
        onClick={onPlay}
        disabled={problem !== null}
        aria-label={`Play a preview of scene ${number}`}
        className="group relative aspect-[9/16] w-full self-start overflow-hidden rounded-lg border border-outline bg-[#F5EFE3] [grid-area:picture] focus-visible:outline-primary"
      >
        {/* The words beside it say the same, so it is hidden from screen readers. */}
        <div aria-hidden="true" className="pointer-events-none h-full w-full">
          <ScenePreview scene={scene} />
        </div>
        <span className="absolute bottom-2 right-2 inline-flex h-8 w-8 items-center justify-center rounded-full bg-primary text-on-primary transition-transform duration-state-change group-hover:scale-110 group-disabled:hidden">
          <Play size={14} fill="currentColor" aria-hidden="true" />
        </span>
      </button>
      <div className="flex items-start justify-between gap-2 [grid-area:head]">
        <div className="flex min-w-0 flex-col gap-1">
          <p className="font-mono text-[14px] text-text-secondary">
            Scene {number} · about {sceneSeconds(text)} sec
          </p>
          <h2 className="break-words font-headline text-[18px] font-semibold leading-snug sm:text-title-lg">{scene.kicker}</h2>
        </div>
        {changed && <span className="shrink-0 rounded-full border border-primary/40 bg-surface-muted px-3 py-1 text-[14px]">Changed</span>}
      </div>
      <div className="mt-3.5 flex flex-col gap-1.5 [grid-area:script] sm:mt-3">
        <label htmlFor={box} className="text-[14px] font-semibold">
          Narration
        </label>
        <textarea
          id={box}
          rows={3}
          value={text}
          onChange={(event) => onType(event.target.value)}
          readOnly={locked}
          aria-invalid={problem !== null}
          aria-describedby={problem ? `${box}-problem` : undefined}
          className="min-h-[72px] w-full rounded-lg border border-[#8A857B] bg-surface px-3.5 py-2.5 text-base leading-relaxed [field-sizing:content] read-only:text-text-secondary focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary aria-[invalid=true]:border-red-700 sm:text-[15px]"
        />
        {problem && (
          <p id={`${box}-problem`} className="text-[14px] text-red-700">
            {problem}
          </p>
        )}
        {findings.map((finding) => (
          <section key={finding.claim + finding.problem} aria-label={`Fact to check in scene ${number}`} className="mt-1.5 flex flex-col items-start gap-2 rounded-lg border border-amber-700 bg-amber-50 p-3 text-[14px]">
            <h3 className="flex items-center gap-1.5 font-semibold">
              <TriangleAlert size={16} aria-hidden="true" className="shrink-0 text-amber-800" />
              This may be wrong
            </h3>
            <p className="break-words">“{finding.claim}”</p>
            <p className="break-words">{finding.problem}</p>
            <p className="break-words">
              <span className="font-semibold">Better:</span> {finding.fix}
            </p>
            <button type="button" onClick={() => onCorrect(finding)} disabled={locked} className={`${smallButton} text-[14px] font-normal`}>
              Correct with AI
            </button>
          </section>
        ))}
      </div>
      <p className="mt-1 break-words text-[14px] text-text-secondary [grid-area:screen] sm:mt-3 sm:self-center">On screen: {describeVisual(scene.visual)}</p>
      <div className="mt-3.5 [grid-area:change] sm:mt-3 sm:self-center">
        <button type="button" onClick={onChange} aria-label={`Change scene ${number}`} className={`${smallButton} text-[14px] font-normal`}>
          Change this scene
        </button>
      </div>
    </li>
  );
}

function factsMessage(facts: StoryboardView['facts'], checking: boolean): string {
  if (checking) return 'Checking what is said and shown in every scene. This can take up to a minute.';
  if (!facts) return 'AI can make mistakes. Check the facts before you approve.';
  const { length } = facts.findings;
  const found = length ? `${length === 1 ? '1 fact' : `${length} facts`} to look at, marked below.` : '';
  if (!facts.current) return `${found} Some scenes changed after the last check. Check the facts again before you approve.`.trim();
  return found || 'The AI found nothing wrong. It can miss things, so look over important facts yourself.';
}

/** Not in the design. */
function ScenePlayback({ number, scene, onClose }: { number: number; scene: Scene; onClose: () => void }) {
  // The page behind may render again, which must not start the scene over.
  const [shown] = useState(scene);
  return (
    <Modal
      label={`Preview of scene ${number}`}
      onClose={onClose}
      className="m-auto max-h-none max-w-none overflow-hidden rounded-xl border border-outline bg-surface-card text-on-surface-card backdrop:bg-surface-dark/70"
    >
      <div className="w-[min(92vw,380px,calc((100dvh-150px)*9/16))]">
        <div className="flex items-center justify-between gap-2 py-2 pl-4 pr-2">
          <h2 className="min-w-0 truncate font-headline text-[16px] font-semibold">Scene {number}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close preview"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-text-secondary hover:bg-surface-muted hover:text-on-surface-card focus-visible:outline-primary"
          >
            <X size={20} aria-hidden="true" />
          </button>
        </div>
        <div className="aspect-[9/16] w-full bg-[#F5EFE3]">
          <ScenePlayer scene={shown} />
        </div>
        <p className="px-4 py-3 text-[14px] text-text-secondary">No voice yet. Timing is estimated.</p>
      </div>
    </Modal>
  );
}

/** Not in the design: the button is, but not what it opens. Approved by Sameer. */
function FullScript({ title, facts, narrations, onClose }: { title: string; facts: string; narrations: string[]; onClose: () => void }) {
  return (
    <Modal label="Full script" onClose={onClose} className={`${sheet} max-h-[85dvh] sm:m-auto sm:max-w-[640px] sm:rounded-[24px] sm:border`}>
      <div className="flex max-h-[85dvh] flex-col">
        <div className="pt-3 sm:hidden">
          <Handle />
        </div>
        <div className="flex items-start justify-between gap-3 border-b border-outline px-5 py-4">
          <div className="min-w-0">
            <h2 className="break-words font-headline text-title-lg">{title}</h2>
            <p className="text-[14px] text-text-secondary">{facts}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close script"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-text-secondary hover:bg-surface-muted hover:text-on-surface-card focus-visible:outline-primary"
          >
            <X size={20} aria-hidden="true" />
          </button>
        </div>
        <div tabIndex={0} aria-label="Script" role="region" className="flex flex-col gap-4 overflow-y-auto overscroll-contain px-5 py-5 text-body-lg focus-visible:outline-primary">
          {narrations.map((narration, i) => (
            <p key={i} className="whitespace-pre-wrap break-words">
              {narration}
            </p>
          ))}
        </div>
      </div>
    </Modal>
  );
}
