import { expect, it } from 'vitest';
import { cardStep, projectStatus, type ProjectView } from '@/src/contracts/project';
import { captionProblem, dateLabel, momentsOf, placeName, scheduleProblem, timeLabel } from '@/src/contracts/publish';

const iso = (times: number[]) => times.map((t) => new Date(t).toISOString());

it('knows what Instagram accepts in a caption', () => {
  const many = (mark: string, n: number) => Array.from({ length: n }, (_, i) => `${mark}a${i}`).join(' ');
  for (const fine of ['', 'x'.repeat(2200), many('#', 30), many('@', 20), `${many('@', 20)} me@example.com`]) expect(captionProblem(fine)).toBeNull();
  expect(captionProblem('x'.repeat(2201))).toBe('The caption is 1 character too long.');
  expect(captionProblem('x'.repeat(2202))).toContain('2 characters too long');
  expect(captionProblem(many('#', 31))).toContain('30 hashtags');
  expect(captionProblem(many('@', 21))).toContain('20 mentions');
});

it('turns a time on the clock into a moment, also when the clocks change', () => {
  expect(iso(momentsOf('2027-01-02T18:30', 'Asia/Kolkata'))).toEqual(['2027-01-02T13:00:00.000Z']);
  expect(iso(momentsOf('2027-07-01T00:15', 'Pacific/Auckland'))).toEqual(['2027-06-30T12:15:00.000Z']);
  expect(momentsOf('2027-03-14T02:30', 'America/New_York')).toEqual([]);
  expect(iso(momentsOf('2027-11-07T01:30', 'America/New_York'))).toEqual(['2027-11-07T05:30:00.000Z', '2027-11-07T06:30:00.000Z']);
  expect(iso(momentsOf('2027-11-07T12:00', 'America/New_York'))).toEqual(['2027-11-07T17:00:00.000Z']);
});

it('refuses times that cannot work', () => {
  const now = Date.parse('2027-01-02T12:00:00Z');
  const say = (local: string, at: string, timeZone = 'Asia/Kolkata') => scheduleProblem({ local, at, timeZone }, now);
  expect(say('2027-01-02T17:35', '2027-01-02T12:05:00Z')).toBeNull();
  expect(say('2027-01-02T17:34', '2027-01-02T12:04:00Z')).toContain('5 minutes');
  expect(say('2028-01-03T17:34', '2028-01-03T12:04:00Z')).toContain('next year');
  expect(say('2027-01-02T18:30', '2027-01-02T18:30:00Z')).toContain('again');
  expect(say('', '')).toContain('date');
  expect(say('2027-03-14T02:30', '2027-03-14T07:30:00Z', 'America/New_York')).toContain('does not exist');
  expect(say('2027-01-02T18:30', '2027-01-02T13:00:00Z', 'Mars/Base')).toContain('time zone');
});

it('writes dates the way the design does', () => {
  expect([dateLabel('2027-01-02T18:30'), dateLabel('2027-01-02T18:30', true)]).toEqual(['Saturday, 2 January', 'Saturday, 2 January 2027']);
  expect(['2027-01-02T18:30', '2027-01-02T00:05', '2027-01-02T12:00'].map(timeLabel)).toEqual(['6:30 pm', '12:05 am', '12:00 pm']);
  expect(['Asia/Kolkata', 'Asia/Calcutta', 'America/New_York'].map(placeName)).toEqual(['India', 'India', 'New York']);
});

it('opens the page a card is about', () => {
  const card = (flags: object, activeJobId: string | null = null, approved = true) => {
    const p = { activeJobId, video: { id: 'vid_1', seconds: 30, approved }, hasStoryboard: true, hasVideoStep: true, flags: { drafts: false, ready: true, scheduled: false, published: false, needsAttention: false, ...flags } } as ProjectView;
    return [projectStatus(p), cardStep(p)];
  };
  expect(card({})).toEqual(['ready', 'video']);
  expect(card({ scheduled: true })).toEqual(['scheduled', 'publish']);
  expect(card({ post: 'posting' })).toEqual(['posting', 'publish']);
  expect(card({ post: 'trouble' })).toEqual(['attention', 'publish']);
  expect(card({ published: true, needsAttention: true })).toEqual(['attention', 'video']);
  expect(card({ published: true })).toEqual(['published', 'publish']);
  // A newer version still has to be watched.
  expect(card({ published: true }, null, false)).toEqual(['published', 'video']);
  expect(card({ scheduled: true }, null, false)).toEqual(['scheduled', 'publish']);
  expect(card({ published: true }, 'job_1')).toEqual(['creating', 'video']);
});
