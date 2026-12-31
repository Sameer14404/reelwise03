import type { VoicePreset } from './draft';
import type { TargetSeconds } from './length';
import { findPhrase, parsePlan, targetsFor, type ParseResult, type Plan, type PlanEvent, type Scene, type Visual } from './plan';

/** Shared by the server and the Storyboard screen. */

export const NARRATION = { min: 20, max: 1400 } as const;

export type StoryboardView = {
  revision: number;
  /** When the server read it. A fact check or an approval changes the view but not the revision, so this tells which is newer. */
  asOf: number;
  /** Narration is exactly as typed, so a scene can be empty for a moment. Cues may be out of date; see `readyPlan`. */
  plan: Plan;
  targetSeconds: TargetSeconds;
  /** The narrator chosen on the Idea screen now. */
  voicePreset: VoicePreset;
  /** A change by the AI that the user has not kept or undone yet. */
  pending: { instruction: string; summary: string; sceneIds: string[] } | null;
  /** The last fact check. `findings` leaves out scenes that changed since; `current` is false when any did. */
  facts: { findings: Finding[]; current: boolean } | null;
  /** The idea was changed after this was written. */
  outdated: boolean;
  /** Exactly this version, with this narrator, is approved. */
  approved: boolean;
};

/** Something the AI thinks is wrong. */
export type Finding = { sceneId: string; claim: string; problem: string; fix: string };

export type Stage = 'idea' | 'script' | 'scenes';
export type StoryboardState = { board: StoryboardView | null; job: { stage: Stage } | null; failed: string | null };

const words = (text: string) => text.trim().split(/\s+/).filter(Boolean).length;
/** An estimate until the voice is recorded: about 2.5 spoken words per second. */
export const sceneSeconds = (narration: string) => Math.max(1, Math.round(words(narration) / 2.5));
export const totalSeconds = (narrations: string[]) => Math.max(1, Math.round(words(narrations.join(' ')) / 2.5));

export function narrationProblem(text: string): string | null {
  const { length } = text.trim();
  if (length < NARRATION.min) return length ? 'This is too short. Write at least one full sentence.' : 'Write what the narrator says in this scene.';
  const over = text.length - NARRATION.max;
  return over > 0 ? `Shorten this by ${over.toLocaleString('en')} character${over === 1 ? '' : 's'} to save.` : null;
}

