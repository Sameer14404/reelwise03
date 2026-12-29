import { send } from '@/components/app/request';
import { NARRATION, type StoryboardView } from '@/src/contracts/storyboard';

type Texts = Record<string, string>;
export type SaveState =
  | { kind: 'saved' | 'saving' | 'invalid' }
  | { kind: 'failed'; message: string; code?: string }
  /** What the other tab wrote, for the scenes that both tabs changed. */
  | { kind: 'conflict'; theirs: Texts };
type Snapshot = { board: StoryboardView; text: Texts; save: SaveState };

const textsOf = (board: StoryboardView): Texts => Object.fromEntries(board.plan.scenes.map((s) => [s.id, s.narration]));
/** What the user can see and decide about. */
const shownIn = ({ board, text }: Snapshot) =>
  JSON.stringify([board.plan.scenes.map((s) => [s.id, s.kicker, s.visual, text[s.id]]), board.pending, board.voicePreset]);
const PAUSE_MS = 800;

/**
 * Holds one storyboard and saves its narration shortly after each change. Like DraftSaver, it lives outside the page.
 * When the server has a newer version, scenes are combined one by one, so only a scene that both sides changed needs a choice.
 */
export class StoryboardSaver {
  private stored: Texts;
  private snapshot: Snapshot;
  private listeners = new Set<() => void>();
  private timer?: ReturnType<typeof setTimeout>;
  private running?: Promise<void>;
  /** Sent, but not confirmed: each may or may not have been saved. */
  private unconfirmed: Texts[] = [];

  constructor(private readonly url: string, board: StoryboardView) {
    this.stored = textsOf(board);
    this.snapshot = { board, text: this.stored, save: { kind: 'saved' } };
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };
  read = () => this.snapshot;

  edit(sceneId: string, narration: string) {
    const text = { ...this.snapshot.text, [sceneId]: narration };
    if (this.snapshot.save.kind === 'conflict') return this.set({ text });
    this.set({ text });
    this.schedule();
  }

  /** Saves now. True when everything on the screen is stored. */
  async flush(): Promise<boolean> {
    clearTimeout(this.timer);
    this.running ??= this.run().finally(() => (this.running = undefined));
    await this.running;
    return this.snapshot.save.kind === 'saved';
  }

  /**
   * Like `flush`, before sending something about what is on the screen. "changed" when saving brought in something
   * from another tab: the user has not seen that yet, so nothing may be approved or decided about it.
   */
  async settle(): Promise<'ready' | 'unsaved' | 'changed'> {
    const seen = shownIn(this.snapshot);
    if (!(await this.flush())) return 'unsaved';
    return shownIn(this.snapshot) === seen ? 'ready' : 'changed';
  }

  /** Takes a version from the server, and keeps what was typed here and is not saved yet. */
  adopt(board: StoryboardView) {
    // An answer that was overtaken by a newer one.
    const { revision, asOf } = this.snapshot.board;
    if (board.revision < revision || (board.revision === revision && board.asOf < asOf)) return;
    const next = textsOf(board);
    const text: Texts = {};
    const theirs: Texts = {};
    for (const [id, theirText] of Object.entries(next)) {
      const mine = this.snapshot.text[id];
      const base = this.stored[id];
      const ours = this.unconfirmed.some((sent) => sent[id] === theirText);
      if (mine === undefined || mine === theirText || (mine === base && !ours)) text[id] = theirText;
      else {
        text[id] = mine;
        if (theirText !== base && !ours) theirs[id] = theirText;
      }
    }
    if (Object.keys(theirs).length) return this.set({ board, text, save: { kind: 'conflict', theirs } });
    this.stored = next;
    this.unconfirmed = [];
    this.set({ board, text, save: { kind: 'saved' } });
    if (this.changes()) this.schedule();
  }

  resolve(keep: 'mine' | 'theirs') {
    const { board, text, save } = this.snapshot;
    if (save.kind !== 'conflict') return;
    this.stored = textsOf(board);
    this.unconfirmed = [];
    this.set({ text: keep === 'mine' ? text : { ...text, ...save.theirs }, save: { kind: 'saving' } });
    void this.flush();
  }

  /** What to send, or null when nothing changed. */
  private changes(): Texts | null {
    const changed = Object.entries(this.snapshot.text).filter(([id, t]) => t !== this.stored[id] || this.unconfirmed.some((sent) => id in sent));
    return changed.length ? Object.fromEntries(changed) : null;
  }

  private schedule() {
    clearTimeout(this.timer);
    const tooLong = Object.values(this.snapshot.text).some((t) => t.length > NARRATION.max);
    if (tooLong) return this.set({ save: { kind: 'invalid' } });
    if (!this.running && !this.changes()) return this.set({ save: { kind: 'saved' } });
    this.set({ save: { kind: 'saving' } });
    this.timer = setTimeout(() => void this.flush(), PAUSE_MS);
  }

  private async run() {
    // Loops because the user may keep typing while a save is on its way.
    while (true) {
      const { board, save } = this.snapshot;
      if (save.kind === 'conflict' || save.kind === 'invalid') return;
      const changes = this.changes();
      if (!changes) return this.set({ save: { kind: 'saved' } });
      this.set({ save: { kind: 'saving' } });
      const result = await send<StoryboardView>('PATCH', this.url, { expectedRevision: board.revision, changes }, {}, { background: true });
      const theirs = 'error' in result && result.code === 'REVISION_CONFLICT' ? (result.details?.current as StoryboardView | undefined) : undefined;
      if ('data' in result || theirs) {
        const invalid = this.read().save.kind === 'invalid';
        if ('data' in result) this.stored = { ...this.stored, ...changes };
        this.adopt('data' in result ? result.data : theirs!);
        clearTimeout(this.timer);
        if (invalid && this.read().save.kind !== 'conflict') return this.set({ save: { kind: 'invalid' } });
        continue;
      }
      if (!('error' in result)) return;
      this.unconfirmed.push(changes);
      // Text that became too long meanwhile already has its own message.
      if (this.read().save.kind === 'invalid') return;
      return this.set({ save: { kind: 'failed', message: result.error, code: result.code } });
    }
  }

  private set(change: Partial<Snapshot>) {
    this.snapshot = { ...this.snapshot, ...change };
    this.listeners.forEach((listener) => listener());
  }
}

const savers = new Map<string, StoryboardSaver>();

if (typeof window !== 'undefined') {
  const each = (kind: SaveState['kind']) => [...savers.values()].filter((s) => s.read().save.kind === kind);
  window.addEventListener('online', () => each('failed').forEach((s) => void s.flush()));
  // Phones can close a hidden tab without warning.
  document.addEventListener('visibilitychange', () => document.hidden && each('saving').forEach((s) => void s.flush()));
  window.addEventListener('beforeunload', (event) => {
    const unsaved = [...savers.values()].some(({ read }) => {
      const { save } = read();
      return save.kind !== 'saved' && !(save.kind === 'failed' && save.code === 'NOT_FOUND');
    });
    if (unsaved) event.preventDefault();
  });
}

export function storyboardSaver(projectId: string, board: StoryboardView): StoryboardSaver {
  const make = () => new StoryboardSaver(`/api/projects/${projectId}/storyboard`, board);
  // The server's memory is shared by everyone, so nothing is kept there.
  if (typeof window === 'undefined') return make();
  let saver = savers.get(projectId);
  if (!saver) savers.set(projectId, (saver = make()));
  return saver;
}
