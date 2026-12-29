import 'dotenv/config';
import { userInfo } from 'node:os';
import { accessList, provisionUser, setAccess, setPassword } from '../src/auth/access';
import { mongoClient } from '../src/db/client';
import { ensureIndexes } from '../src/db/indexes';

const HELP = `
Who can sign in to Reelwise

  npm run users -- add you@example.com "Your Name"    Approve an email and create its account
  npm run users -- password you@example.com           Set a new password and sign out everywhere
  npm run users -- disable you@example.com            Block sign-in and sign out everywhere
  npm run users -- enable you@example.com             Allow sign-in again
  npm run users -- list
`;

/** Reads a password without showing it. It is never printed or logged. */
function askHidden(question: string): Promise<string> {
  const { stdin, stdout } = process;
  if (!stdin.isTTY) throw new Error('Run this in a terminal, so the password can be typed privately.');
  stdout.write(question);
  stdin.setRawMode(true);
  stdin.resume();
  stdin.setEncoding('utf8');
  return new Promise((resolve, reject) => {
    let typed = '';
    const done = () => {
      stdin.setRawMode(false);
      stdin.pause();
      stdin.off('data', onData);
      stdout.write('\n');
    };
    const onData = (chunk: string) => {
      for (const c of chunk) {
        if (c === '\r' || c === '\n') return done(), resolve(typed);
        if (c === '\u0003') return done(), reject(new Error('Cancelled'));
        if (c === '\u007f' || c === '\b') typed = [...typed].slice(0, -1).join('');
        else if (c >= ' ') typed += c;
      }
    };
    stdin.on('data', onData);
  });
}

async function newPassword() {
  const password = await askHidden('New password (at least 12 characters, not shown): ');
  if (password.length < 12 || password.length > 128) throw new Error('The password must have 12 to 128 characters');
  if ((await askHidden('Type it again: ')) !== password) throw new Error('The passwords do not match');
  return password;
}

async function main() {
  const [command, email, name] = process.argv.slice(2);
  if (command === 'list') {
    const entries = await accessList().find().sort({ normalizedEmail: 1 }).toArray();
    for (const e of entries) console.log(`${e.enabled ? 'can sign in ' : 'blocked     '} ${e.normalizedEmail} (${e.provisioningState})`);
    if (!entries.length) console.log('Nobody yet.');
    return;
  }
  if (!command || !email || !['add', 'password', 'enable', 'disable'].includes(command)) return console.log(HELP);
  await ensureIndexes();
  if (command === 'add') {
    if (!name) throw new Error('Add a name: npm run users -- add you@example.com "Your Name"');
    await provisionUser({ email, name, password: await newPassword(), operatorRef: userInfo().username });
    console.log(`${email} can now sign in.`);
  } else if (command === 'password') {
    await setPassword(email, await newPassword());
    console.log('Password changed. Old sessions have ended.');
  } else {
    await setAccess(email, command === 'enable');
    console.log(`${email} ${command === 'enable' ? 'can sign in again' : 'is blocked and signed out'}.`);
  }
}

main()
  .catch((e: unknown) => {
    console.error(`\nError: ${e instanceof Error ? e.message.replace(/\/\/[^@\s]*@/g, '//***@') : 'unknown'}`);
    process.exitCode = 1;
  })
  .finally(() => mongoClient().close());
