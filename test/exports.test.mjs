import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as mod from 'gotify-sdk';

test('public exports', () => {
  assert.deepEqual(Object.keys(mod).sort(), [
    'ElevationRequiredError',
    'ForbiddenError',
    'GotifyClient',
    'GotifyError',
    'GotifyStream',
    'NotFoundError',
    'UnauthorizedError',
    'isNotFound',
  ]);
});

test('error classes keep their names and hierarchy', () => {
  const e = new mod.ElevationRequiredError(403, 'm', { body: { error: 'Forbidden', errorCode: 403, errorDescription: 'session not elevated' } });
  assert.equal(e.name, 'ElevationRequiredError');
  assert.ok(e instanceof mod.ForbiddenError && e instanceof mod.GotifyError && e instanceof Error);
  assert.equal(e.description, 'session not elevated');
});
