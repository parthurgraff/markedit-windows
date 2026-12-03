import test from 'node:test';
import assert from 'node:assert/strict';
import { pairUp } from '../desktop/carry.mjs';

const from = pairs => pairs.map(pair => pair === null ? null : `${pair.from}${pair.exact ? '' : '~'}`);

test('unchanged items keep the element that is already on screen', () => {
  assert.deepEqual(from(pairUp(['a', 'b', 'c'], ['a', 'b', 'c'])), ['0', '1', '2']);
});

test('items are matched by key, not position, when something is added or removed', () => {
  assert.deepEqual(from(pairUp(['a', 'c'], ['a', 'b', 'c'])), ['0', null, '1']);
  assert.deepEqual(from(pairUp(['a', 'b', 'c'], ['c', 'a'])), ['2', '0']);
});

test('each shown item is used once, so repeated keys pair off in order', () => {
  assert.deepEqual(from(pairUp(['a', 'a'], ['a', 'a', 'a'])), ['0', '1', null]);
});

test('a changed item starts from nothing unless stale carry-over is allowed', () => {
  assert.deepEqual(from(pairUp(['a', 'b'], ['a', 'x'])), ['0', null]);
  assert.deepEqual(from(pairUp(['a', 'b'], ['a', 'x'], { allowStale: true })), ['0', '1~']);
});

test('stale carry-over applies only to an edit in place', () => {
  // A different number of items means one was added or removed: positions no longer line up.
  assert.deepEqual(from(pairUp(['a', 'b'], ['x', 'a', 'b'], { allowStale: true })), [null, '0', '1']);
  // The shown item in the same position is already taken by an exact match elsewhere.
  assert.deepEqual(from(pairUp(['a', 'b'], ['b', 'x'], { allowStale: true })), ['1', null]);
  assert.deepEqual(from(pairUp(['a', 'b'], ['x', 'a'], { allowStale: true })), [null, '0']);
});

test('nothing on screen and nothing wanted are both fine', () => {
  assert.deepEqual(pairUp([], ['a'], { allowStale: true }), [null]);
  assert.deepEqual(pairUp(['a'], [], { allowStale: true }), []);
});
