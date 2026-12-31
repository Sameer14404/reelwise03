import { createServer, type IncomingMessage } from 'node:http';
import type { AddressInfo } from 'node:net';

type Reply = { status?: number; body?: unknown; /** Closes the connection without an answer. */ silent?: boolean };
export type Call = { name: string; path: string; params: URLSearchParams; authorization?: string; bytes: number };

/** A stand-in for Meta on this computer. It answers in the shapes that Meta documents. */
export async function fakeMeta() {
  const meta = {
    url: '',
    calls: [] as Call[],
    accounts: [{ id: '17841400000000001', username: 'learnwithreelwise' }],
    /** What to answer instead of the normal answer, by call name. Used once each. */
    next: {} as Record<string, Reply[]>,
    /** The answers to "is it ready?", in order. The last one stays. */
    statuses: ['IN_PROGRESS', 'FINISHED'],
    /** Everything that became visible to the public. */
    online: [] as { id: string; caption: string; permalink: string; timestamp: string; container: string }[],
    names: () => meta.calls.map((c) => c.name),
    fail: (name: string, code: number, error_subcode?: number, status = 400) => (meta.next[name] ??= []).push({ status, body: { error: { message: 'secret text from Meta', code, error_subcode } } }),
    reset() {
      Object.assign(meta, { calls: [], next: {}, statuses: ['IN_PROGRESS', 'FINISHED'], online: [], accounts: [{ id: '17841400000000001', username: 'learnwithreelwise' }] });
    },
    close: () => new Promise((done) => (server.closeAllConnections(), server.close(done))),
  };
  let count = 0;
  const captions = new Map<string, string>();
  const read = async (request: IncomingMessage) => {
    const parts: Buffer[] = [];
    for await (const part of request) parts.push(part as Buffer);
    return Buffer.concat(parts);
  };
  const answer = (name: string, path: string, params: URLSearchParams): unknown => {
    const container = path.split('/').at(-1)!;
    if (name === 'token') return { access_token: 'fake-token-of-asha', token_type: 'bearer' };
    if (name === 'accounts') return { data: meta.accounts };
    if (name === 'create') {
      const id = `container${++count}`;
      captions.set(id, params.get('caption') ?? '');
      return { id, uri: `${meta.url}/ig-api-upload/v27.0/${id}` };
    }
    if (name === 'upload') return { success: true, message: 'Upload successful.' };
    if (name === 'status') {
      const online = meta.online.some((post) => post.container === container);
      return { id: container, status_code: online ? 'PUBLISHED' : meta.statuses.length > 1 ? meta.statuses.shift() : meta.statuses[0] };
    }
    if (name === 'link') return { id: container, permalink: meta.online.find((post) => post.id === container)?.permalink };
    if (name === 'list') return { data: meta.online };
    return {};
  };
  const nameOf = (method: string, path: string) =>
    path.endsWith('/oauth/access_token') ? 'token' : path.endsWith('/assigned_instagram_accounts') ? 'accounts' : path.startsWith('/ig-api-upload/') ? 'upload'
      : path.endsWith('/media_publish') ? 'publish' : path.endsWith('/media') ? (method === 'POST' ? 'create' : 'list') : path.includes('/media') ? 'link' : 'status';

  const server = createServer(async (request, response) => {
    const url = new URL(request.url!, meta.url);
    if (url.pathname === '/dialog/oauth') {
      // The person agrees at once.
      const back = new URL(url.searchParams.get('redirect_uri')!);
      back.search = new URLSearchParams({ code: 'fake-code', state: url.searchParams.get('state')! }).toString();
      return void response.writeHead(302, { Location: back.href }).end();
    }
    const body = await read(request);
    const name = nameOf(request.method!, url.pathname);
    const params = new URLSearchParams([...url.searchParams, ...(name === 'upload' ? [] : new URLSearchParams(body.toString()))]);
    meta.calls.push({ name, path: url.pathname, params, authorization: request.headers.authorization, bytes: body.length });
    const planned = meta.next[name]?.shift();
    let result: unknown = undefined;
    // An answer that gets lost says nothing about whether the post was made.
    if (name === 'publish' && (!planned || planned.silent)) {
      const container = params.get('creation_id')!;
      const id = `media${meta.online.length + 1}`;
      meta.online.push({ id, container, caption: captions.get(container) ?? '', permalink: `https://www.instagram.com/reel/${id}/`, timestamp: new Date().toISOString() });
      result = { id };
    }
    if (planned?.silent) return void request.socket.destroy();
    response.writeHead(planned?.status ?? 200, { 'Content-Type': 'application/json' }).end(JSON.stringify(planned?.body ?? result ?? answer(name, url.pathname, params)));
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  meta.url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return meta;
}
