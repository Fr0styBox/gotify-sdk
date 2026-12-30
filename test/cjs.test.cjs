const { test } = require('node:test');
const assert = require('node:assert/strict');
const gotify = require('gotify-sdk');
const esm = import('gotify-sdk');

test('require and import resolve to working builds', async () => {
  const c = new gotify.GotifyClient('https://example.com', {
    fetch: async () => new Response('{"version":"3.2.0","commit":"x","buildDate":"y"}'),
  });
  assert.equal((await c.version()).version, '3.2.0');
  assert.ok(new gotify.ElevationRequiredError(403, 'x') instanceof gotify.GotifyError);
  const m = await esm;
  assert.equal(typeof m.GotifyClient, 'function');
  assert.deepEqual(Object.keys(m).sort(), Object.keys(gotify).filter((k) => k !== 'default').sort());
});
