// Runtime smoke test for Deno and Bun (and Node). Uses the built ESM output and fake fetch/WebSocket.
import { GotifyClient, ElevationRequiredError } from '../dist/esm/index.js';

const json = (v, status = 200) => new Response(JSON.stringify(v), { status, headers: { 'content-type': 'application/json' } });

const seen = [];
const fetch = async (url, init) => {
  seen.push({ url, init });
  const path = new URL(url).pathname;
  if (path === '/g/message' && init.method === 'POST') return json({ id: 1, appid: 2, message: 'hi', title: 'x', priority: 5, date: '2026-12-01T00:00:00Z' });
  if (path === '/g/message') return json({ paging: { size: 1, since: 0, limit: 100 }, messages: [{ id: 1 }] });
  if (path === '/g/application/3') return json({ error: 'Forbidden', errorCode: 403, errorDescription: 'session not elevated, use basic auth or call /client:elevate' }, 403);
  return json({}, 404);
};

const c = new GotifyClient('https://example.com/g/', { fetch, appToken: 'A1', clientToken: 'C1' });
const m = await c.sendMessage({ message: 'hi', extras: { 'client::display': { contentType: 'text/plain' } } });
if (m.id !== 1 || seen[0].init.headers['x-gotify-key'] !== 'A1') throw new Error('bad send');

let n = 0;
for await (const _ of c.messages()) n++;
if (n !== 1) throw new Error('bad paging');

const err = await c.deleteApplication(3).catch((e) => e);
if (!(err instanceof ElevationRequiredError)) throw new Error('no elevation error: ' + err);

const sockets = [];
class WS {
  constructor(url) {
    this.url = url;
    sockets.push(this);
  }
  close() {}
}
const c2 = new GotifyClient('https://example.com', { fetch, clientToken: 'C1', WebSocket: WS });
const st = c2.stream();
sockets[0].onopen?.({});
const it = st[Symbol.asyncIterator]();
sockets[0].onmessage?.({ data: '{"id":5,"message":"live"}' });
const { value } = await it.next();
if (value.id !== 5 || sockets[0].url !== 'wss://example.com/stream?token=C1') throw new Error('bad stream');
st.close();
await st.closed;
console.log('ok');
