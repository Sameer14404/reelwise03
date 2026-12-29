import { send } from '@/components/app/request';
import { tooLong, type DraftContent, type DraftView, type SavedDraft } from '@/src/contracts/draft';

export type SaveState =
  | { kind: 'saved' }
  | { kind: 'saving' }
  | { kind: 'invalid'; message: string }
  | { kind: 'failed'; message: string; code?: string }
  | { kind: 'conflict'; theirs: DraftView };

/** `title` is the video's name after the last save. `other` is the version that was not kept after a conflict. */
type Snapshot = { content: DraftContent; save: SaveState; title?: string; other?: DraftContent };

export const FIELDS = ['topic', 'audience', 'notes', 'targetSeconds', 'voicePreset'] as const;
const contentOf = (d: DraftContent): DraftContent => ({
  topic: d.topic, audience: d.audience, notes: d.notes, targetSeconds: d.targetSeconds, voicePreset: d.voicePreset,
});
const same = (a: DraftContent, b: DraftContent) => FIELDS.every((f) => a[f] === b[f]);

const PAUSE_MS = 800;

/** Saves one project's draft shortly after each change, one request at a time. It lives outside the page, so leaving does not interrupt a save. */
export class DraftSaver {
  private revision: number;
  private stored: DraftContent;
  private snapshot: Snapshot;
  private listeners = new Set<() => void>();
  private timer?: ReturnType<typeof setTimeout>;
  private running?: Promise<void>;
  /** Sent, but not confirmed: each may or may not have been saved. */
  private unconfirmed: DraftContent[] = [];
  /** The name that came with an idea, for as long as its topic is unchanged. */
  private idea?: { topic: string; name: string };

  constructor(private readonly url: string, draft: DraftView) {
    this.revision = draft.revision;
    this.stored = contentOf(draft);
    this.snapshot = { content: this.stored, save: { kind: 'saved' } };
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };
  read = () => this.snapshot;

  /** The page was opened again and the server may know something newer. */
  refresh(draft: DraftView) {
    if (this.snapshot.save.kind === 'saved' && draft.revision > this.revision) this.adopt(draft);
  }

  edit(change: Partial<DraftContent>) {
    const content = { ...this.snapshot.content, ...change };
    const { save } = this.snapshot;
    // Nothing to choose between once both versions say the same.
    if (save.kind === 'conflict') return same(content, save.theirs) ? this.adopt(save.theirs) : this.set({ content });
    clearTimeout(this.timer);
    const message = tooLong(content);
    if (message) return this.set({ content, save: { kind: 'invalid', message } });
    if (!this.running && !this.unconfirmed.length && same(content, this.stored)) return this.set({ content, save: { kind: 'saved' } });
    this.set({ content, save: { kind: 'saving' } });
    this.timer = setTimeout(() => void this.flush(), PAUSE_MS);
  }

  useIdea(topic: string, name: string) {
    this.idea = { topic, name };
    this.edit({ topic });
  }

  /** Saves now. True when everything on the screen is stored. */
  async flush(): Promise<boolean> {
    clearTimeout(this.timer);
    this.running ??= this.run().finally(() => (this.running = undefined));
    await this.running;
    return this.snapshot.save.kind === 'saved';
  }

  /** After a conflict: take the other tab's version, or save this one over it. The one not kept stays within reach. */
  resolve(keep: 'mine' | 'theirs') {
    const { save, content } = this.snapshot;
    if (save.kind !== 'conflict') return;
    this.set({ other: keep === 'theirs' ? content : contentOf(save.theirs) });
    if (keep === 'theirs') return this.adopt(save.theirs);
    this.revision = save.theirs.revision;
    this.stored = contentOf(save.theirs);
    this.set({ save: { kind: 'saving' } });
    this.edit(content);
    void this.flush();
  }

  /** Changes to the version that was not kept, and keeps this one instead. */
  swap() {
    const { content, other } = this.snapshot;
    if (!other) return;
    this.set({ other: content });
    this.edit(other);
  }
  forgetOther() {
    this.set({ other: undefined });
  }

  private async run() {
    // Loops because the user may keep typing while a save is on its way.
    while (true) {
      const { content, save } = this.snapshot;
      if (save.kind === 'conflict' || save.kind === 'invalid') return;
      if (!this.unconfirmed.length && same(content, this.stored)) return this.set({ save: { kind: 'saved' } });
      this.set({ save: { kind: 'saving' } });
      const name = this.idea?.topic === content.topic ? this.idea.name : undefined;
      const body = { expectedRevision: this.revision, changes: content, name };
      const result = await send<SavedDraft>('PATCH', this.url, body, {}, { background: true });
      if ('data' in result) {
        this.unconfirmed = [];
        this.revision = result.data.revision;
        this.stored = content;
        this.set({ title: result.data.title });
        continue;
      }
      const theirs = result.code === 'REVISION_CONFLICT' ? (result.details?.current as DraftView | undefined) : undefined;
      if (theirs) {
        const ours = this.unconfirmed.some((sent) => same(contentOf(theirs), sent));
        this.unconfirmed = [];
        if (ours) {
          this.revision = theirs.revision;
          this.stored = contentOf(theirs);
          continue;
        }
        if (same(contentOf(theirs), this.snapshot.content)) return this.adopt(theirs);
        return this.set({ save: { kind: 'conflict', theirs } });
      }
      this.unconfirmed.push(content);
      // Text that became too long meanwhile already has its own message.
      if (this.read().save.kind === 'invalid') return;
      return this.set({ save: { kind: 'failed', message: result.error, code: result.code } });
    }
  }

  private adopt(draft: DraftView) {
    this.revision = draft.revision;
    this.stored = contentOf(draft);
    this.set({ content: this.stored, save: { kind: 'saved' } });
  }

  private set(change: Partial<Snapshot>) {
    this.snapshot = { ...this.snapshot, ...change };
    this.listeners.forEach((listener) => listener());
  }
}

const savers = new Map<string, DraftSaver>();

if (typeof window !== 'undefined') {
  const each = (kind: SaveState['kind']) => [...savers.values()].filter((s) => s.read().save.kind === kind);
  window.addEventListener('online', () => each('failed').forEach((s) => void s.flush()));
  // Phones can close a hidden tab without warning.
  document.addEventListener('visibilitychange', () => document.hidden && each('saving').forEach((s) => void s.flush()));
  window.addEventListener('beforeunload', (event) => {
    // A deleted video has nowhere to be saved, so there is nothing to wait for.
    const unsaved = [...savers.values()].some(({ read }) => {
      const { save } = read();
      return save.kind !== 'saved' && !(save.kind === 'failed' && save.code === 'NOT_FOUND');
    });
    if (unsaved) event.preventDefault();
  });
}

export function draftSaver(projectId: string, draft: DraftView): DraftSaver {
  const make = () => new DraftSaver(`/api/projects/${projectId}/draft`, draft);
  // The server's memory is shared by everyone, so nothing is kept there.
  if (typeof window === 'undefined') return make();
  let saver = savers.get(projectId);
  if (!saver) savers.set(projectId, (saver = make()));
  return saver;
}
