import 'dotenv/config';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { createServer } from 'node:https';

/**
 * Meta only sends people back to an https:// address, and the app on this computer runs on http://localhost.
 * This answers on https://localhost:3443, only on this computer, and passes the person on to the app. Nothing else.
 */
const PORT = 3443;
const PATH = '/api/instagram/callback';
const app = new URL(process.env.BETTER_AUTH_URL || 'http://localhost:3000').origin;
const [dir, key, cert] = ['data/https', 'data/https/key.pem', 'data/https/cert.pem'];
if (!existsSync(cert)) {
  mkdirSync(dir, { recursive: true });
  execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '825', '-subj', '/CN=localhost', '-addext', 'subjectAltName=DNS:localhost', '-keyout', key, '-out', cert], { stdio: 'ignore' });
}
createServer({ key: readFileSync(key), cert: readFileSync(cert) }, (request, response) => {
  const url = new URL(request.url ?? '/', app);
  if (request.method !== 'GET' || url.pathname !== PATH) return void response.writeHead(404).end();
  response.writeHead(303, { Location: `${app}${PATH}${url.search}`, 'Referrer-Policy': 'no-referrer', 'Cache-Control': 'no-store' }).end();
}).listen(PORT, '127.0.0.1', () => console.log(`Ready. Redirect URL for the Meta app and for INSTAGRAM_REDIRECT_URL in .env:\nhttps://localhost:${PORT}${PATH}`));
