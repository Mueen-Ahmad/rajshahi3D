import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildVisitorEndpoint,
  formatVisitorCount,
  parseVisitorResponse,
} from './visitorCounter.ts';

test('buildVisitorEndpoint uses hit for new sessions and get for returning sessions', () => {
  assert.equal(
    buildVisitorEndpoint(false, 'demo-ns', 'visits'),
    'https://abacus.jasoncameron.dev/hit/demo-ns/visits'
  );
  assert.equal(
    buildVisitorEndpoint(true, 'demo-ns', 'visits'),
    'https://abacus.jasoncameron.dev/get/demo-ns/visits'
  );
});

test('parseVisitorResponse accepts non-negative finite numbers only', () => {
  assert.equal(parseVisitorResponse({ value: 42 }), 42);
  assert.equal(parseVisitorResponse({ value: 0 }), 0);
  assert.equal(parseVisitorResponse({ value: 19.8 }), 19);
  assert.equal(parseVisitorResponse({ value: -1 }), null);
  assert.equal(parseVisitorResponse({ value: '42' }), null);
  assert.equal(parseVisitorResponse({ value: Number.NaN }), null);
  assert.equal(parseVisitorResponse(null), null);
  assert.equal(parseVisitorResponse({}), null);
});

test('formatVisitorCount formats loading, valid counts, and errors accurately', () => {
  assert.equal(formatVisitorCount(null, 'loading'), '...');
  assert.equal(formatVisitorCount(1234, 'ok'), '1,234');
  assert.equal(formatVisitorCount(7, 'ok'), '7');
  assert.equal(formatVisitorCount(null, 'error'), '—');
  assert.equal(formatVisitorCount(10, 'error'), '—');
});
