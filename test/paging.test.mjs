import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GotifyClient, GotifyError } from 'gotify-sdk';
import { fake, msg } from './helpers.mjs';

// Answers like Gotify: newest first, `limit` per page, `since` = smallest ID on the page.
function pager(ids, nextStyle, prefix = '') {
  return (u) => {
    const limit = Number(u.searchParams.get('limit') ?? 100);
    const since = Number(u.searchParams.get('since') ?? 0);
    const rest = ids.filter((id) => since === 0 || id < since);
    const page = rest.slice(0, limit);
    const more = rest.length > limit;
    const last = page[page.length - 1];
    const path = u.pathname.slice(prefix.length);
    const rel = `${path}?limit=${limit}&since=${last}`;
    return {
      paging: {
        size: page.length,
        limit,
        since: more ? last : 0,
        ...(more ? { next: nextStyle === 'v2' ? `http://internal:80${rel}` : rel } : {}),
      },
      messages: page.map((id) => msg(id)),
    };
  };
}

const ids = Array.from({ length: 23 }, (_, i) => 100 - i);

for (const style of ['v3', 'v2']) {
  test(`messages() walks every page with ${style} next URLs`, async () => {
    const { fetch, calls } = fake({ 'GET /message': pager(ids, style) });
    const c = new GotifyClient('https://example.com', { fetch, clientToken: 'C' });
    const got = [];
    for await (const m of c.messages({ pageSize: 10 })) got.push(m.id);
    assert.deepEqual(got, ids);
    assert.deepEqual(calls.map((x) => x.query), [{ limit: '10' }, { limit: '10', since: '91' }, { limit: '10', since: '81' }]);
    // never followed the server's next URL to another host
    assert.ok(calls.every((x) => x.url.startsWith('https://example.com/message')));
  });
}

test('messages() behind a subpath proxy, per app', async () => {
  // A proxy that strips /gotify makes Gotify 3 answer next=/application/2/message?..., without the prefix.
  const { fetch, calls } = fake({ 'GET /gotify/application/2/message': pager(ids, 'v3', '/gotify') });
  const c = new GotifyClient('https://example.com/gotify', { fetch, clientToken: 'C' });
  let n = 0;
  for await (const _ of c.messages({ appId: 2, pageSize: 20 })) n++;
  assert.equal(n, 23);
  assert.ok(calls.every((x) => x.path === '/gotify/application/2/message'));
});

test('messages() can stop early without fetching more pages', async () => {
  const { fetch, calls } = fake({ 'GET /message': pager(ids, 'v3') });
  const c = new GotifyClient('https://example.com', { fetch, clientToken: 'C' });
  for await (const m of c.messages({ pageSize: 5 })) if (m.id === 98) break;
  assert.equal(calls.length, 1);
});

test('messages() on an empty server', async () => {
  const { fetch } = fake({ 'GET /message': () => ({ paging: { size: 0, since: 0, limit: 100 }, messages: [] }) });
  const c = new GotifyClient('https://example.com', { fetch, clientToken: 'C' });
  for await (const _ of c.messages()) assert.fail('no messages expected');
});

test('messages() stops when paging does not move forward', async () => {
  const stuck = () => ({ paging: { size: 1, since: 50, limit: 1, next: '/message?limit=1&since=50' }, messages: [msg(50)] });
  const { fetch } = fake({ 'GET /message': stuck });
  const c = new GotifyClient('https://example.com', { fetch, clientToken: 'C' });
  const got = [];
  await assert.rejects(
    (async () => {
      for await (const m of c.messages({ pageSize: 1 })) got.push(m.id);
    })(),
    (e) => e instanceof GotifyError && /did not move forward/.test(e.message),
  );
  assert.deepEqual(got, [50, 50]);
});

test('messages() checks pageSize', async () => {
  const c = new GotifyClient('https://example.com', { fetch: async () => assert.fail(), clientToken: 'C' });
  await assert.rejects(c.messages({ pageSize: 0 }).next(), RangeError);
  await assert.rejects(c.messages({ pageSize: 201 }).next(), RangeError);
});
