'use client';

import { ArrowUp, Sparkles, X } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { send } from '@/components/app/request';
import { LIMITS, type BrainstormRequest, type DraftContent, type Idea } from '@/src/contracts/draft';

export type Turn = { prompt: string; seconds: number; ideas?: Idea[] };

/** Kept by the page, so closing the panel does not lose the ideas. */
export function useBrainstorm(projectId: string, { audience, targetSeconds }: DraftContent) {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  async function ask() {
    const prompt = text.trim();
    if (!prompt || busy) return;
    setBusy(true);
    setError(undefined);
    setText('');
    setTurns([...turns, { prompt, seconds: targetSeconds }]);
    const body: BrainstormRequest = {
      prompt,
      audience: audience.slice(0, LIMITS.audience),
      targetSeconds,
      history: turns.slice(-5).map((t) => ({ prompt: t.prompt, titles: t.ideas!.map((i) => i.title) })),
    };
    const result = await send<{ ideas: Idea[] }>('POST', `/api/projects/${projectId}/brainstorm`, body, {}, { background: true });
    setBusy(false);
    if ('error' in result) {
      // Hand the question back, so it can be sent again, unless something new was typed.
      setTurns(turns);
      setText((typed) => typed || prompt);
      return setError(result.code === 'UNAUTHENTICATED' ? 'You have been signed out. Sign in again to continue.' : result.error);
    }
    setTurns([...turns, { prompt, seconds: targetSeconds, ideas: result.data.ideas }]);
  }
  return { turns, text, setText, busy, error, ask };
}

/** From the Stitch screen "Idea brainstorm". */
export function Brainstorm({ chat, onUse, onClose }: { chat: ReturnType<typeof useBrainstorm>; onUse: (idea: Idea) => void; onClose: () => void }) {
  const { turns, text, setText, busy, error, ask } = chat;
  const latest = useRef<HTMLDivElement>(null);
  // The braces matter: some browsers return a promise here, which React would take for a cleanup function.
  useEffect(() => {
    latest.current?.scrollIntoView({ block: 'nearest', behavior: 'instant' });
  }, [turns, error]);

  function submit(event: FormEvent) {
    event.preventDefault();
    void ask();
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex items-center justify-between gap-2 border-b border-outline px-5 py-3.5">
        <h2 className="flex items-center gap-2 font-headline text-title-lg">
          <Sparkles size={20} aria-hidden="true" />
          Brainstorm
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close brainstorm"
          className="inline-flex h-11 w-11 items-center justify-center rounded-full text-text-secondary transition-colors duration-state-change hover:bg-surface-muted hover:text-on-surface-card focus-visible:outline-primary"
        >
          <X size={20} aria-hidden="true" />
        </button>
      </div>

      <div aria-live="polite" className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto overscroll-contain p-3.5 text-[14px] leading-snug">
        {turns.length === 0 && <p className="text-text-secondary">Tell me a subject you like, and I will suggest three ideas for your video.</p>}
        {turns.map((turn, i) => (
          <div key={i} ref={i === turns.length - 1 ? latest : undefined} className="flex flex-col gap-3">
            <p className="max-w-[85%] self-end whitespace-pre-wrap break-words rounded-md rounded-br-[4px] bg-primary px-3.5 py-2 text-on-primary">{turn.prompt}</p>
            {turn.ideas ? (
              <>
                <p>Here are three ideas that fit in {turn.seconds} seconds.</p>
                {turn.ideas.map((idea) => (
                  <article key={idea.title} className="flex flex-col items-start gap-1.5 rounded-lg border border-outline bg-surface p-3">
                    <h3 className="font-headline text-[15px] font-semibold leading-snug">{idea.title}</h3>
                    <p className="text-text-secondary">{idea.summary}</p>
                    <button
                      type="button"
                      onClick={() => onUse(idea)}
                      aria-label={`Use this idea: ${idea.title}`}
                      className="mt-0.5 min-h-[44px] rounded-full border border-outline-strong bg-surface-card px-4 transition-colors duration-state-change hover:bg-surface-muted focus-visible:outline-primary"
                    >
                      Use this idea
                    </button>
                  </article>
                ))}
              </>
            ) : (
              <p className="text-text-secondary motion-safe:animate-pulse">Thinking of ideas…</p>
            )}
          </div>
        ))}
        <p role="alert" className="text-red-700 empty:hidden">
          {error}
        </p>
      </div>

      <form onSubmit={submit} className="flex items-center gap-2 border-t border-outline p-3 pb-[max(12px,env(safe-area-inset-bottom))]">
        <input
          aria-label="Ask for ideas"
          value={text}
          onChange={(event) => setText(event.target.value)}
          maxLength={LIMITS.topic}
          placeholder={turns.length ? 'Ask for more ideas…' : 'For example: something about space'}
          autoFocus
          autoComplete="off"
          className="min-h-[44px] min-w-0 flex-1 rounded-full border border-[#8A857B] bg-surface px-4 text-base placeholder:text-text-secondary focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
        />
        <button
          type="submit"
          disabled={busy || !text.trim()}
          aria-label="Send"
          className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary text-on-primary transition-opacity duration-state-change hover:opacity-90 focus-visible:outline-primary disabled:opacity-50"
        >
          <ArrowUp size={18} aria-hidden="true" />
        </button>
      </form>
    </div>
  );
}
