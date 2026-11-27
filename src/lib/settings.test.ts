// Run with npm test. A wrong value in the host's settings must fall back, never throw.
import test from 'node:test';
import assert from 'node:assert/strict';
import { port, tls } from './settings.ts';

test('ports: numbers pass, anything else falls back', () => {
  assert.equal(port('3307', 3306, 'P'), 3307);
  assert.equal(port(' 465 ', 587, 'P'), 465);
  for (const bad of [undefined, '', '  ', 'abc', '0', '70000', '33.5', 'true']) assert.equal(port(bad, 3306, 'P'), 3306, String(bad));
});
test('database TLS: the three words, empty is off, anything else is the safe choice', () => {
  for (const v of ['off', 'verify', 'encrypt']) assert.equal(tls(v), v);
  assert.equal(tls('OFF'), 'off');
  assert.equal(tls(undefined), 'off');
  assert.equal(tls(''), 'off');
  assert.equal(tls('true'), 'verify');
  assert.equal(tls('yes'), 'verify');
});
