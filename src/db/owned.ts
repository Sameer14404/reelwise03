import 'server-only';
import type { Collection, Filter, FindOptions, OptionalUnlessRequiredId, UpdateFilter, WithId } from 'mongodb';
import type { OwnerContext } from '../domain/context';
import { database } from './client';
import type { CollectionName } from './collections';

export type OwnedDoc = { _id: string; ownerId: string };

/**
 * The only way app code should reach a collection that holds someone's content.
 * Every read and write is limited to the owner, whatever filter is passed in.
 */
export function owned<T extends OwnedDoc>({ ownerId }: OwnerContext, name: CollectionName) {
  if (!ownerId) throw new Error('owned() needs an owner');
  const collection = database().collection(name) as unknown as Collection<T>;
  const mine = (filter: Filter<T>) => ({ $and: [filter, { ownerId }] }) as unknown as Filter<T>;

  return {
    findOne: (filter: Filter<T>) => collection.findOne(mine(filter)),
    find: (filter: Filter<T>, options?: FindOptions): Promise<WithId<T>[]> => collection.find(mine(filter), options).toArray(),
    insertOne: (doc: Omit<T, 'ownerId'>) => collection.insertOne({ ...doc, ownerId } as unknown as OptionalUnlessRequiredId<T>),
    updateOne: (filter: Filter<T>, change: UpdateFilter<T>) => {
      const touched = Object.values(change).flatMap((fields) => Object.entries(fields as object).flat());
      if (touched.includes('ownerId')) throw new Error('ownerId cannot be changed');
      return collection.updateOne(mine(filter), change);
    },
    deleteOne: (filter: Filter<T>) => collection.deleteOne(mine(filter)),
    deleteMany: (filter: Filter<T>) => collection.deleteMany(mine(filter)),
  };
}
