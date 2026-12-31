import 'server-only';
import { createHash, randomBytes } from 'node:crypto';
import { takeAttempt } from '../auth/rate-limit';
import { configStatus } from '../config/env';
import type { Outcome } from '../contracts/publish';
import { owned, type OwnedDoc } from '../db/owned';
import { exchangeCode, InstagramError, listAccounts, loginUrl } from '../providers/instagram';
import { connections, saveConnection } from './connection';
import type { OwnerContext } from './context';
import { DomainError } from './errors';
import { dismissFailures, recheckSchedules, stopSchedules, unsettledPost } from './posts';
import { projects } from './projects';

/** Proof that an answer from Meta belongs to a sign-in that this person started. Only its hash is stored, and it works once. */
type OauthState = OwnedDoc & { schemaVersion: 1; projectId: string | null; expiresAt: Date; createdAt: Date };
export const STATE_SECONDS = 10 * 60;
const states = (owner: OwnerContext) => owned<OauthState>(owner, 'oauthStates');
const hash = (state: string) => createHash('sha256').update(state).digest('hex');

const refuseWhilePosting = async (owner: OwnerContext) => {
  const post = await unsettledPost(owner);
  if (!post) return;
  const title = (await projects(owner).findOne({ _id: post.projectId }))?.title;
  const name = title ? `“${title}”` : 'A video';
  const why = post.state === 'unknown' ? `${name} may or may not be on Instagram. Open its Publish step and answer the question there first.` : `${name} is being posted right now. Wait until it is finished, then try again.`;
  throw new DomainError('CONNECTION_BUSY', 409, why, true);
};

/** `state` goes into a cookie too, so only the browser that started can finish. */
export async function startConnect(owner: OwnerContext, projectId?: string): Promise<{ url: string; state: string }> {
  if (!configStatus().instagram) throw new DomainError('INTEGRATION_UNAVAILABLE', 503, 'Instagram is not set up in Reelwise yet. You can still download the video.');
  await takeAttempt('connect:owner', owner.ownerId);
  const state = randomBytes(32).toString('base64url');
  const now = new Date();
  await states(owner).insertOne({ _id: hash(state), schemaVersion: 1, projectId: projectId ?? null, expiresAt: new Date(now.getTime() + STATE_SECONDS * 1000), createdAt: now });
  return { url: loginUrl(state), state };
}

type Answer = { state: string | null; code: string | null; cookie: string | undefined };
/** The person comes back from Meta. Whatever happened, they get a page that says so. */
export async function finishConnect(owner: OwnerContext, { state, code, cookie }: Answer): Promise<{ projectId: string | null; outcome: Outcome }> {
  const started = state ? await states(owner).findOne({ _id: hash(state) }) : null;
  const projectId = started?.projectId ?? null;
  const once = started && (await states(owner).deleteOne({ _id: started._id })).deletedCount === 1;
  if (!once || cookie !== state || started.expiresAt.getTime() < Date.now()) return { projectId, outcome: 'expired' };
  if (!code) return { projectId, outcome: 'cancelled' };
  try {
    return { projectId, outcome: await connect(owner, code) };
  } catch (e) {
    if (!(e instanceof InstagramError)) throw e;
    console.error(`Connecting failed: ${e.message}`);
    return { projectId, outcome: 'failed' };
  }
}

async function connect(owner: OwnerContext, code: string): Promise<Outcome> {
  const token = await exchangeCode(code);
  const shared = await listAccounts(token);
  if (!shared.length) return 'empty';
  const old = await connections(owner).findOne({});
  const same = shared.find(({ id }) => id === old?.account?.id);
  const account = same ?? (shared.length === 1 ? shared[0]! : null);
  if (!same && (await unsettledPost(owner))) return 'busy';
  try {
    await saveConnection(owner, token, account, shared);
  } catch (e) {
    if ((e as { code?: number }).code === 11000) return 'taken';
    throw e;
  }
  if (!same) await stopSchedules(owner);
  await dismissFailures(owner, { kind: 'signin' });
  await recheckSchedules(owner);
  // With several accounts the person should see which one is used.
  return account && (shared.length === 1 || old?.expired) ? 'connected' : 'choose';
}

export async function chooseAccount(owner: OwnerContext, accountId: string): Promise<void> {
  const connection = await connections(owner).findOne({});
  const account = connection?.choices.find(({ id }) => id === accountId);
  if (!account) throw new DomainError('RECONNECT_REQUIRED', 409, 'This account is no longer shared with Reelwise. Connect again.');
  if (connection!.account?.id === accountId) return;
  await refuseWhilePosting(owner);
  try {
    await connections(owner).updateOne({ _id: connection!._id }, { $set: { account, updatedAt: new Date() } });
  } catch (e) {
    if ((e as { code?: number }).code === 11000) throw new DomainError('ACCOUNT_TAKEN', 409, 'This Instagram account cannot be connected here. Choose another one.');
    throw e;
  }
  await stopSchedules(owner, accountId);
}

export async function disconnect(owner: OwnerContext): Promise<void> {
  await refuseWhilePosting(owner);
  await connections(owner).deleteMany({});
  await stopSchedules(owner);
}
