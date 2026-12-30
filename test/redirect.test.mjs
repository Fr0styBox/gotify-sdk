import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GotifyClient, GotifyError } from 'gotify-sdk';
import { json } from './helpers.mjs';

// Records every request; answers from a "METHOD url" map.
function server(routes) {
  const calls = [];
  const fetch = async (url, init) => {
    calls.push({ url, method: init.method, headers: { ...init.headers }, redirect: init.redirect });
    const h = routes[`${init.method} ${url}`];
    return h ? h() : json({ ok: true });
  };
  return { fetch, calls };
}
const redirect = (status, location) => () => new Response('', { status, headers: { location } });

const creds = { appToken: 'Asecret', clientToken: 'Csecret', basicAuth: { username: 'admin', password: 'pw' } };

test('a redirect to another host is refused and nothing goes there', async () => {
  const { fetch, calls } = server({ 'GET https://push.example.com/current/user': redirect(302, 'https://evil.example.net/steal') });
  const c = new GotifyClient('https://push.example.com', { fetch, ...creds });
  await assert.rejects(c.currentUser(), (e) => {
    assert.ok(e instanceof GotifyError);
    assert.equal(e.status, 302);
    assert.match(e.message, /another origin/);
    assert.ok(!e.message.includes('steal'));
    return true;
  });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].redirect, 'manual');
});

test('a redirect to another port or scheme counts as another origin', async () => {
  for (const loc of ['https://push.example.com:8443/x', 'ftp://push.example.com/x', '//other.example.com/x']) {
    const { fetch, calls } = server({ 'POST https://push.example.com/message': redirect(307, loc) });
    const c = new GotifyClient('https://push.example.com', { fetch, ...creds });
    await assert.rejects(c.sendMessage({ message: 'x' }), /another origin/);
    assert.equal(calls.length, 1);
  }
});

test('http to https on the same host gets a hint', async () => {
  const { fetch } = server({ 'GET http://push.example.com/current/user': redirect(301, 'https://push.example.com/current/user') });
  const c = new GotifyClient('http://push.example.com', { fetch, ...creds });
  await assert.rejects(c.currentUser(), /redirects to https.*use that as the base URL/);
});

test('same-origin redirects are followed with the token; POST becomes GET on 303', async () => {
  const { fetch, calls } = server({
    'GET https://push.example.com/gotify/current/user': redirect(308, '/gotify/current/user/'),
    'GET https://push.example.com/gotify/current/user/': () => json({ id: 1, name: 'a', admin: false }),
    'POST https://push.example.com/gotify/message': redirect(303, '/gotify/done'),
  });
  const c = new GotifyClient('https://push.example.com/gotify', { fetch, ...creds });
  assert.equal((await c.currentUser()).id, 1);
  assert.equal(calls[1].headers['x-gotify-key'], 'Csecret');
  await c.sendMessage({ message: 'x' });
  assert.equal(calls[3].method, 'GET');
  assert.equal(calls[3].headers['content-type'], undefined);
});

test('a Location with credentials is refused', async () => {
  const { fetch } = server({ 'GET https://push.example.com/version': redirect(302, 'https://u:p@push.example.com/version') });
  const c = new GotifyClient('https://push.example.com', { fetch });
  await assert.rejects(c.version(), /user name or password/);
});

test('redirect loops stop', async () => {
  const { fetch, calls } = server({ 'GET https://push.example.com/version': redirect(302, '/version') });
  const c = new GotifyClient('https://push.example.com', { fetch });
  await assert.rejects(c.version(), /stopped after 5 redirects/);
  assert.equal(calls.length, 6);
});

test('a browser opaque redirect is an error, not a silent empty result', async () => {
  const fetch = async () => ({ status: 0, ok: false, type: 'opaqueredirect', headers: { get: () => null }, text: async () => '' });
  const c = new GotifyClient('https://push.example.com', { fetch, clientToken: 'C' });
  await assert.rejects(c.currentUser(), (e) => e instanceof GotifyError && e.status === 0 && /redirect/.test(e.message));
});