const list = (items: string[]) => (items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`);
const quote = (text: string) => `“${text}”`;
const withIcon = (icon?: string) => (icon ? ` with a ${icon.replace('-', ' ')} icon` : '');

/** "On screen: …", written from what the video will really draw. */
export function describeVisual(visual: Visual): string {
  const text = drawing(visual);
  return /[.!?]”?$/.test(text) ? text : `${text}.`;
}
function drawing(visual: Visual): string {
  switch (visual.component) {
    case 'title':
      return `the title ${quote(visual.heading)}${withIcon(visual.icon)}`;
    case 'bigStat':
      return `the number ${visual.prefix ?? ''}${visual.value.toLocaleString('en-IN')}${visual.suffix ?? ''}, ${quote(visual.label)}`;
    case 'flow':
      return `steps with arrows: ${list(visual.steps.map((s) => s.label))}`;
    case 'cycle':
      return `a circle of ${visual.steps.length} steps: ${list(visual.steps.map((s) => s.label))}`;
    case 'search':
      return `a search for ${visual.target} in ${visual.values.length} numbers, step by step`;
    case 'comparison':
      return `${quote(visual.left.heading)} and ${quote(visual.right.heading)} side by side`;
    case 'list':
      return `the list ${quote(visual.heading)}: ${list(visual.items.map((i) => i.label))}`;
    case 'takeaway':
      return `the closing line ${quote(visual.text)}`;
  }
}

/** The words an element shows, to look for in the narration. */
function labelOf(visual: Visual, targetId: string): string | undefined {
  if (visual.component === 'flow' || visual.component === 'cycle') return visual.steps.find((s) => s.id === targetId)?.label;
  if (visual.component === 'list') return visual.items.find((i) => i.id === targetId)?.label;
  if (visual.component === 'comparison') return targetId === 'left' ? visual.left.heading : visual.right.heading;
  return undefined;
}

/**
 * Each element appears when certain words are spoken. After an edit those words may be gone, so this picks new ones:
 * the element's own label if the narrator says it, otherwise an even spot between the elements before and after it.
 * Cues that still work are not touched.
 */
export function recue(scene: Scene): Scene {
  const narration = scene.narration.trim();
  const starts = [...narration.matchAll(/\S+/g)].map((m) => ({ at: m.index, end: m.index + m[0].length }));
  if (!starts.length) return scene;

  const cueAt = (word: number): PlanEvent['cue'] => {
    const { at } = starts[word]!;
    const phrase = narration.slice(at, starts[Math.min(word + 2, starts.length - 1)]!.end).slice(0, 150).trimEnd();
    let occurrence = 1;
    while (findPhrase(narration, phrase, occurrence) !== at) occurrence++;
    return { phrase, occurrence };
  };
  const wordAt = (at: number) => Math.max(0, starts.findLastIndex((w) => w.at <= at));

  const search = scene.visual.component === 'search';
  const recued = (found: number[]): PlanEvent[] => {
    const place = scene.events.map((e, i) => {
      if (found[i]! >= 0) return wordAt(found[i]!);
      const label = search ? undefined : labelOf(scene.visual, e.targetId);
      const at = label ? findPhrase(narration, label, 1) : -1;
      return at >= 0 ? wordAt(at) : null;
    });
    return scene.events.map((event, i) => {
      if (found[i]! >= 0) return event;
      let word = place[i]!;
      if (word === null) {
        let first = i;
        while (first > 0 && place[first - 1] === null) first--;
        let next = i;
        while (next < place.length && place[next] === null) next++;
        const from = first > 0 ? place[first - 1]! : -1;
        const to = next < place.length && place[next]! > from ? place[next]! : starts.length;
        const share = (i - first + 1) / (next - first + 1);
        word = Math.min(starts.length - 1, Math.max(0, Math.round(from + share * (to - from))));
      }
      return { ...event, cue: cueAt(word), offsetMs: 0 };
    });
  };
  const spots = (events: PlanEvent[]) => events.map((e) => findPhrase(narration, e.cue.phrase, e.cue.occurrence));
  let events = recued(spots(scene.events));
  // The steps of a search must appear in order. If the edit mixed them up, spread them all out again.
  if (search && spots(events).some((at, i, all) => i > 0 && at <= all[i - 1]!)) events = recued(events.map(() => -1));
  return { ...scene, narration, events };
}

/** The plan as the video maker needs it: tidy narration and cues that exist. */
export const readyPlan = (plan: Plan): ParseResult => parsePlan({ ...plan, scenes: plan.scenes.map(recue) });

const equal = (a: Scene | undefined, b: Scene | undefined) => JSON.stringify(a) === JSON.stringify(b);

/** Scenes that are new or different in `after`. */
export const changedScenes = (before: Plan, after: Plan) =>
  after.scenes.filter((s) => !equal(s, before.scenes.find((b) => b.id === s.id))).map((s) => s.id);

/** Whether anything is different, including scenes that were only moved or removed. */
export const planChanged = (before: Plan, after: Plan) =>
  changedScenes(before, after).length > 0 || before.scenes.map((s) => s.id).join() !== after.scenes.map((s) => s.id).join();

/**
 * Combines two sets of changes to the same plan, scene by scene. Where both changed the same thing in a different way, `theirs`
 * wins and it is named: `scenes` by ID, `order` for moved, added or removed scenes.
 */
export function mergePlans(base: Plan, mine: Plan, theirs: Plan): { plan: Plan; clash: { scenes: string[]; order: boolean } } {
  const ids = (plan: Plan) => plan.scenes.map((s) => s.id).join();
  const find = (plan: Plan, id: string) => plan.scenes.find((s) => s.id === id);
  const changedIn = (plan: Plan, id: string) => !equal(find(plan, id), find(base, id));
  const moved = { mine: ids(mine) !== ids(base), theirs: ids(theirs) !== ids(base) };
  // A scene that I removed and they edited must not disappear.
  const losesEdit = base.scenes.some((s) => !find(mine, s.id) && find(theirs, s.id) && changedIn(theirs, s.id));
  const order = moved.mine && ids(mine) !== ids(theirs) && (moved.theirs || losesEdit);
  const scenes: string[] = [];
  const merged = (moved.mine && !order ? mine : theirs).scenes.map(({ id }) => {
    const [m, t] = [find(mine, id), find(theirs, id)];
    if (!m || !t) return (t ?? m)!;
    if (!changedIn(mine, id) || equal(m, t)) return t;
    if (changedIn(theirs, id)) {
      scenes.push(id);
      return t;
    }
    return m;
  });
  // I edited a scene that they removed.
  for (const { id } of mine.scenes) if (find(base, id) && !find(theirs, id) && changedIn(mine, id) && !scenes.includes(id)) scenes.push(id);
  return { plan: { ...theirs, scenes: merged }, clash: { scenes, order } };
}

/** What is said and shown. Not the cues: those can be repaired without changing any fact. */
const content = (s: Scene) => JSON.stringify([s.kicker, s.narration.trim(), s.visual]);

/** What a fact check of `checked` still says about the plan as it is now. */
export function factsNow({ checked, findings }: { checked: Scene[]; findings: Finding[] }, now: Plan): NonNullable<StoryboardView['facts']> {
  const same = new Set(now.scenes.filter((s) => checked.some((c) => c.id === s.id && content(c) === content(s))).map((s) => s.id));
  return { findings: findings.filter((f) => same.has(f.sceneId)), current: same.size === now.scenes.length };
}

/** Takes back what the AI did, and keeps what the user typed since in the scenes it had left alone. */
export function undoChange(before: Plan, after: Plan, now: Plan): Plan {
  const scenes = before.scenes.map((scene) =>
    equal(scene, after.scenes.find((s) => s.id === scene.id)) ? (now.scenes.find((s) => s.id === scene.id) ?? scene) : scene,
  );
  return { ...before, scenes };
}

/** Everything on screen at once, for a still picture of the scene. */
export const everythingShown = (visual: Visual) => targetsFor(visual).map((targetId) => ({ targetId, action: 'reveal' as const, frame: 0 }));
