'use client';

import { ArrowUp, Sparkles, X } from 'lucide-react';
import { useEffect, useRef, type FormEvent, type ReactNode, type RefObject } from 'react';
import type { StoryboardView } from '@/src/contracts/storyboard';

export type Turn = { instruction: string; summary: string; outcome: 'Kept' | 'Undone' | null };

/** From the Stitch screen "Storyboard changes". */
export function ChangesPanel({
  whole = 'storyboard', turns, pending, after, choices, onChoose, asking, deciding, error, text, setText, scene, onClearScene, onAsk, onDecide, onClose, input,
}: {
  /** What is changed when no scene is chosen. */
  whole?: 'storyboard' | 'video';
  turns: Turn[];
  /** Shown below the conversation. */
  after?: ReactNode;
  /** Scenes to choose from here, when the page beside it has no button for that. */
  choices?: { id: string; title: string }[];
  onChoose?: (id: string) => void;
  pending: StoryboardView['pending'];
  /** The request the AI is working on. */
  asking?: string;
  deciding: boolean;
  error?: string;
  text: string;
  setText: (text: string) => void;
  scene?: { number: number };
  onClearScene: () => void;
  onAsk: () => void;
  onDecide: (keep: boolean) => void;
  onClose: () => void;
  input: RefObject<HTMLInputElement | null>;
}) {
  const end = useRef<HTMLDivElement>(null);
  // The braces matter: some browsers return a promise here, which React would take for a cleanup function.
  useEffect(() => {
    end.current?.scrollIntoView({ block: 'nearest', behavior: 'instant' });
  }, [turns.length, pending, asking, error]);

  function submit(event: FormEvent) {
    event.preventDefault();
    onAsk();
  }
  const mine = (said: string) => <p className="max-w-[85%] self-end whitespace-pre-wrap break-words rounded-2xl rounded-br-[4px] bg-primary px-4 py-2.5 text-on-primary">{said}</p>;
  const reply = 'flex flex-col gap-3 rounded-xl border border-outline bg-surface p-3.5 leading-relaxed';

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex items-center justify-between gap-2 border-b border-outline px-5 py-3.5">
        <h2 className="flex items-center gap-2 font-headline text-title-lg">
          <Sparkles size={20} aria-hidden="true" />
          Ask for changes
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close changes panel"
          className="inline-flex h-11 w-11 items-center justify-center rounded-full text-text-secondary transition-colors duration-state-change hover:bg-surface-muted hover:text-on-surface-card focus-visible:outline-primary"
        >
          <X size={20} aria-hidden="true" />
        </button>
      </div>
      <div className="px-4 pt-3.5 text-[14px]">
        {scene ? (
          <span className="inline-flex items-center gap-1 rounded-full border border-outline-strong bg-surface-muted pl-3.5">
            Scene {scene.number}
            <button
              type="button"
              onClick={onClearScene}
              aria-label={`Change the whole ${whole} instead of scene ${scene.number}`}
              className="inline-flex h-11 w-11 items-center justify-center rounded-full text-text-secondary hover:text-on-surface-card focus-visible:outline-primary"
            >
              <X size={16} aria-hidden="true" />
            </button>
          </span>
        ) : choices ? (
          <select
              aria-label="What to change"
              value=""
              onChange={(event) => onChoose?.(event.target.value)}
              className="min-h-[44px] max-w-full rounded-full border border-outline-strong bg-surface-muted px-3.5 focus-visible:outline-primary"
            >
              <option value="">Whole {whole}</option>
              {choices.map(({ id, title }, i) => (
                <option key={id} value={id}>
                  Scene {i + 1}: {title}
                </option>
              ))}
            </select>
          ) : (
            <span className="inline-flex min-h-[44px] items-center rounded-full border border-outline-strong bg-surface-muted px-3.5">Whole {whole}</span>
        )}
      </div>

      <div aria-live="polite" className="flex min-h-0 flex-1 flex-col gap-3.5 overflow-y-auto overscroll-contain p-4 text-[14px]">
        {!turns.length && !pending && asking === undefined && (
          <p className="text-text-secondary">Say what you want to be different. For example: make this simpler, use an everyday example, or show it as a list.</p>
        )}
        {turns.map((turn, i) => (
          <div key={i} className="flex flex-col gap-3.5">
            {mine(turn.instruction)}
            <div className={reply}>
              <p className="break-words">{turn.summary}</p>
              {turn.outcome && <p className="text-text-secondary">{turn.outcome}</p>}
            </div>
          </div>
        ))}
        {pending && (
          <>
            {mine(pending.instruction)}
            <div className={reply}>
              <p className="break-words">{pending.summary}</p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => onDecide(true)}
                  disabled={deciding || asking !== undefined}
                  className="min-h-[44px] rounded-full border border-primary bg-primary px-4 text-on-primary transition-opacity duration-state-change hover:opacity-90 focus-visible:outline-primary disabled:opacity-50"
                >
                  Keep change
                </button>
                <button
                  type="button"
                  onClick={() => onDecide(false)}
                  disabled={deciding || asking !== undefined}
                  className="min-h-[44px] rounded-full border border-outline-strong bg-surface-card px-4 transition-colors duration-state-change hover:bg-surface-muted focus-visible:outline-primary disabled:opacity-50"
                >
                  Undo
                </button>
              </div>
            </div>
          </>
        )}
        {asking !== undefined && (
          <>
            {mine(asking)}
            <p className="text-text-secondary motion-safe:animate-pulse">Working on it. This can take up to a minute…</p>
          </>
        )}
        {after}
        <p role="alert" className="text-red-700 empty:hidden">
          {error}
        </p>
        <div ref={end} />
      </div>

      <form onSubmit={submit} className="flex items-center gap-2 border-t border-outline p-3 pb-[max(12px,env(safe-area-inset-bottom))]">
        <input
          ref={input}
          aria-label="Describe a change"
          value={text}
          onChange={(event) => setText(event.target.value)}
          maxLength={2000}
          placeholder="Describe a change…"
          autoFocus
          autoComplete="off"
          className="min-h-[44px] min-w-0 flex-1 rounded-full border border-[#8A857B] bg-surface px-4 text-base placeholder:text-text-secondary focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
        />
        <button
          type="submit"
          disabled={asking !== undefined || deciding || !text.trim()}
          aria-label="Send"
          className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary text-on-primary transition-opacity duration-state-change hover:opacity-90 focus-visible:outline-primary disabled:opacity-50"
        >
          <ArrowUp size={18} aria-hidden="true" />
        </button>
      </form>
    </div>
  );
}
