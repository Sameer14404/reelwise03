import { useCallback, useEffect, useRef, useState } from 'react';
import { send } from '@/components/app/request';
import type { SaveKind } from '@/components/app/save-status';
import { captionProblem } from '@/src/contracts/publish';

const PAUSE_MS = 800;

/** The caption, saved shortly after each change, one request at a time. What is posted is always the text on the screen. */
export function useCaption(url: string, stored: string) {
  const [text, setText] = useState(stored);
  const [save, setSave] = useState<{ kind: SaveKind; message?: string; code?: string }>({ kind: 'saved' });
  const now = useRef({ text: stored, saved: stored, running: false });
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const typed = useRef(false);

  const flush = useCallback(async () => {
    clearTimeout(timer.current);
    const { current } = now;
    if (current.running) return;
    current.running = true;
    while (current.text !== current.saved) {
      const sent = current.text;
      const result = await send('PATCH', url, { caption: sent }, {}, { background: true });
      if ('error' in result) {
        current.running = false;
        return setSave({ kind: 'failed', message: result.error, code: result.code });
      }
      current.saved = sent;
    }
    current.running = false;
    setSave({ kind: 'saved' });
  }, [url]);

  const type = useCallback(
    (next: string) => {
      typed.current = true;
      now.current.text = next;
      setText(next);
      setSave({ kind: 'saving' });
      clearTimeout(timer.current);
      timer.current = setTimeout(() => void flush(), PAUSE_MS);
    },
    [flush],
  );

  /** What the server has now. A page that is reloaded right after typing can be older than the last save. */
  const reread = useCallback((latest: string) => {
    if (typed.current) return;
    now.current.text = now.current.saved = latest;
    setText(latest);
  }, []);

  // The page was opened again and the server knows a newer text. Unsaved typing wins.
  const [seen, setSeen] = useState(stored);
  if (seen !== stored) {
    setSeen(stored);
    if (save.kind === 'saved') setText(stored);
  }
  useEffect(() => {
    const { current } = now;
    if (!current.running && current.text === current.saved) current.text = current.saved = stored;
  }, [stored]);

  useEffect(() => {
    const hide = () => document.hidden && void flush();
    document.addEventListener('visibilitychange', hide);
    window.addEventListener('pagehide', flush);
    window.addEventListener('online', flush);
    return () => {
      document.removeEventListener('visibilitychange', hide);
      window.removeEventListener('pagehide', flush);
      window.removeEventListener('online', flush);
      void flush();
    };
  }, [flush]);

  return { text, type, reread, save, flush, problem: captionProblem(text) };
}
