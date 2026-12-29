import './setup';
import { beforeEach, expect, it } from 'vitest';
import { database } from '@/src/db/client';
import { owned, type OwnedDoc } from '@/src/db/owned';

type Project = OwnedDoc & { title: string };
const a = owned<Project>({ ownerId: 'user-a' }, 'projects');
const b = owned<Project>({ ownerId: 'user-b' }, 'projects');

beforeEach(async () => {
  await database().collection('projects').deleteMany({});
  await a.insertOne({ _id: 'prj_a', title: 'A' });
  await b.insertOne({ _id: 'prj_b', title: 'B' });
});

it('shows each person only their own records, whatever the filter says', async () => {
  expect((await a.find({})).map((p) => p._id)).toEqual(['prj_a']);
  expect(await a.findOne({ _id: 'prj_b' })).toBeNull();
  expect(await a.findOne({ ownerId: 'user-b' })).toBeNull();
  expect((await a.find({ $or: [{ ownerId: 'user-b' }, { _id: 'prj_b' }] })).length).toBe(0);
});

it("cannot change or delete someone else's records", async () => {
  expect((await a.updateOne({ _id: 'prj_b' }, { $set: { title: 'hacked' } })).matchedCount).toBe(0);
  expect((await a.deleteOne({ _id: 'prj_b' })).deletedCount).toBe(0);
  expect((await b.findOne({ _id: 'prj_b' }))?.title).toBe('B');
});

it('cannot create records for someone else or give records away', async () => {
  await a.insertOne({ _id: 'prj_c', title: 'C', ownerId: 'user-b' } as never);
  expect(await b.findOne({ _id: 'prj_c' })).toBeNull();
  expect(() => a.updateOne({ _id: 'prj_a' }, { $set: { ownerId: 'user-b' } })).toThrow(/ownerId/);
  expect(() => a.updateOne({ _id: 'prj_a' }, { $rename: { title: 'ownerId' } })).toThrow(/ownerId/);
  expect(() => owned({ ownerId: '' }, 'projects')).toThrow();
});
