import 'server-only';
import { ObjectId } from 'mongodb';
import { z } from 'zod';
import { newId } from '../contracts/ids';
import { database } from '../db/client';
import { createAuth } from './auth';

/** The approved-email list. An account can sign in only while its entry is enabled and linked. */
export type InternalAccess = {
  _id: string;
  schemaVersion: 1;
  normalizedEmail: string;
  enabled: boolean;
  provisionedUserId?: string;
  provisioningState: 'pending' | 'active' | 'disabled';
  operatorRef: string;
  createdAt: Date;
  updatedAt: Date;
};

export const accessList = () => database().collection<InternalAccess>('internalAccess');

/** Trim and lowercase only. Dots and plus-tags are kept: they can be different mailboxes. */
export const normalizeEmail = (email: string) => email.trim().toLowerCase();

export async function hasAccess(userId: string): Promise<boolean> {
  return (await accessList().findOne({ provisionedUserId: userId, enabled: true, provisioningState: 'active' })) !== null;
}

/** Safe to run again after a failure: it finishes the same account instead of making a second one. */
export async function provisionUser(input: { email: string; name: string; password: string; operatorRef: string }) {
  const email = z.string().email().max(254).parse(normalizeEmail(input.email));
  const now = new Date();
  const existing = await accessList().findOne({ normalizedEmail: email });
  if (existing?.provisioningState === 'active') throw new Error(`${email} already has an account`);
  if (existing?.provisioningState === 'disabled') throw new Error(`${email} is disabled. Use the enable command.`);
  await accessList().updateOne(
    { normalizedEmail: email },
    {
      $setOnInsert: {
        _id: newId('acc'),
        schemaVersion: 1,
        enabled: false,
        provisioningState: 'pending',
        operatorRef: input.operatorRef,
        createdAt: now,
        updatedAt: now,
      },
    },
    { upsert: true },
  );

  const auth = createAuth({ allowSignUp: true });
  const { internalAdapter } = await auth.$context;
  const unfinished = await internalAdapter.findUserByEmail(email);
  if (unfinished) {
    // An earlier run stopped half way. The password typed now is the one that must work.
    await changePassword(unfinished.user.id, input.password);
  } else {
    await auth.api.signUpEmail({ body: { email, name: input.name, password: input.password } });
  }
  // Look the account up again: sign-up answers duplicates with a made-up id.
  const found = await internalAdapter.findUserByEmail(email);
  if (!found) throw new Error('The account was not created. Run the command again.');
  await accessList().updateOne(
    { normalizedEmail: email },
    { $set: { enabled: true, provisioningState: 'active', provisionedUserId: found.user.id, updatedAt: new Date() } },
  );
  return found.user.id;
}

/** Disabling also signs the person out everywhere. */
export async function setAccess(emailInput: string, enabled: boolean) {
  const email = normalizeEmail(emailInput);
  const entry = await accessList().findOneAndUpdate(
    { normalizedEmail: email, provisionedUserId: { $type: 'string' } },
    { $set: { enabled, provisioningState: enabled ? 'active' : 'disabled', updatedAt: new Date() } },
  );
  if (!entry?.provisionedUserId) throw new Error(`${email} has no account`);
  if (!enabled) await revokeSessions(entry.provisionedUserId);
}

/** Operator-assisted recovery: there is no public password reset. */
export async function setPassword(emailInput: string, password: string) {
  const { internalAdapter } = await createAuth().$context;
  const found = await internalAdapter.findUserByEmail(normalizeEmail(emailInput));
  if (!found) throw new Error(`${emailInput} has no account`);
  await changePassword(found.user.id, password);
}

async function changePassword(userId: string, password: string) {
  if (password.length < 12 || password.length > 128) throw new Error('The password must have 12 to 128 characters');
  const { internalAdapter, password: hasher } = await createAuth().$context;
  await internalAdapter.updatePassword(userId, await hasher.hash(password));
  await revokeSessions(userId);
}

async function revokeSessions(userId: string) {
  await (await createAuth().$context).internalAdapter.deleteUserSessions(userId);
  // Fail loudly if a library update ever changes how sessions are stored.
  const left = await database().collection('session').countDocuments({ userId: { $in: [userId, new ObjectId(userId)] as never[] } });
  if (left) throw new Error('Some sessions could not be ended');
}
