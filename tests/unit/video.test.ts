import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { newest, remember } from '@/components/video/latest-video';
import type { Plan } from '@/src/contracts/plan';
import { openSteps } from '@/src/contracts/project';
import { mergePlans } from '@/src/contracts/storyboard';
import { clock, spokenLength, type VideoState } from '@/src/contracts/video';
import { byteRange } from '@/src/http/range';

const plan = JSON.parse(readFileSync('tests/fixtures/water-cycle.plan.json', 'utf8')) as Plan;

it('reads the part of a file a player asks for', () => {
  expect(byteRange('bytes=0-', 100)).toEqual({ start: 0, end: 99 });
  expect(byteRange('bytes=10-19', 100)).toEqual({ start: 10, end: 19 });
  expect(byteRange('bytes=90-500', 100)).toEqual({ start: 90, end: 99 });
  expect(byteRange('bytes=-10', 100)).toEqual({ start: 90, end: 99 });
  for (const outside of ['bytes=100-', 'bytes=20-10', 'bytes=-0']) expect(byteRange(outside, 100)).toBe('invalid');
  for (const whole of [null, '', 'bytes=-', 'bytes=0-1,5-6', 'pages=1-2']) expect(byteRange(whole, 100)).toBeNull();
});

it('writes lengths the way the design does', () => {
  expect([clock(0), clock(64.9), clock(600)]).toEqual(['0:00', '1:04', '10:00']);
  expect([spokenLength(64.2), spokenLength(60), spokenLength(31.6)]).toEqual(['1 min 4 sec', '1 min', '32 sec']);
});

it('opens a step once there is something in it', () => {
  const video = { id: 'vid_1', seconds: 60, approved: false };
  expect(openSteps({ hasStoryboard: false, hasVideoStep: false, video: null })).toEqual(['idea']);
  expect(openSteps({ hasStoryboard: true, hasVideoStep: true, video })).toEqual(['idea', 'storyboard', 'video']);
  expect(openSteps({ hasStoryboard: true, hasVideoStep: true, video: { ...video, approved: true } })).toContain('publish');
  // An older version is scheduled, posted or in trouble, and the newer one is not approved yet.
  const none = { drafts: false, ready: true, scheduled: false, published: false, needsAttention: false };
  for (const flags of [{ ...none, scheduled: true }, { ...none, published: true }, { ...none, post: 'trouble' as const }]) {
    expect(openSteps({ hasStoryboard: true, hasVideoStep: true, video, flags })).toContain('publish');
  }
});

it('combines changes from the chat with storyboard edits, and names what both changed', () => {
  const edit = (p: Plan, i: number, kicker: string): Plan => ({ ...p, scenes: p.scenes.map((s, at) => (at === i ? { ...s, kicker } : s)) });
  const swap = (p: Plan): Plan => ({ ...p, scenes: [p.scenes[1]!, p.scenes[0]!, ...p.scenes.slice(2)] });
  const without = (p: Plan, i: number): Plan => ({ ...p, scenes: p.scenes.filter((_, at) => at !== i) });
  const none = { scenes: [], order: false };
  expect(mergePlans(plan, edit(plan, 0, 'A'), edit(plan, 1, 'B'))).toEqual({ plan: edit(edit(plan, 0, 'A'), 1, 'B'), clash: none });
  expect(mergePlans(plan, swap(plan), edit(plan, 1, 'B'))).toEqual({ plan: swap(edit(plan, 1, 'B')), clash: none });
  expect(mergePlans(plan, edit(plan, 1, 'B'), swap(plan))).toEqual({ plan: swap(edit(plan, 1, 'B')), clash: none });
  expect(mergePlans(plan, edit(plan, 0, 'A'), edit(plan, 0, 'A')).clash).toEqual(none);
  expect(mergePlans(plan, without(plan, 2), edit(plan, 0, 'A'))).toEqual({ plan: edit(without(plan, 2), 0, 'A'), clash: none });
  expect(mergePlans(plan, edit(plan, 0, 'A'), edit(plan, 0, 'B'))).toEqual({ plan: edit(plan, 0, 'B'), clash: { scenes: [plan.scenes[0]!.id], order: false } });
  expect(mergePlans(plan, swap(plan), without(plan, 2)).clash.order).toBe(true);
  // A removed scene that the other side edited is kept, and named; so is the other way round.
  expect(mergePlans(plan, without(plan, 2), edit(plan, 2, 'B'))).toEqual({ plan: edit(plan, 2, 'B'), clash: { scenes: [], order: true } });
  expect(mergePlans(plan, edit(plan, 2, 'A'), without(plan, 2)).clash.scenes).toEqual([plan.scenes[2]!.id]);
});

it('keeps what was seen last when the Back button brings old data', () => {
  const state = (asOf: number): VideoState => ({ asOf, video: null, job: null, failed: null, storyboard: 'same' });
  const [first, approved, reloaded] = [state(1), state(2), state(3)];
  expect(newest('prj_1', first)).toBe(first);
  remember('prj_1', approved);
  expect(newest('prj_1', first)).toBe(approved);
  expect(remember('prj_1', first)).toBe(approved);
  expect(newest('prj_1', reloaded)).toBe(reloaded);
  expect(newest('prj_2', first)).toBe(first);
});
