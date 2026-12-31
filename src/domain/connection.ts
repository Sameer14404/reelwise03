import 'server-only';
import { seal, unseal } from '../auth/secret-box';
import { configStatus } from '../config/env';
import { newId } from '../contracts/ids';
import type { ConnectionView, InstagramAccount } from '../contracts/publish';
import { owned, type OwnedDoc } from '../db/owned';
import type { OwnerContext } from './context';

/** One per person. `account` is where videos go; it is null while the person still has to pick one of `choices`. */
export type Connection = OwnedDoc & {
  schemaVersion: 1;
  account: InstagramAccount | null;
  choices: InstagramAccount[];
  /** Encrypted. Never leaves the server and never goes into a log. */
  token: string;
  /** Instagram no longer accepts the token. */
  expired: boolean;
  createdAt: Date;
  updatedAt: Date;
};

export const connections = (owner: OwnerContext) => owned<Connection>(owner, 'instagramConnections');
const place = (ownerId: string, id: string) => `instagram:${ownerId}:${id}`;

export async function readConnection(owner: OwnerContext): Promise<ConnectionView> {
  const found = configStatus().instagram ? await connections(owner).findOne({}) : 'off';
  if (!found || found === 'off') return { state: found ? 'off' : 'none', account: null, choices: [] };
  const { account, choices, expired } = found;
  return { state: expired ? 'expired' : account ? 'connected' : 'choose', account, choices };
}

/** `sealed` tells this login apart from a later one. Null when this account is not connected or needs a new sign-in. */
export async function tokenFor(owner: OwnerContext, accountId: string): Promise<{ token: string; sealed: string } | null> {
  const found = await connections(owner).findOne({ 'account.id': accountId, expired: false });
  const token = found && unseal(found.token, place(owner.ownerId, found._id));
  if (found && !token) await markExpired(owner, found.token);
  return token ? { token, sealed: found!.token } : null;
}

export const markExpired = (owner: OwnerContext, sealed: string) => connections(owner).updateOne({ token: sealed }, { $set: { expired: true, updatedAt: new Date() } });

export async function saveConnection(owner: OwnerContext, token: string, account: InstagramAccount | null, choices: InstagramAccount[]): Promise<void> {
  const old = await connections(owner).findOne({});
  const _id = old?._id ?? newId('igc');
  const now = new Date();
  const fields = { account, choices, token: seal(token, place(owner.ownerId, _id)), expired: false, updatedAt: now };
  if (old) await connections(owner).updateOne({ _id }, { $set: fields });
  else await connections(owner).insertOne({ _id, schemaVersion: 1, ...fields, createdAt: now });
}
