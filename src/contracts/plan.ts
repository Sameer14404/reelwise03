import { z } from 'zod';

/**
 * The plan is the only thing the AI writes. It picks components from a fixed
 * registry and fills in their text; it never writes code, layout or timing.
 */

export const idSchema = z
  .string()
  .regex(/^[a-z][a-z0-9-]{0,49}$/, 'use a lowercase id like "step-1"');

const text = (max: number) => z.string().trim().min(1).max(max);

export const titleVisual = z
  .object({ component: z.literal('title'), heading: text(60), subheading: text(80).optional() })
  .strict();

export const bigStatVisual = z
  .object({
    component: z.literal('bigStat'),
    value: z.number().finite().min(0).max(1e9),
    prefix: z.string().max(4).optional(),
    suffix: z.string().max(6).optional(),
    label: text(60),
  })
  .strict();

export const flowVisual = z
  .object({
    component: z.literal('flow'),
    steps: z.array(z.object({ id: idSchema, label: text(24) }).strict()).min(2).max(5),
  })
  .strict();

const comparisonSide = z
  .object({ heading: text(22), points: z.array(text(28)).min(1).max(3) })
  .strict();

export const comparisonVisual = z
  .object({ component: z.literal('comparison'), left: comparisonSide, right: comparisonSide })
  .strict();

export const listVisual = z
  .object({
    component: z.literal('list'),
    heading: text(40),
    items: z.array(z.object({ id: idSchema, label: text(32) }).strict()).min(2).max(5),
  })
  .strict();

export const takeawayVisual = z
  .object({ component: z.literal('takeaway'), text: text(90) })
  .strict();

export const visualSchema = z.discriminatedUnion('component', [
  titleVisual,
  bigStatVisual,
  flowVisual,
  comparisonVisual,
  listVisual,
  takeawayVisual,
]);

export const eventSchema = z
  .object({
    targetId: z.string().min(1).max(50),
    action: z.enum(['reveal', 'emphasize']),
    cue: z.object({ phrase: text(150), occurrence: z.number().int().min(1).max(20) }).strict(),
    offsetMs: z.number().int().min(-500).max(500).default(0),
  })
  .strict();

export const sceneSchema = z
  .object({
    id: idSchema,
    kicker: text(35),
    narration: z.string().trim().min(20).max(1400),
    visual: visualSchema,
    events: z.array(eventSchema).max(20),
  })
  .strict();

export const planSchema = z
  .object({
    schemaVersion: z.literal(1),
    title: text(100),
    audience: z.string().max(200),
    learningObjective: text(500),
    voicePreset: z.string().min(1).max(64),
    scenes: z.array(sceneSchema).min(3).max(10),
  })
  .strict();

export type Visual = z.infer<typeof visualSchema>;
export type PlanEvent = z.infer<typeof eventSchema>;
export type Scene = z.infer<typeof sceneSchema>;
export type Plan = z.infer<typeof planSchema>;

/** Element ids an event may target in each component. */
export function targetsFor(visual: Visual): string[] {
  switch (visual.component) {
    case 'title':
      return visual.subheading ? ['heading', 'subheading'] : ['heading'];
    case 'bigStat':
      return ['value', 'label'];
    case 'flow':
      return visual.steps.map((s) => s.id);
    case 'comparison':
      return ['left', 'right'];
    case 'list':
      return ['heading', ...visual.items.map((i) => i.id)];
    case 'takeaway':
      return ['text'];
  }
}

/** Character index of the nth (1-based) case-insensitive occurrence of phrase, or -1. */
export function findPhrase(narration: string, phrase: string, occurrence: number): number {
  const hay = narration.toLowerCase();
  const needle = phrase.toLowerCase();
  let from = 0;
  for (let n = 1; ; n++) {
    const at = hay.indexOf(needle, from);
    if (at < 0) return -1;
    if (n === occurrence) return at;
    from = at + 1;
  }
}

/** Checks a schema can't express: unique ids, valid event targets, cues that exist in the narration. */
export function validatePlanSemantics(plan: Plan): string[] {
  const issues: string[] = [];
  const sceneIds = new Set<string>();
  for (const scene of plan.scenes) {
    const where = `scene "${scene.id}"`;
    if (sceneIds.has(scene.id)) issues.push(`${where}: duplicate scene id`);
    sceneIds.add(scene.id);

    const targets = targetsFor(scene.visual);
    if (new Set(targets).size !== targets.length) issues.push(`${where}: duplicate element ids`);

    for (const event of scene.events) {
      if (!targets.includes(event.targetId)) {
        issues.push(`${where}: event targets "${event.targetId}", allowed: ${targets.join(', ')}`);
      }
      if (findPhrase(scene.narration, event.cue.phrase, event.cue.occurrence) < 0) {
        issues.push(
          `${where}: cue "${event.cue.phrase}" (occurrence ${event.cue.occurrence}) is not in the narration`,
        );
      }
    }
  }
  return issues;
}

export type ParseResult = { ok: true; plan: Plan } | { ok: false; issues: string[] };

export function parsePlan(input: unknown): ParseResult {
  const parsed = planSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      issues: parsed.error.issues.map((i) => `${i.path.join('.') || '(root)'}: ${i.message}`),
    };
  }
  const issues = validatePlanSemantics(parsed.data);
  return issues.length ? { ok: false, issues } : { ok: true, plan: parsed.data };
}
