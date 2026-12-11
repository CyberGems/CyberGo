import assert from 'node:assert/strict';
import test from 'node:test';
import { nextSelection } from './useListSelection';

const ids = ['a', 'b', 'c', 'd'];

test('a plain pick replaces the selection and moves the anchor', () => {
  assert.deepEqual(nextSelection(ids, ['a', 'b'], 'c', false, false, 'a'), { selection: ['c'], anchor: 'c' });
});

test('an additive pick toggles the row in and out', () => {
  assert.deepEqual(nextSelection(ids, ['a', 'b'], 'c', true, false, 'a'), { selection: ['a', 'b', 'c'], anchor: 'c' });
  assert.deepEqual(nextSelection(ids, ['a', 'b'], 'b', true, false, 'a'), { selection: ['a'], anchor: 'b' });
});

test('a range goes from the anchor to the row, forwards and backwards', () => {
  assert.deepEqual(nextSelection(ids, ['a'], 'c', false, true, 'a'), { selection: ['a', 'b', 'c'], anchor: 'a' });
  assert.deepEqual(nextSelection(ids, ['d'], 'b', false, true, 'd'), { selection: ['b', 'c', 'd'], anchor: 'd' });
});

test('a range keeps the anchor so the next range grows from the same place', () => {
  const first = nextSelection(ids, ['b'], 'd', false, true, 'b');
  const second = nextSelection(ids, first.selection, 'a', false, true, first.anchor);
  assert.deepEqual(second.selection, ['a', 'b']);
});

test('a range without a usable anchor falls back to a plain pick', () => {
  assert.deepEqual(nextSelection(ids, ['a'], 'c', false, true, null), { selection: ['c'], anchor: 'c' });
  assert.deepEqual(nextSelection(ids, ['a'], 'c', false, true, 'missing'), { selection: ['c'], anchor: 'c' });
});
