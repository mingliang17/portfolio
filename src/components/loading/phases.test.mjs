// Tests for the loading screen's life cycle and gate store.
import test from 'node:test';
import assert from 'node:assert/strict';
import { nextPhase, isVisible, isDone } from './phases.js';
import { holdLoading, getHolds, subscribe } from './loadingGate.js';

const run = (start, events) => events.reduce(nextPhase, start);

test('a normal load: up, shown, down, spin, spun, gone', () => {
  assert.equal(run('hidden', ['up']), 'pending');
  assert.equal(run('hidden', ['up', 'show']), 'loading');
  assert.equal(run('hidden', ['up', 'show', 'down']), 'ready');
  assert.equal(run('hidden', ['up', 'show', 'down', 'spin']), 'spinning');
  assert.equal(run('hidden', ['up', 'show', 'down', 'spin', 'spun']), 'leaving');
  assert.equal(run('hidden', ['up', 'show', 'down', 'spin', 'spun', 'gone']), 'hidden');
});

test('a load that finishes before the screen is worth showing never shows one', () => {
  const phases = ['up', 'down'].reduce((acc, e) => [...acc, nextPhase(acc.at(-1), e)], ['hidden']);
  assert.deepEqual(phases, ['hidden', 'pending', 'hidden']);
  assert.ok(!phases.some(isVisible) || phases.every((p) => !isVisible(p)));
  assert.equal(run('hidden', ['up', 'down', 'show']), 'hidden', 'a late timer does nothing');
});

test('another load starting right after the last finished keeps the globe waiting instead of spinning', () => {
  assert.equal(run('hidden', ['up', 'show', 'down', 'up']), 'loading');
  assert.equal(run('hidden', ['up', 'show', 'down', 'up', 'down', 'spin']), 'spinning');
});

test('a new load during the spin or the fade brings the globe back', () => {
  assert.equal(run('hidden', ['up', 'show', 'down', 'spin', 'up']), 'loading');
  assert.equal(run('hidden', ['up', 'show', 'down', 'spin', 'spun', 'up']), 'loading');
  assert.equal(run('hidden', ['up', 'show', 'down', 'spin', 'spun', 'up', 'down', 'spin', 'spun', 'gone']), 'hidden');
});

test('stray events are ignored', () => {
  for (const e of ['down', 'show', 'spin', 'spun', 'gone', 'nonsense']) assert.equal(nextPhase('hidden', e), 'hidden');
  assert.equal(nextPhase('loading', 'spin'), 'loading'); // cannot spin before everything is loaded
  assert.equal(nextPhase('loading', 'up'), 'loading');
});

test('what is on show, and when the globe should be spinning', () => {
  assert.deepEqual(['hidden', 'pending', 'loading', 'ready', 'spinning', 'leaving'].map(isVisible), [false, false, true, true, true, true]);
  assert.deepEqual(['loading', 'ready', 'spinning', 'leaving'].map(isDone), [false, false, true, true]);
});

test('the gate store counts holds, tells listeners, and ignores a double release', () => {
  const seen = [];
  const off = subscribe(() => seen.push(getHolds()));
  const a = holdLoading();
  const b = holdLoading();
  assert.equal(getHolds(), 2);
  a(); a(); // the second release does nothing
  assert.equal(getHolds(), 1);
  b();
  assert.equal(getHolds(), 0);
  assert.deepEqual(seen, [1, 2, 1, 0]);
  off();
  holdLoading()();
  assert.deepEqual(seen, [1, 2, 1, 0], 'unsubscribed listeners hear nothing');
});
